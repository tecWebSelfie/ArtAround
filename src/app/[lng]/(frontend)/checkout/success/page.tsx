import type { Metadata, Route } from 'next'

import type { Payload } from 'payload'

import { getT } from '@/i18n.server'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { hasPurchased } from '@/features/checkout/lib/entitlements'
import { reconcileCheckoutSession } from '@/features/checkout/lib/purchases'
import { getSession } from '@/features/auth/lib/session'
import { getStripe } from '@/features/checkout/lib/stripe'
import { CheckoutOutcome } from '@/features/checkout/components/CheckoutOutcome'
import { checkoutReturn, checkoutSessionId } from '@/features/checkout/lib/return-path'

export const dynamic = 'force-dynamic'

// Named for the usual outcome; the page itself also covers an unconfirmed one.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('checkout')
  return { title: t('Payment received') }
}

/**
 * Landing page after a successful Stripe Checkout redirect.
 *
 * It is also the webhook safety net: if `checkout.session.completed` hasn't
 * arrived (local dev without `stripe listen`, dropped delivery), the session is
 * re-read from Stripe and the purchase recorded here, idempotently.
 *
 * What the page *says* never comes from that attempt: it asks the purchases
 * collection whether the bought item is now owned. So it can't claim
 * "unlocked" for a signed-out visitor, a URL without a session, an unpaid or
 * foreign session, or a Stripe outage.
 */
export default async function CheckoutSuccess(props: {
  params: Promise<{ lng: string }>
  searchParams: Promise<{
    session_id?: string | string[]
    collection?: string | string[]
    id?: string | string[]
  }>
}) {
  const { lng } = await props.params
  const search = await props.searchParams
  const sessionId = checkoutSessionId(search.session_id)
  const back = checkoutReturn(lng, search)
  // The request's cached session (only signed-in users, not MCP API keys),
  // read together with the translations.
  const session = getSession()
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('checkout')
  const { payload, user } = await session
  // Label and id apart: CheckoutOutcome puts the long id on its own line.
  const reference = sessionId ? { label: t('Payment reference'), value: sessionId } : undefined

  if (!user) {
    const here = `/${lng}/checkout/success?${new URLSearchParams(
      Object.entries(search).flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : [],
      ),
    )}`
    return (
      <CheckoutOutcome
        title={t('Sign in to see your purchase')}
        description={t(
          'Purchases are saved to the account that paid. Sign in with it to find yours unlocked.',
        )}
        detail={reference}
        action={{
          label: t('Sign in'),
          href: `/${lng}/login?next=${encodeURIComponent(here)}` as Route,
        }}
      />
    )
  }

  if (sessionId) await reconcile(payload, sessionId, user.id)

  // Ownership, and the bought item's name so the page says what was bought
  // ("Masterpieces of the Pinacoteca is unlocked"), read together. In
  // parallel on purpose: this page is reached after paying, so ownership is
  // almost always confirmed, and waiting for it first would add a round trip
  // to that common case; the rare pending payment wastes one small read.
  const [owned, item] = back.target
    ? await Promise.all([
        hasPurchased(payload, user.id, back.target.collection, back.target.id),
        purchasedTitle(payload, back.target, lng),
      ])
    : [false, null]
  const label = {
    tour: t('Back to the tour'),
    content: t('Back to the content'),
    navigator: t('Back to the navigator'),
  }[back.kind]
  const action = { label, href: back.href }

  // What was unlocked: a whole tour's paid contents or a single purchase,
  // named when its title is known.
  let unlocked: string
  if (back.kind === 'tour') {
    unlocked = item
      ? t('The paid contents of “{{title}}” are now unlocked on your account.', { title: item })
      : t('The paid contents of this tour are now unlocked on your account.')
  } else {
    unlocked = item
      ? t('“{{title}}” is now unlocked on your account.', { title: item })
      : t('Your purchase is now unlocked on your account.')
  }

  return owned ? (
    <CheckoutOutcome
      title={t('Payment received')}
      description={unlocked}
      detail={reference}
      action={action}
    />
  ) : (
    <CheckoutOutcome
      title={t('Payment not confirmed yet')}
      description={t(
        'Stripe has not confirmed this payment to us yet. It unlocks on your account as soon as it does; there is nothing else to do.',
      )}
      detail={reference}
      action={action}
    />
  )
}

/** The bought tour's or content's title in the visitor's language; null if unreadable. */
async function purchasedTitle(
  payload: Payload,
  target: { collection: 'contents' | 'tours'; id: string },
  lng: string,
): Promise<string | null> {
  const doc = await payload
    .findByID({
      collection: target.collection,
      id: target.id,
      depth: 0,
      select: { title: true },
      locale: normalizeLocale(lng) ?? 'en',
    })
    .catch(() => null)
  return doc?.title ?? null
}

/**
 * Records the purchase from the Stripe session, in case the webhook hasn't
 * yet. A failure is only logged: the webhook may still deliver, and the
 * ownership check tells the truth either way.
 */
async function reconcile(payload: Payload, sessionId: string, userId: string) {
  try {
    await reconcileCheckoutSession({ payload, stripe: getStripe(), sessionId, userId })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    payload.logger.error(`[stripe] reconcile failed for session ${sessionId}: ${message}`)
  }
}
