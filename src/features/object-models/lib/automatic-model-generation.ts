/**
 * Object 3D models: automatic Mint generation. `queueAutomaticModelGeneration` is
 * the `Objects` afterChange hook that queues the `generateObjectModel` job (when
 * to queue is decided here); `automaticGenerationCredits` is the job's free
 * credit check. Guide: docs/interactive-object-models.md.
 */
import { mintServerClient } from '@/features/object-models/mint/mint-server-client'
import { MINT_GENERATION_PRESET } from '@/features/object-models/lib/model-generation'
import { estimatePricing, getUsage } from '@/features/object-models/mint/client'
import type { Object } from '@/payload-types'
import type { CollectionAfterChangeHook } from 'payload'

/**
 * The automatic 3D model (`generateObjectModel`, no review): whoever adds a
 * work does nothing and the model appears in the app some minutes later. It
 * is generated once: when the object is created, or when it is edited while
 * it still has no model (a failed or skipped earlier run, or an object first
 * saved without a description). An object that has a model keeps it,
 * except a flat work's blank canvas, rebuilt when its photo or size
 * changes (`src/features/object-models/lib/flat-artwork.ts`): editing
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
  if (context.skipMintModelGeneration) return
  const id = (value: unknown) =>
    value && typeof value === 'object' ? String((value as { id: unknown }).id) : value
  const pictureChanged =
    id(doc.thumbnail) !== id(previousDoc?.thumbnail) ||
    doc.flatWork?.surface !== previousDoc?.flatWork?.surface ||
    doc.flatWork?.height !== previousDoc?.flatWork?.height ||
    doc.flatWork?.width !== previousDoc?.flatWork?.width
  if (doc.model) {
    // Only a flat work's blank canvas gives way, to its photo or new size.
    if (!pictureChanged) return
    const model = await req.payload.findByID({
      collection: 'objectsModels',
      id: String(id(doc.model)),
      depth: 0,
      select: { placeholder: true },
      req,
    })
    if (!model.placeholder) return
  } else if (
    operation === 'update' &&
    doc.name === previousDoc?.name &&
    doc.description === previousDoc?.description &&
    !pictureChanged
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
 * Whether an automatic generation may start: Mint's available credits
 * (monthly allowance plus top-ups) must cover the model's whole estimated
 * cost (about 250 credits for a `fast` model, 2026-12), with no reserve
 * kept back (the maintainer's choice: a project has no other spending to
 * protect). Not the credits needed to start (~123): the rest is charged as
 * the model is made, and Mint then pauses it ("billing_required"). Estimating
 * is free.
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
  const required = estimate.credits.estimatedTotal
  return { affordable: available >= required, available, required }
}
