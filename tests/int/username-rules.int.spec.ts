import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the username rules (3+ characters: letters, numbers, dots,
 * dashes, underscores) lived only in the sign-up form. The REST API, which
 * anyone can call to sign up, took any username: one character, spaces, or
 * someone else's email address, shown as "@victim@example.com" on a profile
 * and typed in the same sign-in field as emails. Real MongoDB, Local API
 * without overrideAccess, as a REST sign-up runs.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: string[] = []

const signUp = (username: string) =>
  payload
    .create({
      collection: 'users',
      data: {
        email: `rules-${created.length}-${suffix}@example.com`,
        password: 'test-password-1',
        username,
        name: { firstName: 'Rule', lastName: 'Spec' },
      } as never,
    })
    .then((user) => {
      created.push(String(user.id))
      return user
    })

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
})

afterAll(async () => {
  for (const id of created) {
    await payload.delete({ collection: 'users', id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('username rules', () => {
  it('accepts a username the sign-up form accepts', async () => {
    await expect(signUp(`ok.user_${suffix}`)).resolves.toBeTruthy()
  })

  for (const username of ['ab', 'has space', `someone-${suffix}@example.com`, 'slash/name']) {
    it(`refuses "${username}"`, async () => {
      await expect(signUp(username)).rejects.toThrow(/invalid: Username/)
    })
  }
})
