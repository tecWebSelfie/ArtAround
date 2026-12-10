import { describe, expect, it } from 'vitest'
import type { Field, JoinField } from 'payload'
import { TOUR_CARD_POPULATE } from '@/lib/tour-summary'

/**
 * Regression: the museum page's and the profile's tour deck (`ToursCarousel`)
 * showed the "image unavailable" placeholder for every tour. Both read their
 * tours through a join (`museums.tours`, `users.authoredTours`), and Payload
 * populates a join's documents at most `maxDepth` levels deep, 1 by default:
 * the tours arrived with `thumbnail` (and every other relation) as bare ids,
 * whatever `depth` the page asked for. Verified on the Local API: depth 1, 2
 * and 3 all returned the thumbnail as a string.
 */
const { Museums } = await import('@/collections/Museums')
const { Users } = await import('@/collections/Users')

/** The named field, searched through tabs, rows and collapsibles. */
function findField(fields: Field[], name: string): Field | undefined {
  for (const field of fields) {
    if ('name' in field && field.name === name) return field
    if (field.type === 'tabs') {
      for (const tab of field.tabs) {
        const found = findField(tab.fields, name)
        if (found) return found
      }
    } else if ('fields' in field && Array.isArray(field.fields)) {
      const found = findField(field.fields, name)
      if (found) return found
    }
  }
  return undefined
}

describe.each([
  ['museums.tours', Museums.fields, 'tours'],
  ['users.authoredTours', Users.fields, 'authoredTours'],
])('the %s join behind a tour deck', (_label, fields, name) => {
  it("reaches the tours' covers (populates two levels: tour, then its thumbnail)", () => {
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
