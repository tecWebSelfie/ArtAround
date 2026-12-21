import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: signing up with an email that already has an account answered
 * "username already registered" (Payload blames the username for both), and
 * the form marked the wrong field. Real MongoDB, Local API.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const email = `taken-${suffix}@example.com`
const created: string[] = []

const signUp = async (username: string, address: string) => {
  const user = await payload.create({
    collection: 'users',
    data: {
      email: address,
      password: 'test-password-1',
      username,
      name: { firstName: 'Taken', lastName: 'Spec' },
    } as never,
  })
  created.push(String(user.id))
}

/** The field a refused sign-up blames. */
const blamedField = (attempt: Promise<unknown>) =>
  attempt.then(
    () => null,
    (error: { data?: { errors?: { path: string }[] } }) => error.data?.errors?.map((e) => e.path),
  )

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  await signUp(`taken_${suffix}`, email)
})

afterAll(async () => {
  for (const id of created) await payload.delete({ collection: 'users', id })
})

describe('a sign-up refused as a duplicate', () => {
  it('blames the email when the email is taken, in any case', async () => {
    expect(await blamedField(signUp(`free_${suffix}`, email.toUpperCase()))).toEqual(['email'])
  })

  it('blames the username when only the username is taken', async () => {
    expect(await blamedField(signUp(`taken_${suffix}`, `free-${email}`))).toEqual(['username'])
  })
})
