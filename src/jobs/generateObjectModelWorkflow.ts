import { automaticGenerationCredits } from '@/lib/automatic-model-generation'
import { flatArtworkOf, saveFlatArtworkModel } from '@/lib/flat-artwork'
import { type Generation, withWikidataReference } from '@/lib/model-reference'
import type { PayloadRequest, WorkflowConfig } from 'payload'

/**
 * What the automatic flow looks the work up with: its name and Wikidata id,
 * plus the artist and the museums exhibiting it, which tell same-named works
 * apart (`findArtwork`); whether its curator marked it a flat work, and its
 * thumbnail, its picture then; `model` to keep one that arrived meanwhile.
 */
async function workLookup(req: PayloadRequest, objectId: string) {
  const [object, { docs: museums }] = await Promise.all([
    req.payload.findByID({
      collection: 'objects',
      id: objectId,
      depth: 0,
      select: {
        name: true,
        wikidataId: true,
        model: true,
        artist: true,
        thumbnail: true,
        flatWork: true,
      },
      req,
    }),
    // Only their names: a museum document carries its whole map.
    req.payload.find({
      collection: 'museums',
      where: { objects: { equals: objectId } },
      select: { name: true },
      depth: 0,
      limit: 20,
      pagination: false,
      req,
    }),
  ])
  return { ...object, museumNames: museums.map((museum) => museum.name) }
}

/**
 * Workflow that turns a museum object into an AI-generated 3D model via the
 * Mint API, fully server-side (the Mint API key never leaves the server).
 *
 * Steps as *registered tasks* (each with its own file under `src/tasks/`,
 * retries and typed output, so the workflow resumes from the point of failure
 * without re-running completed steps or double-charging Mint):
 *
 *   1. loadObjectGenerationContext — resolve prompt, guard user uploads
 *   2. startMintModelGeneration    — silent credit check + idempotent start
 *   3. pollMintModelOperation      — bounded poll of GET /v1/operations/:id
 *   4. persistMintModelAssets      — fresh artifact URLs → download →
 *     objectsModels (userGenerated: false) + objectsThumbnails → link object
 *
 * Cueing rules live in `queueAutomaticModelGeneration`
 * (src/lib/automatic-model-generation.ts): once, for an object without a
 * model. A flat work (a painting…) is built from its picture without Mint
 * (`src/lib/flat-artwork.ts`). Otherwise nobody reviews this run, so it
 * stands down when Mint's credits don't cover a whole model, and it looks
 * the work up on Wikidata (`withWikidataReference`).
 *
 * Reference image: the work's Wikidata picture when there is one, uploaded
 * to Mint first (`uploadReferenceImage`), since Mint needs a public URL.
 */
export const generateObjectModelWorkflow: WorkflowConfig<'generateObjectModel'> = {
  slug: 'generateObjectModel',
  label: 'Generate 3D Model for a museum object',
  inputSchema: [
    { name: 'objectId', type: 'text', required: true },
    // Optional prompt override; when omitted the prompt is derived from the
    // object’s name + description inside loadObjectGenerationContext.
    { name: 'prompt', type: 'text', required: false },
  ],
  queue: 'default',
  handler: async ({ job, tasks, inlineTask, req }) => {
    // Step 1 — resolve context / guards. Typed via the TaskConfig generics.
    // Task results resolve directly to their typed output shapes.
    const context = await tasks.loadObjectGenerationContext('load-context', {
      input: { objectId: job.input.objectId, prompt: job.input.prompt },
    })
    if (context.skip) {
      req.payload.logger.info({
        msg: 'Skipping model generation',
        objectId: job.input.objectId,
        reason: context.skipReason ?? 'unspecified',
      })
      return
    }

    // A flat work (a painting, a fresco…) is built from its own picture, at
    // no cost, never by Mint (`src/lib/flat-artwork.ts`). A Wikidata error
    // fails the job rather than sending a painting to Mint.
    const flat = await inlineTask('flat-artwork', {
      retries: 2,
      task: async () => {
        const object = await workLookup(req, job.input.objectId)
        if (object.model) return { output: { handled: true } }
        const work = await flatArtworkOf(object, { search: true })
        if (!work) return { output: { handled: false } }
        if (!work.image && !work.thumbnailId) {
          // Marked a painting, with no photo yet: no model until one is
          // added (that save queues this flow again), and never Mint's.
          req.payload.logger.warn({
            msg: 'Flat work without a picture: no model yet',
            objectId: job.input.objectId,
          })
          return { output: { handled: true } }
        }
        await saveFlatArtworkModel(req, job.input.objectId, work)
        return { output: { handled: true } }
      },
    })
    if (flat.handled) return

    // Caller-supplied prompt (if any) wins over the derived one.
    const prompt = job.input.prompt?.trim() || context.prompt

    // Nobody asked for this run: it starts only when the credits cover the
    // whole model (Mint would pause it halfway), and fails no one when it
    // stands down. (The task id predates the reserve's removal.)
    const credits = await inlineTask('credit-reserve', {
      retries: 2,
      task: async () => ({ output: await automaticGenerationCredits() }),
    })
    if (!credits.affordable) {
      req.payload.logger.warn({
        msg: 'Automatic model generation skipped: not enough Mint credits for a whole model',
        objectId: job.input.objectId,
        ...credits,
      })
      return
    }

    // The work's Wikidata item, searched by name when the object has none
    // (conservatively: only an exact work of art, unique or told apart by
    // its artist or museum), sharpens the
    // prompt and gives the reference picture. Cached like any task output.
    const reference = await inlineTask('wikidata-reference', {
      retries: 1,
      task: async () => {
        const object = await workLookup(req, job.input.objectId)
        // A model arrived since this run was queued (an upload, or one
        // generated with a preview): it is kept, never overwritten.
        if (object.model) return { output: { generation: null as Generation | null } }
        const { generation } = await withWikidataReference(
          req,
          { ...object, id: job.input.objectId },
          { prompt },
          { search: true },
        )
        return { output: { generation } }
      },
    })

    if (!reference.generation) return

    // Step 2 — estimate + start (cached on retry; no double charge).
    const generation = await tasks.startMintModelGeneration('start-mint', {
      input: {
        objectId: job.input.objectId,
        prompt: reference.generation.prompt,
        generation: reference.generation,
      },
    })

    // Step 3 — poll. Throws on Mint-side failure; job retries re-poll.
    const operation = await tasks.pollMintModelOperation('poll-mint', {
      input: {
        mintOperationId: generation.mintOperationId,
        objectId: job.input.objectId,
      },
    })

    if (!operation.mintModelId) throw new Error('Finished generation has no model')

    // Step 4 — persist GLB + thumbnail and link onto the object.
    await tasks.persistMintModelAssets('persist-assets', {
      input: {
        objectId: job.input.objectId,
        prompt: reference.generation.prompt,
        mintModelId: operation.mintModelId,
        mintOperationId: operation.mintOperationId,
      },
    })
  },
}
