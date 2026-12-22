/**
 * Checkout, server-only: what the sandbox shop (`/stripe-test`) sells: every
 * paid content and every tour with one, at the price this visitor would pay.
 */

import 'server-only'

import type { Payload } from 'payload'

import { quoteCheckout } from '@/features/checkout/lib/checkout-quote'
import { withVisitableStops } from '@/features/tours/lib/tour-summary'
import type { User } from '@/payload-types'

export type ShopItem = {
  collection: 'contents' | 'tours'
  id: string
  title: string
  /** Price with nothing owned yet. */
  listPriceCents: number
  /** What this visitor would pay now (`quoteCheckout`); 0 = already readable. */
  priceCents: number
}

export async function listShopItems(payload: Payload, user: User | null): Promise<ShopItem[]> {
  // Read as the visitor: a private tour (a class visit, a planned one) would
  // show its title to everyone, and its quote, which reads as the visitor
  // too, would fail the whole page.
  const viewer = { user, overrideAccess: false as const }
  // Paid contents, and the tours that contain at least one of them.
  const contents = await payload.find({
    collection: 'contents',
    where: { price: { greater_than: 0 } },
    limit: 50,
    depth: 0,
    select: { title: true, price: true },
    ...viewer,
  })
  const tours = await payload.find({
    collection: 'tours',
    where: { contents: { in: contents.docs.map((doc) => doc.id) } },
    limit: 50,
    depth: 0,
    select: { title: true, contents: true, visitableContents: true },
    ...viewer,
  })

  // Signed in: the same quote checkout will charge (0 = nothing left to buy).
  // Anonymous: the list price, i.e. every paid content still locked.
  const quote = async (collection: 'contents' | 'tours', id: string, listPrice: number) =>
    user ? (await quoteCheckout(payload, user, collection, id)).amountCents : listPrice
  const paidContents = new Map(contents.docs.map((doc) => [String(doc.id), doc.price ?? 0]))

  const candidates: ShopItem[] = await Promise.all([
    ...contents.docs.map(async (doc) => ({
      collection: 'contents' as const,
      id: String(doc.id),
      title: doc.title,
      listPriceCents: doc.price ?? 0,
      priceCents: await quote('contents', String(doc.id), doc.price ?? 0),
    })),
    ...tours.docs.map(async (doc) => {
      // List price of what a buyer is charged for: the visitable stops only,
      // like `quoteCheckout`.
      const listPrice = (withVisitableStops(doc).contents ?? [])
        .map((content) => paidContents.get(typeof content === 'string' ? content : content.id) ?? 0)
        .reduce((sum, cents) => sum + cents, 0)
      return {
        collection: 'tours' as const,
        id: String(doc.id),
        title: doc.title,
        listPriceCents: listPrice,
        priceCents: await quote('tours', String(doc.id), listPrice),
      }
    }),
  ])

  // A tour whose paid stops are all unavailable has nothing to sell (it would
  // otherwise read as "Owned" at price 0).
  return candidates.filter((item) => item.listPriceCents > 0)
}
