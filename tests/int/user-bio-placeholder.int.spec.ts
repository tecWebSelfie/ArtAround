import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { dropPlaceholderBios } from '../../scripts/seed-catalog'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: `users.bio` (localized) had the default "This user has not
 * added a bio yet.", so every new account stored that English sentence as its
 * bio: the Italian profile showed it in English, and the owner's edit form
 * came pre-filled with it. Real MongoDB through the Local API.
 */
const PLACEHOLDER = 'This user has not added a bio yet.'
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: string[] = []

const newUser = async (tag: string) => {
  const user = await payload.create({
    collection: 'users',
    data: {
      email: `bio-${tag}-${suffix}@example.com`,
      password: 'test-password',
      username: `bio${tag}${suffix}`,
      name: { firstName: 'Bio', lastName: 'Spec', fullName: 'Bio Spec' },
    } as never,
    overrideAccess: true,
  })
  created.push(String(user.id))
  return user
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
})

afterAll(async () => {
  for (const id of created) {
    await payload.delete({ collection: 'users', id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('user bio placeholder', () => {
  it('stores no bio for a new account', async () => {
    const user = await newUser('new')
    const read = await payload.findByID({
      collection: 'users',
      id: user.id,
      locale: 'it',
      overrideAccess: true,
    })
    expect(read.bio ?? null).toBeNull()
  })

  it('drops the stored placeholder and keeps a written bio', async () => {
    const stale = await newUser('stale')
    const written = await newUser('written')
    const users = payload.db.collections.users!
    await users.updateOne(
      { _id: stale.id },
      { $set: { 'bio.en': PLACEHOLDER, 'bio.it': PLACEHOLDER } },
    )
    await users.updateOne({ _id: written.id }, { $set: { 'bio.en': 'I guide school groups.' } })

    await dropPlaceholderBios(payload)

    const raw = (id: string | number) =>
      users.findById(id, { bio: 1 }).lean() as Promise<{ bio?: Record<string, string> } | null>
    expect((await raw(stale.id))?.bio ?? {}).toEqual({})
    expect((await raw(written.id))?.bio).toEqual({ en: 'I guide school groups.' })
  })
})
