/**
 * Object 3D models: the workflows behind the curator's reviewable flow
 * (`interactiveObjectModel` preview/revise, `finalizeObjectModel`) and the Mint-free
 * `flatArtworkModel` for paintings. Server-only; registered in `payload.config.ts`.
 * See docs/interactive-object-models.md.
 */

import { mintServerClient } from '@/features/object-models/mint/mint-server-client'
import { INTERACTIVE_MODEL_QUEUE } from '@/features/object-models/lib/model-generation'
import { whileCreditsLast } from '@/features/object-models/mint/out-of-credits'
import {
  approveOperation,
  getOperation,
  resumeOperation,
  reviseOperation,
} from '@/features/object-models/mint/client'
import {
  zGenerateModelBody,
  zReviseOperationBody,
} from '@/features/object-models/mint/client/zod.gen'
import { payloadMintJSONField } from '@/features/object-models/lib/payload-mint-json-field'
import { withWikidataReference } from '@/features/object-models/lib/model-reference'
import { flatArtworkOf, saveFlatArtworkModel } from '@/features/object-models/lib/flat-artwork'
import type { Field, WorkflowConfig } from 'payload'

const identityFields: Field[] = [
  { name: 'objectId', type: 'text', required: true },
  { name: 'requestedBy', type: 'text', required: true },
  { name: 'requestId', type: 'text', required: true },
  { name: 'prompt', type: 'text' },
]

/** One job ends only once a preview is available for an explicit user decision. */
export const interactiveObjectModelWorkflow: WorkflowConfig<'interactiveObjectModel'> = {
  slug: 'interactiveObjectModel',
  queue: INTERACTIVE_MODEL_QUEUE,
  concurrency: ({ input }) => `interactive-object:${input.objectId}`,
  inputSchema: [
    ...identityFields,
    { name: 'action', type: 'select', required: true, options: ['start', 'revise'] },
    { name: 'operationId', type: 'text' },
    payloadMintJSONField('revision', zReviseOperationBody),
    payloadMintJSONField('generation', zGenerateModelBody),
  ],
  handler: async ({ job, tasks, inlineTask, req }) => {
    const input = job.input
    const context = await tasks.loadObjectGenerationContext('load-context', {
      input: { objectId: input.objectId, prompt: input.prompt },
    })
    if (context.skip) throw new Error(context.skipReason || 'Generation is unavailable')
    const generation =
      input.action === 'revise'
        ? await inlineTask('revise-preview', {
            retries: 2,
            task: async () => {
              if (!input.operationId) throw new Error('Missing preview operation')
              const { data } = await reviseOperation({
                client: mintServerClient,
                path: { operationId: input.operationId },
                headers: { 'Idempotency-Key': `revise:${input.requestId}` },
                body: zReviseOperationBody.parse(input.revision),
                throwOnError: true,
              })
              return { output: { mintOperationId: data.id } }
            },
          })
        : await tasks.startMintModelGeneration('start-mint', {
            input: {
              objectId: input.objectId,
              review: true,
              requestId: input.requestId,
              // The work's chosen Wikidata item (if any) sharpens the prompt
              // and, without uploaded references, gives the picture.
              ...(await inlineTask('wikidata-reference', {
                retries: 1,
                task: async () => {
                  const object = await req.payload.findByID({
                    collection: 'objects',
                    id: input.objectId,
                    depth: 0,
                    select: { name: true, wikidataId: true },
                    req,
                  })
                  const { generation } = await withWikidataReference(
                    req,
                    { id: input.objectId, name: object.name, wikidataId: object.wikidataId },
                    zGenerateModelBody.parse({ ...input.generation, prompt: context.prompt }),
                  )
                  return { output: { prompt: generation.prompt, generation } }
                },
              })),
            },
          })
    await tasks.pollMintModelOperation('wait-preview', {
      input: {
        objectId: input.objectId,
        mintOperationId: generation.mintOperationId,
        stage: 'preview',
      },
    })
  },
}

/** A separate durable job owns approval, final generation, and Payload persistence. */
export const finalizeObjectModelWorkflow: WorkflowConfig<'finalizeObjectModel'> = {
  slug: 'finalizeObjectModel',
  queue: INTERACTIVE_MODEL_QUEUE,
  concurrency: ({ input }) => `interactive-object:${input.objectId}`,
  inputSchema: [
    ...identityFields,
    { name: 'previewJobId', type: 'text', required: true },
    { name: 'operationId', type: 'text', required: true },
  ],
  handler: async ({ job, tasks, inlineTask }) => {
    const input = job.input
    await inlineTask('approve-preview', {
      retries: 2,
      task: async () => {
        const { data } = await getOperation({
          client: mintServerClient,
          path: { operationId: input.operationId },
          throwOnError: true,
        })
        if (data.status === 'preview_ready') {
          await whileCreditsLast(() =>
            approveOperation({
              client: mintServerClient,
              path: { operationId: input.operationId },
              headers: { 'Idempotency-Key': `approve:${input.requestId}` },
              throwOnError: true,
            }),
          )
        } else if (data.status === 'billing_required') {
          // Approved, then paused by Mint for credits: "Retry saving model"
          // continues it once credits are added (still short: out of credits).
          await whileCreditsLast(() =>
            resumeOperation({
              client: mintServerClient,
              path: { operationId: input.operationId },
              headers: { 'Idempotency-Key': `resume:${input.requestId}` },
              throwOnError: true,
            }),
          )
        } else if (
          !['queued', 'running', 'succeeded', 'partially_succeeded'].includes(data.status)
        ) {
          throw new Error(`Cannot approve an operation with status ${data.status}`)
        }
        return { output: { mintOperationId: input.operationId } }
      },
    })
    const model = await tasks.pollMintModelOperation('wait-model', {
      input: { objectId: input.objectId, mintOperationId: input.operationId, stage: 'final' },
    })
    if (!model.mintModelId) throw new Error('Finished generation has no model')
    await tasks.persistMintModelAssets('persist-assets', {
      input: {
        objectId: input.objectId,
        prompt: input.prompt ?? '',
        mintOperationId: input.operationId,
        mintModelId: model.mintModelId,
      },
    })
  },
}

/**
 * A flat work's model (a painting, a fresco…), built from its Wikidata
 * picture instead of by Mint (`src/features/object-models/lib/flat-artwork.ts`): the start command
 * queues it for an object whose work is flat. Nothing to review, so it
 * ends with the saved model, like `finalizeObjectModel` (`isFinalModelJob`).
 */
export const flatArtworkModelWorkflow: WorkflowConfig<'flatArtworkModel'> = {
  slug: 'flatArtworkModel',
  queue: INTERACTIVE_MODEL_QUEUE,
  concurrency: ({ input }) => `interactive-object:${input.objectId}`,
  inputSchema: identityFields,
  handler: async ({ job, inlineTask, req }) => {
    const { objectId } = job.input
    await inlineTask('build-flat-artwork', {
      retries: 2,
      task: async () => {
        const object = await req.payload.findByID({
          collection: 'objects',
          id: objectId,
          depth: 0,
          select: { name: true, wikidataId: true, thumbnail: true, flatWork: true },
          req,
        })
        const work = await flatArtworkOf(object)
        if (!work) throw new Error('This object is not a flat work')
        return { output: await saveFlatArtworkModel(req, objectId, work) }
      },
    })
  },
}
