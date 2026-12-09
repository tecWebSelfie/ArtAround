import {
  INTERACTIVE_MODEL_QUEUE,
  MODEL_WORKFLOWS,
  modelGenerationCommand,
  type ModelGenerationCommand,
  objectGenerationPrompt,
} from '@/lib/model-generation'
import { objectPhotoReference } from '@/lib/model-reference'
import { zGenerateModelBody } from '@/lib/pascal/mint/client/zod.gen'
import type { Object as MuseumObject } from '@/payload-types'
import { canUpdateDoc } from '@/lib/doc-access'
import type { Endpoint, Job, PayloadRequest } from 'payload'
import { z } from 'zod'
import { WIKIDATA_ID } from '@/lib/wikidata'
import { flatArtworkOf } from '@/lib/flat-artwork'

export const objectModelGenerationEndpoints: Endpoint[] = [
  {
    path: '/create-for-model',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      const parsed = z
        .object({
          name: z.string().trim().min(1).max(200),
          description: z.string().trim().max(500).optional(),
          // The work's Wikidata item, chosen in the creation modal: it links
          // the author and movement, and the generation uses its picture.
          wikidataId: z.string().regex(WIKIDATA_ID).optional(),
          // A painting or other flat work, its size in cm, and its photo:
          // its model is then built from the photo (`src/lib/flat-artwork.ts`).
          flatWork: z
            .object({
              surface: z.enum(['framed', 'bare']),
              height: z.number().positive().max(5000).optional(),
              width: z.number().positive().max(5000).optional(),
            })
            .optional(),
          thumbnail: z.string().min(1).max(64).optional(),
        })
        .safeParse(await req.json?.().catch(() => undefined))
      if (!parsed.success) return Response.json({ error: parsed.error.message }, { status: 400 })
      // The thumbnail must exist (and be readable by the caller): a dangling
      // id would be stored and later fail every flat-artwork job. A value that
      // is not an id makes Mongo's cast throw: the catch turns it into a 400.
      if (parsed.data.thumbnail) {
        const thumbnail = await req.payload
          .findByID({
            collection: 'objectsThumbnails',
            id: parsed.data.thumbnail,
            depth: 0,
            req,
            overrideAccess: false,
            disableErrors: true,
          })
          .catch(() => null)
        if (!thumbnail) return Response.json({ error: 'Unknown thumbnail' }, { status: 400 })
      }
      const object = await req.payload.create({
        collection: 'objects',
        data: parsed.data,
        req,
        overrideAccess: false,
        context: { skipMintModelGeneration: true },
      })
      return Response.json(object, { status: 201 })
    },
  },
  {
    path: '/:id/generate-model',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      const objectId = req.routeParams?.id
      if (typeof objectId !== 'string') {
        return Response.json({ error: 'Missing object id' }, { status: 400 })
      }
      const object = await req.payload.findByID({
        collection: 'objects',
        id: objectId,
        depth: 0,
        req,
        overrideAccess: false,
      })
      // Any signed-in user may generate a missing model, but only the owner
      // may replace an existing one (regenerate), and only the owner
      // (the collection's own update rule, asked through `canUpdateDoc`) may
      // steer it. Everyone else gets a model derived solely from what the
      // object document already says, so a non-owner can't turn the object
      // into something else through prompts, reference images or revisions.
      const canSteer = await canUpdateDoc(req, 'objects', object.id)
      const parsed = modelGenerationCommand.safeParse(await req.json?.())
      if (!parsed.success) return Response.json({ error: parsed.error.message }, { status: 400 })
      const refused = canSteer ? null : nonOwnerRefusal(parsed.data.action, object)
      if (refused) return refused
      // Non-owners' client `generation` (prompt, reference images) is dropped;
      // it is rebuilt below from the object document once the job is new.
      const command =
        !canSteer && parsed.data.action === 'start'
          ? { ...parsed.data, generation: undefined }
          : parsed.data
      const requestedBy = String(req.user.id)
      // Serialized per (object, user): the dedupe below is check-then-act, so
      // parallel requests would each queue their own (paid) job.
      return serializePerKey(`${object.id}:${requestedBy}`, () =>
        queueModelJob(req, object, command, canSteer, requestedBy),
      )
    },
  },
]

/** Tails of the in-flight chains, by key; an entry is dropped once its chain is idle. */
const lockTails = new Map<string, Promise<unknown>>()

/**
 * Runs `task` after every earlier task of the same key has settled (one Node
 * process serves the app, docs/standalone-deploy.md). A thrown error rejects
 * only its own caller and still releases the next one; the map entry is
 * removed when no later task has chained behind it, so it doesn't grow.
 */
function serializePerKey<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (lockTails.get(key) ?? Promise.resolve()).then(task)
  const tail = run.catch(() => undefined)
  lockTails.set(key, tail)
  void tail.then(() => {
    if (lockTails.get(key) === tail) lockTails.delete(key)
  })
  return run
}

/**
 * Dedupe, then queue the job for this request: the flat-work build, or the
 * Mint generation / revision / approval. Runs inside `serializePerKey`, so a
 * second request sees the job the first one queued.
 */
