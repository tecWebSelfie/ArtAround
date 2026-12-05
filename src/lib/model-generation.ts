import { z } from 'zod'
import { zGenerateModelBody, zReviseOperationBody } from '@/lib/pascal/mint/client/zod.gen'
import type { Job } from 'payload'

export const INTERACTIVE_MODEL_QUEUE = 'interactive-models'
/**
 * Mint's preset for every generation. `fast` (~250 credits, ~20k triangles,
 * ~2 MB) was as faithful as `standard` (~800 credits, 3-4 MB) for a museum
 * piece, and `production` (~45 MB, 1.4M triangles) is too heavy for a phone
 * and the deploy (compared on the bust of Nefertiti, 2026-12).
 */
export const MINT_GENERATION_PRESET = 'fast' as const
export const MODEL_WORKFLOWS = [
  'interactiveObjectModel',
  'finalizeObjectModel',
  'flatArtworkModel',
] as const
export type ObjectModelJob = Job<(typeof MODEL_WORKFLOWS)[number]>

/**
 * Whether a model job ends with the saved model (approved Mint model, or a
 * flat work built from its picture, which has no preview to review) rather
 * than with a preview.
 */
export const isFinalModelJob = (job: { workflowSlug?: string | null } | null | undefined) =>
  job?.workflowSlug === 'finalizeObjectModel' || job?.workflowSlug === 'flatArtworkModel'

// Only the command envelope is ours; Mint bodies keep their generated schemas.
export const modelGenerationCommand = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    requestId: z.uuid(),
    generation: zGenerateModelBody.optional(),
  }),
  z.object({ action: z.literal('approve'), requestId: z.uuid(), previewJobId: z.string().min(1) }),
  z.object({
    action: z.literal('revise'),
    requestId: z.uuid(),
    previewJobId: z.string().min(1),
    revision: zReviseOperationBody,
  }),
])
export type ModelGenerationCommand = z.input<typeof modelGenerationCommand>

/**
 * The prompt an object's own data yields. Shared by the jobs task (default
 * prompt) and the endpoint (non-owner generations), so "generated from the
 * object document" means the same text everywhere.
 */
export const objectGenerationPrompt = (object: { name: string; description?: string | null }) =>
  `${object.name}. ${object.description ?? ''}`.trim()

/**
 * The error a flat work's job stores when it has no picture to be built
 * from: neither its Wikidata item's nor a thumbnail. The UI asks for a photo
 * (`modelErrorMessage`).
 */
export const FLAT_WORK_WITHOUT_PICTURE = 'This flat work has no picture to build its model from'

/**
 * The one error a model job stores when Mint lacks the credits to start,
 * resume or finish a generation (its own wording varies: a 402 problem, an
 * operation paused in `billing_required`, our start check). The UI matches
 * it exactly to say so in the reader's language (`modelErrorMessage`); in
 * logs and the admin it reads as itself.
 */
export const MINT_OUT_OF_CREDITS = 'Mint has not enough credits for this model'
