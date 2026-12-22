import type { Metadata, Route } from 'next'

import type { Payload } from 'payload'

import { getT } from '@/i18n.server'
import { hasPurchased } from '@/features/checkout/lib/entitlements'
import { reconcileCheckoutSession } from '@/features/checkout/lib/purchases'
import { getSession } from '@/features/auth/lib/session'
import { getStripe } from '@/features/checkout/lib/stripe'
import { CheckoutOutcome } from '@/features/checkout/components/CheckoutOutcome'
import { checkoutItem } from '@/features/checkout/lib/outcome-item'
import { checkoutReturn, checkoutSessionId } from '@/features/checkout/lib/return-path'

export const dynamic = 'force-dynamic'

// A name true in every state: "Payment received" also titled the pages
// saying the payment was not confirmed yet, or asking to sign in first.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('checkout')
  return { title: t('Your purchase') }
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
 * foreign session, or a Stripe outage. Ownership picks the state, and each
 * state keeps its own mark and words: a payment Stripe has not confirmed yet
 * never borrows the success check (reports/Checkout outcome page design.md).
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
  // Label and id apart: the outcome puts the long id on its own line.
  const reference = sessionId ? { label: t('Payment reference'), value: sessionId } : undefined
  const backLabel = {
    tour: t('Back to the tour'),
    content: t('Back to the content'),
    navigator: t('Back to the navigator'),
  }[back.kind]
  const action = { label: backLabel, href: back.href }
  // This page's own URL, for the states that offer to re-check it (the page is
  // force-dynamic: a reload really re-reads Stripe and the purchase).
  const here = `/${lng}/checkout/success?${new URLSearchParams(
    Object.entries(search).flatMap(([key, value]) =>
      typeof value === 'string' ? [[key, value]] : [],
    ),
  )}`

  if (!user) {
    return (
      <CheckoutOutcome
        status="signed-out"
        title={t('Sign in to see your purchase')}
        description={t(
          'Purchases are saved to the account that paid. Sign in with it to find yours unlocked.',
        )}
        item={await checkoutItem(payload, back.target, lng)}
        detail={reference}
        action={{
          label: t('Sign in'),
          href: `/${lng}/login?next=${encodeURIComponent(here)}` as Route,
        }}
        // The item stays browsable before signing in.
        secondaryAction={action}
      />
    )
  }

  if (sessionId) await reconcile(payload, sessionId, user.id)

  // Ownership, and what was bought so the page names it ("Masterpieces of
  // the Pinacoteca is unlocked"), read together. In parallel on purpose:
  // this page is reached after paying, so ownership is almost always
  // confirmed, and waiting for it first would add a round trip to that
  // common case; the rare pending payment wastes one small read.
  const [owned, item] = await Promise.all([
    back.target ? hasPurchased(payload, user.id, back.target.collection, back.target.id) : false,
    checkoutItem(payload, back.target, lng),
  ])

  // What was unlocked: a whole tour's paid contents or a single purchase,
  // named when its title is known.
  let unlocked: string
  if (back.kind === 'tour') {
    unlocked = item
      ? t('The paid contents of “{{title}}” are now unlocked on your account.', {
          title: item.title,
        })
      : t('The paid contents of this tour are now unlocked on your account.')
  } else {
    unlocked = item
      ? t('“{{title}}” is now unlocked on your account.', { title: item.title })
      : t('Your purchase is now unlocked on your account.')
  }

  return owned ? (
    <CheckoutOutcome
      status="success"
      title={t('Payment received')}
      lead={unlocked}
      item={item}
      detail={reference}
      action={action}
    />
  ) : (
    <CheckoutOutcome
      status="pending"
      title={t('Payment not confirmed yet')}
      description={t(
        'Stripe has not confirmed this payment to us yet. It unlocks on your account as soon as it does; there is nothing else to do.',
      )}
      item={item}
      detail={reference}
      action={action}
      secondaryAction={{ label: t('Check the status'), href: here as Route }}
    />
  )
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
