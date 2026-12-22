import { getPayload, type Payload, type RequiredDataFromCollectionSlug } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import type { User } from '@/payload-types'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: no museum could be created from the site. The server required
 * the ticket label, which the new-museum form (`MuseumCreateForm`) doesn't
 * ask, so every attempt ended in "This field is required" with every visible
 * field filled in. What the form sends must be enough. Real MongoDB.
 */
vi.mock('server-only', () => ({}))

const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let creator: User
let museumId: string | undefined

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  // Only super admins create museums.
  creator = await payload.create({
    collection: 'users',
    data: {
      email: `founder-${suffix}@example.com`,
      password: 'test-password-1',
      username: `founder_${suffix}`,
      name: { firstName: 'Founder', lastName: 'Spec', fullName: '' },
    },
  })
}, 60_000)

afterAll(async () => {
  if (museumId) await payload.delete({ collection: 'museums', id: museumId })
  if (creator) await payload.delete({ collection: 'users', id: creator.id })
})

it('creates a museum from what the form asks', async () => {
  const museum = await payload.create({
    collection: 'museums',
    data: {
      name: `New museum ${suffix}`,
      shortDescription: 'Opened tonight',
      location: { address: 'Via Prova 1', city: 'Bologna', latlng: [11.3426, 44.4949] },
    } as RequiredDataFromCollectionSlug<'museums'>,
    user: { ...creator, collection: 'users', isSuperAdmin: true },
    overrideAccess: false,
  })
  museumId = museum.id
  expect(museum.name).toBe(`New museum ${suffix}`)
})
