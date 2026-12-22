import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { userSearchWhere } from '@/features/editing/lib/user-search'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the staff page's "Person" field, "Search by name or username",
 * answered "No users found" to a person's full name. Real MongoDB.
 */
vi.mock('server-only', () => ({}))

const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let userId: string | undefined

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const user = await payload.create({
    collection: 'users',
    data: {
      email: `ada-${suffix}@example.com`,
      password: 'test-password-1',
      username: `ada_${suffix}`,
      name: { firstName: 'Ada', lastName: `Lovelace${suffix}`, fullName: '' },
    },
  })
  userId = user.id
}, 60_000)

afterAll(async () => {
  if (userId) await payload.delete({ collection: 'users', id: userId })
})

const found = async (text: string) =>
  (await payload.find({ collection: 'users', where: userSearchWhere(text), depth: 0 })).docs.map(
    ({ id }) => id,
  )

it.each([
  [`Ada Lovelace${suffix}`],
  [`lovelace${suffix} ada`],
  [`@ada_${suffix}`],
  [`Ada Lovelace${suffix} (@ada_${suffix})`],
])('finds a person as "%s"', async (text) => {
  expect(await found(text)).toEqual([userId])
})

it('needs every word', async () => {
  expect(await found(`Grace Lovelace${suffix}`)).toEqual([])
})
