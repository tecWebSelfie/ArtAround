import { describe, expect, it } from 'vitest'
import type { Field, JoinField } from 'payload'
import { TOUR_CARD_POPULATE } from '@/features/tours/lib/tour-summary'

/**
 * Regression: the museum page's and the profile's tour deck (`ToursCarousel`)
 * showed the "image unavailable" placeholder for every tour. Both read their
 * tours through a join (`museums.tours`, `users.authoredTours`), and Payload
 * populates a join's documents at most `maxDepth` levels deep, 1 by default:
 * the tours arrived with `thumbnail` (and every other relation) as bare ids,
 * whatever `depth` the page asked for. Verified on the Local API: depth 1, 2
 * and 3 all returned the thumbnail as a string.
 *
 * The profile's content deck (`ContentsCarousel`) had the same problem
 * (`users.authoredContents`, its contents' `images` as bare ids), so it is
 * held to the same rule here.
 */
const { Museums } = await import('@/collections/Museums')
const { Users } = await import('@/collections/Users')

/** The fields nested inside a field: a tab's fields, or a row's, group's or array's own. */
function childFields(field: Field): Field[] {
  if (field.type === 'tabs') return field.tabs.flatMap((tab) => tab.fields)
  return 'fields' in field && Array.isArray(field.fields) ? field.fields : []
}

/** The named field, searched through tabs, rows and collapsibles. */
function findField(fields: Field[], name: string): Field | undefined {
  const own = fields.find((field) => 'name' in field && field.name === name)
  if (own) return own
  for (const field of fields) {
    const found = findField(childFields(field), name)
    if (found) return found
  }
  return undefined
}

describe.each([
  ['museums.tours', Museums.fields, 'tours', 'the tours'],
  ['users.authoredTours', Users.fields, 'authoredTours', 'the tours'],
  ['users.authoredContents', Users.fields, 'authoredContents', 'the contents'],
])('the %s join behind a card deck', (_label, fields, name, docs) => {
  it(`reaches ${docs}' own pictures (populates two levels: the doc, then its picture)`, () => {
    const join = findField(fields, name) as JoinField | undefined
    expect(join?.type).toBe('join')
    // Payload's default for a join is 1.
    expect(join?.maxDepth ?? 1).toBeGreaterThanOrEqual(2)
  })
})

describe('TOUR_CARD_POPULATE', () => {
  it("keeps the card's figures and cover, not the tour's museum (its whole map) or author", () => {
    expect(TOUR_CARD_POPULATE).toMatchObject({
      title: true,
      thumbnail: true,
      contents: true,
      visitableContents: true,
    })
    expect(TOUR_CARD_POPULATE).not.toHaveProperty('museum')
    expect(TOUR_CARD_POPULATE).not.toHaveProperty('author')
  })
})
