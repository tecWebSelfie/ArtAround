'use client'

/**
 * Checkout: client hook that calls `POST /api/checkout` and redirects to Stripe.
 * Used by `BuyButton`, `UnlockContentButton` and the tour page (`TourPage`).
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Starts a sandbox Stripe Checkout Session through `POST /api/checkout` and
 * sends the browser to Stripe's hosted page. The server prices the purchase
 * for the signed-in visitor (`src/features/checkout/lib/checkout-quote.ts`), so callers only say
 * *what* is being bought. Used by `BuyButton` and the tour page's unlock modal.
 */
export function useCheckout() {
  const { t } = useTranslation('checkout')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Back from Stripe: the browser may restore this very page from its
  // back/forward cache, still loading. It is then ready to buy again.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])
  // The route's `error` text is English only: its `code` says why, in the
  // page's language.
  const refusal = (code: string | undefined) =>
    code === 'unauthenticated'
      ? t('Sign in to buy this.')
      : code === 'owned'
        ? t('You can already read all of this.')
        : code === 'too-many'
          ? t('Too many paid contents to buy at once.')
          : code === 'not-found'
            ? t('This is no longer for sale.')
            : t('Checkout failed. Please try again.')

  async function startCheckout(input: {
    collection: 'contents' | 'tours'
    id: string
    locale: string
  }) {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      const data = (await res.json().catch(() => ({}))) as { url?: string; code?: string }
      if (res.ok && data.url) {
        // Leaves the app: keep the loading state until the page unloads.
        window.location.href = data.url
        return
      }
      setError(refusal(data.code))
    } catch {
      setError(refusal(undefined))
    }
    setLoading(false)
  }

  return { startCheckout, loading, error }
}
