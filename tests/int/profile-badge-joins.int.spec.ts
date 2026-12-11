import { describe, expect, it } from 'vitest'
import type { Field, JoinField } from 'payload'

/**
 * Regression: the profile's badges (`UserBadges`) read each membership's
 * museum through the user's role joins. Payload populates a join's documents
 * at most `maxDepth` levels deep, 1 by default, so `membership.museum` came
 * back as a bare id: every staff badge fell back to the generic role label
 * and a verified-only creator showed no badge at all.
 */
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

describe.each(['curatorOf', 'directorOf', 'verifiedAt'])(
  'the users.%s join behind a profile badge',
  (name) => {
    it('reaches the membership museum (populates two levels: membership, then museum)', () => {
      const join = findField(Users.fields, name) as JoinField | undefined
      expect(join?.type).toBe('join')
      // Payload's default for a join is 1.
      expect(join?.maxDepth ?? 1).toBeGreaterThanOrEqual(2)
    })
  },
)
