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

  // Regression: no maximum but Payload's 40,000 characters, so a username of
  // thousands of letters (one unbreakable word) reached every card and profile.
  const tooLong = `u${suffix}${'x'.repeat(30)}`
  for (const username of [
    'ab',
    'has space',
    `someone-${suffix}@example.com`,
    'slash/name',
    tooLong,
  ]) {
    it(`refuses "${username}"`, async () => {
      await expect(signUp(username)).rejects.toThrow(/invalid: Username/)
    })
  }
})

/**
 * Regression: the password minimum (8 characters) also lived only in the
 * form: Payload's own is 3, so a REST sign-up or password change took
 * "abcd". Trusted server code (seeds, overrideAccess) is left alone.
 */
describe('password length', () => {
  const signUpWith = (password: string) =>
    payload
      .create({
        collection: 'users',
        overrideAccess: false,
        data: {
          email: `pw-${created.length}-${suffix}@example.com`,
          password,
          username: `pw${created.length}${suffix}`,
          name: { firstName: 'Pass', lastName: 'Spec' },
        } as never,
      })
      .then((user) => {
        created.push(String(user.id))
        return user
      })

  it('refuses a password shorter than 8 characters', async () => {
    await expect(signUpWith('abcd')).rejects.toThrow(/invalid: password/)
  })

  it('accepts 8 characters', async () => {
    await expect(signUpWith('abcdefgh')).resolves.toBeTruthy()
  })

  it('refuses a short password on change', async () => {
    const user = await signUpWith('abcdefgh')
    await expect(
      payload.update({
        collection: 'users',
        id: user.id,
        data: { password: 'abc1' } as never,
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(/invalid: password/)
  })
})

/**
 * Regression: a name of only spaces passed the server's `required` (the form
 * trims, the REST API didn't), so a profile could be titled "   ".
 */
describe('names', () => {
  const signUpNamed = (firstName: string, lastName: string) =>
    payload
      .create({
        collection: 'users',
        overrideAccess: false,
        data: {
          email: `nm-${created.length}-${suffix}@example.com`,
          password: 'abcdefgh',
          username: `nm${created.length}${suffix}`,
          name: { firstName, lastName },
        } as never,
      })
      .then((user) => {
        created.push(String(user.id))
        return user
      })

  it('refuses a blank first or last name', async () => {
    await expect(signUpNamed('   ', 'Spec')).rejects.toThrow(/First Name/)
    await expect(signUpNamed('Name', ' ')).rejects.toThrow(/Last Name/)
  })

  it('stores names without their surrounding spaces', async () => {
    const user = await signUpNamed('  Ada ', ' Lovelace  ')
    expect(user.name).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' })
  })

  // Regression: names and bio had no length cap anywhere, so a REST call
  // could store a megabyte "name" shown on every card and profile.
  it('refuses a name longer than 60 characters', async () => {
    await expect(signUpNamed('A'.repeat(61), 'Spec')).rejects.toThrow(/First Name/)
    await expect(signUpNamed('A'.repeat(60), 'Spec')).resolves.toBeTruthy()
  })

  it('refuses a bio longer than 500 characters', async () => {
    const user = await signUpNamed('Bio', 'Spec')
    const setBio = (bio: string) =>
      payload.update({
        collection: 'users',
        id: user.id,
        data: { bio } as never,
        overrideAccess: false,
        user,
      })
    await expect(setBio('b'.repeat(501))).rejects.toThrow(/Bio/)
    await expect(setBio('b'.repeat(500))).resolves.toBeTruthy()
  })
})
