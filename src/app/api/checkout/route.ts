/**
 * `POST /api/checkout`: starts a Stripe Checkout session for a content or a
 * tour's locked contents. Feature: Checkout, called by
 * `features/checkout/hooks/use-checkout.ts`. Price and unlocks are computed
 * server-side (`checkout-quote.ts`), never taken from the body.
 */

import config from '@payload-config'
import { NextResponse } from 'next/server'
import { getPayload, NotFound } from 'payload'

import { quoteCheckout } from '@/features/checkout/lib/checkout-quote'
import { isPurchasable } from '@/features/checkout/lib/entitlements'
import { getStripe } from '@/features/checkout/lib/stripe'
import type { User } from '@/payload-types'

export const dynamic = 'force-dynamic'

/**
 * Stripe metadata values are capped at 500 characters; 24-char Mongo ids plus
 * separators leave room for 20 unlocked contents per purchase.
 */
const MAX_UNLOCKS = 20

/**
 * Stripe refuses metadata values over 500 characters, and titles have no cap
 * of their own: a long title is cut (with an ellipsis) so it can still be
 * bought. Only the metadata copy is cut; the checkout line keeps the full name.
 */
const METADATA_VALUE_MAX = 500
const metadataText = (text: string) =>
  text.length <= METADATA_VALUE_MAX ? text : `${text.slice(0, METADATA_VALUE_MAX - 1)}…`

/**
 * `POST /api/checkout` — start a sandbox Stripe Checkout Session for one
 * content, or for every locked content of a tour.
 *
 * Body: `{ collection: 'contents' | 'tours', id: string, locale?: string }`
 * Returns: `{ url }` to redirect the browser to.
 *
 * Trust boundary: the buyer's identity comes from the Payload session (cookie),
 * never from the body. The amount and the unlocked contents are computed
 * server-side for that buyer (`quoteCheckout`), so a client can't tamper with
 * what it pays or what it gets.
 */
export async function POST(request: Request) {
  const payload = await getPayload({ config })

  const { user } = await payload.auth({ headers: request.headers })
  if (!user || user.collection !== 'users') {
    return NextResponse.json(
      { error: 'Sign in to buy this.', code: 'unauthenticated' },
      { status: 401 },
    )
  }

  const body = (await request.json().catch(() => null)) as {
    collection?: unknown
    id?: unknown
    locale?: unknown
  } | null

  const collection = body?.collection
  const id =
    typeof body?.id === 'string' || typeof body?.id === 'number' ? String(body.id) : undefined
  // Only used to build our own redirect paths: keep it to a plain language tag.
  const locale =
    typeof body?.locale === 'string' && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(body.locale)
      ? body.locale
      : 'en'

  if (!isPurchasable(collection) || !id) {
    return NextResponse.json(
      { error: 'Invalid collection or id.', code: 'bad-request' },
      { status: 400 },
    )
  }

  let quote
  try {
    quote = await quoteCheckout(payload, user as User, collection, id)
  } catch (error) {
    if (error instanceof NotFound) {
      return NextResponse.json({ error: 'Not found.', code: 'not-found' }, { status: 404 })
    }
    throw error
  }

  if (!quote.unlocks.length || !quote.amountCents) {
    // Free, already owned, or authored/staff-readable: nothing left to unlock.
    return NextResponse.json(
      { error: 'You can already read all of this.', code: 'owned' },
      { status: 409 },
    )
  }
  if (quote.unlocks.length > MAX_UNLOCKS) {
    return NextResponse.json(
      { error: 'Too many paid contents to buy at once.', code: 'too-many' },
      { status: 400 },
    )
  }

  const stripe = getStripe()
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
  const title = quote.title || `${collection} ${id}`
  const back = `collection=${collection}&id=${encodeURIComponent(id)}`

  // `payload.auth` hands back the user as loaded before `req.user` exists, so the
  // users collection's `hidePrivateFields` hook has already stripped `email`
  // from it. Re-read the caller's OWN document as themselves (`user` + access
  // checks on): field access then lets the address through, and nobody else's
  // is ever requested. Stripe uses it to prefill the Checkout form and receipt.
  const { email } = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 0,
    select: { email: true },
    user,
    overrideAccess: false,
  })

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    client_reference_id: String(user.id),
    customer_email: email ?? undefined,
    metadata: {
      userId: String(user.id),
      collection,
      docId: id,
      title: metadataText(title),
      // Read back by `recordPurchaseFromSession` into `purchases.unlockedContents`.
      unlocks: quote.unlocks.join(','),
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: quote.currency.toLowerCase(),
          unit_amount: quote.amountCents,
          product_data: { name: title, metadata: { collection, docId: id } },
        },
      },
    ],
    success_url: `${origin}/${locale}/checkout/success?session_id={CHECKOUT_SESSION_ID}&${back}`,
    cancel_url: `${origin}/${locale}/checkout/cancel?${back}`,
  })

  return NextResponse.json({ url: session.url, sessionId: session.id })
}
