/**
 * Object 3D models, step 2 of `generateObjectModel`: credit check and idempotent start
 * of the paid Mint generation, with a cost cap. Registered in `payload.config.ts`.
 */

import { mintServerClient } from '@/features/object-models/mint/mint-server-client'
import { outOfCredits, whileCreditsLast } from '@/features/object-models/mint/out-of-credits'
import { MINT_GENERATION_PRESET, mintPrompt } from '@/features/object-models/lib/model-generation'
import {
  estimatePricing,
  generateModel,
  getOperation,
  getUsage,
} from '@/features/object-models/mint/client'
import { zGenerateModelBody } from '@/features/object-models/mint/client/zod.gen'
import { payloadMintJSONField } from '@/features/object-models/lib/payload-mint-json-field'
import { createHash } from 'crypto'
import { TaskConfig } from 'payload'

/**
 * Cost guard. The curator never sees Mint numbers — the UI shows a plain
 * spinner. This cap exists only so a bug (or a pathological prompt) cannot
 * silently fire an expensive run. `fast` (~123 credits to start) is the
 * preset (`MINT_GENERATION_PRESET`).
 */
const GENERATION_PRESET = MINT_GENERATION_PRESET
const MAX_CREDITS_REQUIRED_TO_START = 1_000

/**
 * Step 2 of generateObjectModel: silently verify the Mint account can afford
 * the job, then start it. A stable submission/job key makes uncertain retries
 * reopen the same operation while allowing a later intentional regeneration.
 */
export const startMintModelGeneration: TaskConfig<'startMintModelGeneration'> = {
  slug: 'startMintModelGeneration',
  label: 'Start Mint 3D model generation',
  inputSchema: [
    { name: 'objectId', type: 'text', required: true },
    { name: 'prompt', type: 'text', required: true },
    { name: 'review', type: 'checkbox' },
    { name: 'requestId', type: 'text' },
    payloadMintJSONField('generation', zGenerateModelBody),
  ],
  outputSchema: [
    { name: 'mintOperationId', type: 'text', required: true },
    { name: 'creditsEstimatedTotal', type: 'number' },
  ],
  // Safe to retry: the idempotency key makes Mint treat repeats as the same job.
  retries: 3,
  handler: async ({ input, req, job }) => {
    const generation = zGenerateModelBody.optional().parse(input.generation ?? undefined)
    const generationMode = input.review ? 'review' : 'auto'
    const body = zGenerateModelBody.parse({
      ...generation,
      // Every generation, automatic or from the editor, starts here.
      prompt: mintPrompt(input.prompt),
      name: generation?.name ?? `ArtAround object ${input.objectId}`,
      generationPreset: GENERATION_PRESET,
      generationMode,
    })
    if (input.review) {
      // A second queued start may have waited behind the first. Reuse the
      // remote operation even though the prior preview job has finished.
      const previous = await req.payload.find({
        collection: 'payload-jobs',
        depth: 0,
        limit: 1,
        sort: '-createdAt',
        req,
        where: {
          and: [
            { workflowSlug: { equals: 'interactiveObjectModel' } },
            { 'input.objectId': { equals: input.objectId } },
            { 'input.action': { equals: 'start' } },
            { id: { not_equals: job.id } },
            { completedAt: { exists: true } },
          ],
        },
      })
      const priorOutput = previous.docs[0]?.log?.find(
        (log) => log.taskSlug === 'startMintModelGeneration' && log.state === 'succeeded',
      )?.output
      if (
        priorOutput &&
        typeof priorOutput === 'object' &&
        'mintOperationId' in priorOutput &&
        typeof priorOutput.mintOperationId === 'string'
      ) {
        const { data } = await getOperation({
          client: mintServerClient,
          path: { operationId: priorOutput.mintOperationId },
          throwOnError: true,
        })
        if (['queued', 'running', 'preview_ready', 'billing_required'].includes(data.status)) {
          return { output: { mintOperationId: data.id } }
        }
      }
    }
    const { data: usage } = await getUsage({ client: mintServerClient, throwOnError: true })
    const { data: estimate } = await estimatePricing({
      client: mintServerClient,
      body: {
        operation: 'model_generation',
        generationPreset: GENERATION_PRESET,
        generationMode,
      },
      throwOnError: true,
    })

    // `totalAvailable` already sums the monthly allowance and the top-up
    // balance (Mint: "credits currently available to start new work"). Capping
    // it by `monthlyRemaining` made an account with top-up credits and no
    // monthly plan (monthlyRemaining 0) refuse every generation.
    const available = usage.credits.totalAvailable
    if (estimate.credits.requiredToStart > MAX_CREDITS_REQUIRED_TO_START) {
      throw new Error(
        `Mint generation estimate ${estimate.credits.requiredToStart} credits exceeds the ${MAX_CREDITS_REQUIRED_TO_START} credit cap`,
      )
    }
    if (available < estimate.credits.requiredToStart) {
      req.payload.logger.warn({
        msg: 'Mint generation not started: not enough credits',
        objectId: input.objectId,
        required: estimate.credits.requiredToStart,
        available,
      })
      throw outOfCredits()
    }

    const idempotencyKey = createHash('sha256')
      .update(`object:${input.objectId}:${input.requestId ?? job.id}:${generationMode}`)
      .digest('hex')
      .slice(0, 48)

    const { data: operation } = await whileCreditsLast(() =>
      generateModel({
        client: mintServerClient,
        headers: { 'Idempotency-Key': idempotencyKey },
        body,
        throwOnError: true,
      }),
    )

    req.payload.logger.info({
      msg: 'Started Mint model generation',
      objectId: input.objectId,
      mintOperationId: operation.id,
      creditsEstimatedTotal: estimate.credits.estimatedTotal,
    })

    return {
      output: {
        mintOperationId: operation.id,
        creditsEstimatedTotal: estimate.credits.estimatedTotal,
      },
    }
  },
}