async function queueModelJob(
  req: PayloadRequest,
  object: MuseumObject,
  parsedCommand: ModelGenerationCommand,
  canSteer: boolean,
  requestedBy: string,
) {
  let command = parsedCommand
  const existing = await pendingJob(req, object.id, requestedBy, command.requestId)
  if (existing) return Response.json(existing, { status: 202 })
  const flat =
    command.action === 'start' &&
    (await queueFlatArtwork(req, object, requestedBy, command.requestId))
  if (flat) return Response.json(flat, { status: 202 })
  if (!canSteer && command.action === 'start') {
    // Only after dedupe, so a repeated request never re-uploads to Mint.
    command = { ...command, generation: await objectOnlyGeneration(req, object) }
  }
  let operationId: string | undefined
  let prompt = command.action === 'start' ? command.generation?.prompt : undefined
  if (command.action !== 'start') {
    const preview = await previewOperation(req, object.id, command.previewJobId)
    if (preview instanceof Response) return preview
    ;({ operationId, prompt } = preview)
  }
  const common = { objectId: object.id, requestedBy, requestId: command.requestId, prompt }
  const job =
    command.action === 'approve'
      ? await req.payload.jobs.queue({
          workflow: 'finalizeObjectModel',
          queue: INTERACTIVE_MODEL_QUEUE,
          input: { ...common, previewJobId: command.previewJobId, operationId: operationId! },
        })
      : await req.payload.jobs.queue({
          workflow: 'interactiveObjectModel',
          queue: INTERACTIVE_MODEL_QUEUE,
          input: { ...common, ...command, operationId },
        })
  return Response.json(job, { status: 202 })
}

/**
 * What a non-owner may not do: revise a preview, or replace an existing
 * model (only those who manage the object regenerate it).
 */
function nonOwnerRefusal(action: ModelGenerationCommand['action'], object: MuseumObject) {
  if (action === 'revise') {
    return Response.json(
      { error: 'Only the object owner can revise a generated preview' },
      { status: 403 },
    )
  }
  if (action === 'start' && object.model) {
    return Response.json(
      { error: 'Only the object owner can regenerate its model' },
      { status: 403 },
    )
  }
  return null
}

/**
 * This user's job for the object that answers this request already: the same
 * request id (a retried click), or any job still running (one at a time).
 */
async function pendingJob(
  req: PayloadRequest,
  objectId: string,
  requestedBy: string,
  requestId: string,
) {
  const { docs } = await req.payload.find({
    collection: 'payload-jobs',
    depth: 0,
    limit: 1,
    sort: '-createdAt',
    req,
    where: {
      and: [
        { workflowSlug: { in: [...MODEL_WORKFLOWS] } },
        { 'input.objectId': { equals: objectId } },
        { 'input.requestedBy': { equals: requestedBy } },
        {
          or: [
            { 'input.requestId': { equals: requestId } },
            { and: [{ completedAt: { exists: false } }, { hasError: { not_equals: true } }] },
          ],
        },
      ],
    },
  })
  return docs[0]
}

/**
 * The finished preview a revision or an approval continues from: its Mint
 * operation and the prompt it was made with. A 409 while it isn't ready.
 */
async function previewOperation(req: PayloadRequest, objectId: string, previewJobId: string) {
  const preview = (await req.payload.findByID({
    collection: 'payload-jobs',
    id: previewJobId,
    depth: 0,
    req,
    overrideAccess: false,
  })) as Job<'interactiveObjectModel'>
  const ready =
    preview.workflowSlug === 'interactiveObjectModel' &&
    preview.input.objectId === objectId &&
    preview.completedAt &&
    !preview.hasError
  if (!ready) return Response.json({ error: 'Preview is not ready' }, { status: 409 })
  const operationId =
    preview.taskStatus.pollMintModelOperation?.['wait-preview']?.output.mintOperationId
  if (!operationId) return Response.json({ error: 'Missing preview operation' }, { status: 409 })
  const prompt = preview.taskStatus.loadObjectGenerationContext?.['load-context']?.output.prompt
  return { operationId, prompt }
}

/**
 * A flat work (a painting, a fresco…) is built from its own picture, not by
 * Mint, and has no preview to review (`src/lib/flat-artwork.ts`): its job,
 * queued when the object's chosen work is flat or its curator marked it
 * so, else null. Wikidata failing leaves an unmarked work to Mint (the
 * curator reviews a preview before anything is saved); a marked one is
 * queued all the same, its job retrying Wikidata.
 */
async function queueFlatArtwork(
  req: PayloadRequest,
  object: MuseumObject,
  requestedBy: string,
  requestId: string,
) {
  const marked = Boolean(object.flatWork?.surface)
  if (!object.wikidataId && !marked) return null
  try {
    if (!(await flatArtworkOf(object))) return null
  } catch (error) {
    req.payload.logger.warn({ msg: 'Flat artwork check skipped', objectId: object.id, error })
    if (!marked) return null
  }
  return req.payload.jobs.queue({
    workflow: 'flatArtworkModel',
    queue: INTERACTIVE_MODEL_QUEUE,
    input: { objectId: object.id, requestedBy, requestId },
  })
}

/** A non-owner's generation: the object document's own prompt and photo. */
async function objectOnlyGeneration(req: PayloadRequest, object: MuseumObject) {
  const imageUrl = await objectPhotoReference(req, object)
  return zGenerateModelBody.parse({
    prompt: objectGenerationPrompt(object),
    ...(imageUrl ? { imageUrl } : {}),
  })
}
