import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02, flow A2 (area A: auth lifecycle).
 *
 * A failed login must look the same whether or not the account exists.
 * Payload answers a wrong password for an EXISTING username with "The email
 * or password provided is incorrect." but an unknown username with "The
 * username or password ...", and a locked account with a third message (for
 * its email and username alike), so anyone can test whether a username or
 * email is registered, and 5 bad logins also reveal it by locking it.
 * Expected: one identical answer for unknown and existing accounts.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

const message = (res: Awaited<ReturnType<typeof call>>) => res.json.errors?.[0]?.message as string

describe('failed login answers', () => {
  it('do not reveal whether a username exists', async () => {
    const user = await sandbox.user('qa1202-oracle')
    const username = user.email.split('@')[0]
    const known = await call('POST', '/api/users/login', { body: { username, password: 'nope' } })
    const unknown = await call('POST', '/api/users/login', {
      body: { username: `${username}-missing`, password: 'nope' },
    })
    expect(message(known)).toBe(message(unknown))
  })

  it('do not reveal a registered email through the lock message', async () => {
    const user = await sandbox.user('qa1202-oracle')
    const username = user.email.split('@')[0]
    for (let i = 0; i < 6; i++) {
      await call('POST', '/api/users/login', { body: { username, password: `wrong-${i}` } })
    }
    const registered = await call('POST', '/api/users/login', {
      body: { email: user.email, password: 'nope' },
    })
    const unknown = await call('POST', '/api/users/login', {
      body: { email: `missing-${user.email}`, password: 'nope' },
    })
    expect(message(registered)).toBe(message(unknown))
  })
})
