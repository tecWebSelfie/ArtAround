/**
 * Object 3D models (Mint): server-side mapping of Mint's billing refusals to the
 * single `MINT_OUT_OF_CREDITS` error, so the UI can translate it. Used by
 * `src/tasks/startMintModelGeneration.ts`, `pollMintModelOperation.ts` and the interactive workflow.
 */
import { MINT_OUT_OF_CREDITS } from '@/features/object-models/lib/model-generation'

/**
 * Server side of `MINT_OUT_OF_CREDITS`: Mint's own ways of saying it lacks
 * credits become that one error, so the UI can say it in the reader's
 * language instead of showing Mint's English.
 *
 * Mint refuses a request for credits with a `billing-required` problem (402)
 * and pauses an operation that runs out midway in `billing_required` (it
 * continues with `:resume` once credits are added).
 */
export const outOfCredits = () => new Error(MINT_OUT_OF_CREDITS)

const isBillingProblem = (error: unknown) =>
  Boolean(error) &&
  typeof error === 'object' &&
  ((typeof (error as { type?: unknown }).type === 'string' &&
    (error as { type: string }).type.endsWith('/billing-required')) ||
    (error as { status?: unknown }).status === 402)

/** Runs a Mint request, turning a refusal for credits into `outOfCredits()`. */
export async function whileCreditsLast<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request()
  } catch (error) {
    throw isBillingProblem(error) ? outOfCredits() : error
  }
}
