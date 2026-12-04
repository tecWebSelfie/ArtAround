import { mintServerClient } from '@/lib/mint/mint-server-client'
import { MINT_GENERATION_PRESET } from '@/lib/model-generation'
import { estimatePricing, getUsage } from '@/lib/pascal/mint/client'
import type { Object } from '@/payload-types'
import type { CollectionAfterChangeHook } from 'payload'

/**
 * The automatic 3D model (`generateObjectModel`, no review): whoever adds a
 * work does nothing and the model appears in the app some minutes later. It
 * is generated once: when the object is created, or when it is edited while
 * it still has no model (a failed or skipped earlier run, or an object first
 * saved without a description). An object that has a model keeps it: editing
 * its text neither spends credits nor replaces it; only its managers
 * regenerate one, with a preview to review (the interactive flow).
 *
 * The interactive flow and the workflow's own persistence pass
 * `skipMintModelGeneration`, and a generation still pending for the object
 * is not queued twice.
 */
export const queueAutomaticModelGeneration: CollectionAfterChangeHook<Object> = async ({
  req,
  doc,
  previousDoc,
  operation,
  context,
}) => {
  if (context.skipMintModelGeneration || doc.model) return
  if (
    operation === 'update' &&
    doc.name === previousDoc?.name &&
    doc.description === previousDoc?.description &&
    doc.thumbnail === previousDoc?.thumbnail
  ) {
    return
  }
  const objectId = String(doc.id)
  const { docs: pending } = await req.payload.find({
    collection: 'payload-jobs',
    depth: 0,
    limit: 1,
    req,
    where: {
      and: [
        { workflowSlug: { equals: 'generateObjectModel' } },
        { 'input.objectId': { equals: objectId } },
        { completedAt: { exists: false } },
        { hasError: { not_equals: true } },
      ],
    },
  })
  if (pending.length) return
  await req.payload.jobs.queue({ workflow: 'generateObjectModel', input: { objectId }, req })
}

/**
 * Mint credits an automatic generation must leave untouched: they stay for
 * the generations staff ask for (with a preview). About three models at the
 * `standard` preset (~173 credits each).
 */
export const AUTOMATIC_GENERATION_CREDIT_RESERVE = 500

/**
 * Whether an automatic generation may start: Mint's available credits
 * (monthly allowance plus top-ups) minus what it needs to start must stay at
 * or above the reserve. Estimating is free; the start task checks again.
 */
export async function automaticGenerationCredits() {
  const [{ data: usage }, { data: estimate }] = await Promise.all([
    getUsage({ client: mintServerClient, throwOnError: true }),
    estimatePricing({
      client: mintServerClient,
      body: {
        operation: 'model_generation',
        generationPreset: MINT_GENERATION_PRESET,
        generationMode: 'auto',
      },
      throwOnError: true,
    }),
  ])
  const available = usage.credits.totalAvailable
  const required = estimate.credits.requiredToStart
  return {
    affordable: available - required >= AUTOMATIC_GENERATION_CREDIT_RESERVE,
    available,
    required,
    reserve: AUTOMATIC_GENERATION_CREDIT_RESERVE,
  }
}
