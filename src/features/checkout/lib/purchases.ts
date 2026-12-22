/**
 * Checkout: turns a paid Stripe session into a `purchases` row, idempotently. Called
 * by the Stripe webhook hook (`src/hooks/onCheckoutCompleted.ts`) and by the success
 * page's reconciliation (`checkout/success/page.tsx`).
 */

import type { Payload } from 'payload'
import type Stripe from 'stripe'

import { PURCHASES_COLLECTION_SLUG } from '@/collections/Purchases'
import { isPurchasable } from '@/features/checkout/lib/entitlements'

/**
 * Waits before saving a paid purchase again (ms). The Stripe plugin answers
 * 200 before our handler runs, so Stripe never re-sends an event we failed on:
 * a brief database outage has to be ridden out here. The first retry is
 * immediate, for the common failure: a concurrent delivery saved it first.
 */
const SAVE_RETRY_DELAYS = [0, 1000, 5000]

/**
 * Turn a *paid* Stripe Checkout Session into a `purchases` row.
 *
 * Idempotent by construction: `stripeSessionID` is unique, so re-delivered
 * webhooks and the success-page reconciliation can both call this and only the
 * first insert wins. The user + document are taken from session metadata, which
 * is set by `POST /api/checkout` — never from client input.
 */
export async function recordPurchaseFromSession(
  payload: Payload,
  session: Stripe.Checkout.Session,
  attempt = 0,
): Promise<{ created: boolean }> {
  if (session.payment_status !== 'paid') return { created: false }

  const userId = session.metadata?.userId ?? session.client_reference_id ?? undefined
  const collection = session.metadata?.collection
  const docId = session.metadata?.docId

  if (!userId || !isPurchasable(collection) || !docId) {
    payload.logger.error(
      `[stripe] checkout session ${session.id} is missing metadata (userId/collection/docId); no purchase recorded.`,
    )
    return { created: false }
  }

  // Contents the checkout priced in (`quoteCheckout`); only well-formed ids are kept.
  const unlockedContents = (session.metadata?.unlocks ?? '')
    .split(',')
    .filter((value) => /^[a-f\d]{24}$/i.test(value))

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : (session.payment_intent?.id ?? undefined)

  try {
    const existing = await payload.find({
      collection: PURCHASES_COLLECTION_SLUG,
      where: { stripeSessionID: { equals: session.id } },
      limit: 1,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    if (existing.totalDocs > 0) return { created: false }

    await payload.create({
      collection: PURCHASES_COLLECTION_SLUG,
      overrideAccess: true,
      depth: 0,
      data: {
        user: userId,
        target: { relationTo: collection, value: docId },
        unlockedContents,
        status: 'paid',
        stripeSessionID: session.id,
        stripePaymentIntentID: paymentIntentId,
        productTitle: session.metadata?.title ?? undefined,
        amountCents: session.amount_total ?? undefined,
        currency: session.currency ?? undefined,
        email: session.customer_details?.email ?? undefined,
        purchasedAt: new Date().toISOString(),
      },
    })
    payload.logger.info(
      `[stripe] purchase recorded — user=${userId} ${collection}:${docId} session=${session.id}`,
    )
    return { created: true }
  } catch (error) {
    // Either a concurrent delivery saved it first (unique index on
    // stripeSessionID), which the retry's own lookup finds, or the save
    // really failed and somebody paid for nothing yet.
    const message = error instanceof Error ? error.message : String(error)
    const delay = SAVE_RETRY_DELAYS[attempt]
    if (delay === undefined) {
      payload.logger.error(
        `[stripe] session ${session.id} is paid but its purchase could not be saved (user=${userId} ${collection}:${docId}): ${message}`,
      )
      return { created: false }
    }
    payload.logger.warn(`[stripe] purchase insert failed for session ${session.id}: ${message}`)
    await new Promise((resolve) => setTimeout(resolve, delay))
    return recordPurchaseFromSession(payload, session, attempt + 1)
  }
}

/**
 * Marks a purchase as refunded once its charge is refunded in full; a partial
 * refund (a gesture, a price fix) keeps what was bought. The charge carries no
 * Checkout Session id, so the row is found by its payment intent. A later
 * visit to the success page can't bring the purchase back: the session's row
 * already exists (`recordPurchaseFromSession`).
 */
export async function recordRefundFromCharge(
  payload: Payload,
  charge: Stripe.Charge,
): Promise<{ refunded: number }> {
  const paymentIntentId =
    typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
  if (!charge.refunded || !paymentIntentId) return { refunded: 0 }

  const { docs } = await payload.update({
    collection: PURCHASES_COLLECTION_SLUG,
    where: {
      and: [{ stripePaymentIntentID: { equals: paymentIntentId } }, { status: { equals: 'paid' } }],
    },
    data: { status: 'refunded' },
    depth: 0,
    overrideAccess: true,
  })
  return { refunded: docs.length }
}

/**
 * Safety net for when the webhook never arrives (e.g. local dev without
 * `stripe listen`, or a dropped delivery). Called from the success page:
 * re-reads the session from Stripe, verifies it belongs to `userId`, then
 * records the purchase idempotently.
 */
export async function reconcileCheckoutSession({
  payload,
  stripe,
  sessionId,
  userId,
}: {
  payload: Payload
  stripe: Stripe
  sessionId: string
  userId: string | number
}): Promise<{ created: boolean }> {
  const session = await stripe.checkout.sessions.retrieve(sessionId)
  const owner = session.metadata?.userId ?? session.client_reference_id
  if (owner && String(owner) !== String(userId)) {
    payload.logger.warn(
      `[stripe] session ${sessionId} does not belong to user ${userId}; skipping reconciliation.`,
    )
    return { created: false }
  }
  return recordPurchaseFromSession(payload, session)
}
