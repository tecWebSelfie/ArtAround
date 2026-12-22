/**
 * Checkout: price formatting and the "locked" rule (paid and body withheld by
 * field access). Pure helpers shared by server and client; prices are integer euro cents.
 */

import type { Content } from '@/payload-types'

/**
 * Prices are stored as integer euro cents (`contents.price`). Formatting
 * follows the visitor's language through `Intl.NumberFormat`, which localizes
 * separators and symbol placement ("€ 4,50" / "€4.50") but not the currency
 * itself: choosing and converting to a local currency needs the visitor's
 * region and exchange rates, which belong to the payments workstream.
 */
export const PRICE_CURRENCY = 'EUR'

export function formatPrice(cents: number, lng: string) {
  return new Intl.NumberFormat(lng, { style: 'currency', currency: PRICE_CURRENCY }).format(
    cents / 100,
  )
}

/**
 * The prices Stripe can charge: at least €0.50 (its minimum for euros) and
 * whole cents. The cap keeps a tour's checkout, up to 20 contents
 * (`MAX_UNLOCKS`), below Stripe's €999,999.99 per payment. A price outside
 * these made the content unbuyable: its checkout failed on Stripe's side.
 */
export const MIN_PRICE_CENTS = 50
export const MAX_PRICE_CENTS = 999_999

/** What is wrong with a price, or null when it is free or chargeable. */
export function priceProblem(cents: number | null | undefined) {
  if (cents == null || cents === 0) return null
  if (!Number.isInteger(cents)) return 'whole-cents' as const
  if (cents < MIN_PRICE_CENTS) return 'too-low' as const
  if (cents > MAX_PRICE_CENTS) return 'too-high' as const
  return null
}

export const isPaid = (content: Pick<Content, 'price'>) => (content.price ?? 0) > 0

/**
 * A paid content is locked for the visitor when the server withheld its body:
 * field-level access already accounts for authorship, museum staff and
 * purchases, so the page never re-implements those rules.
 */
export const isLocked = (content: Pick<Content, 'price' | 'body'>) =>
  isPaid(content) && content.body == null

/** A tour costs the sum of the contents the visitor cannot read yet. */
export function lockedTotal(contents: Pick<Content, 'price' | 'body'>[]) {
  return contents.filter(isLocked).reduce((sum, content) => sum + (content.price ?? 0), 0)
}
