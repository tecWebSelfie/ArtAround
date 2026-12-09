import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09, flow profile (area D). Low. Same family as
 * `wrong-type-500`, on a field that spec does not cover.
 *
 * `name.firstName` / `name.lastName` of a user accept an object or an array
 * and the write crashes with 500 "Something went wrong." instead of the 400
 * validation error every other malformed field gets: on public sign-up
 * (`POST /api/users`) and on the owner's profile edit (`PATCH /api/users/:id`).
 * Expected: 400 (the same answer as `username: {a: 1}`).
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe('a malformed user name', () => {
  it('is a 400 on profile edit', async () => {
    const me = await sandbox.user('qaname')
    const object = await call('PATCH', `/api/users/${me.id}`, {
      token: me.token,
      body: { name: { firstName: { a: 1 } } },
    })
    const array = await call('PATCH', `/api/users/${me.id}`, {
      token: me.token,
      body: { name: { lastName: ['x'] } },
    })
    expect([object.status, array.status]).toEqual([400, 400])
  })

  it('is a 400 on sign-up', async () => {
    const username = `qaname${Math.random().toString(36).slice(2, 8)}`
    const res = await call('POST', '/api/users', {
      body: {
        email: `${username}@qa.test`,
        password: 'Passw0rd!x',
        username,
        name: { firstName: { a: 1 }, lastName: 'b' },
      },
    })
    expect(res.status).toBe(400)
  })
})
