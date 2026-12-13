import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02, flow A1 (area A: auth lifecycle).
 *
 * `users` defined no `access.unlock`, so Payload's default (any signed-in
 * user) applied: a self-registered attacker called `POST /api/users/unlock`
 * (or GraphQL `unlockUser`) with a victim's username and cleared their
 * brute-force lock between every 5 guesses.
 * The per-account lock is gone since (N60: it let anybody lock somebody else
 * out; sign-ins are limited per client IP instead, see the
 * `login-username-oracle` spec), but unlock stays reserved to super admins.
 * Expected: a signed-in stranger is refused.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe("unlocking another user's account", () => {
  it('REST: a signed-in stranger is refused', async () => {
    const [victim, attacker] = await Promise.all([
      sandbox.user('qa1202-victim'),
      sandbox.user('qa1202-atk'),
    ])
    const unlock = await call('POST', '/api/users/unlock', {
      token: attacker.token,
      body: { username: victim.email.split('@')[0] },
    })
    expect(unlock.status).toBe(403)
  })

  it('GraphQL: unlockUser is refused too', async () => {
    const [victim, attacker] = await Promise.all([
      sandbox.user('qa1202-victim'),
      sandbox.user('qa1202-atk'),
    ])
    const gql = await call('POST', '/api/graphql', {
      token: attacker.token,
      body: {
        query: `mutation{unlockUser(username:"${victim.email.split('@')[0]}",email:"${victim.email}")}`,
      },
    })
    expect(gql.json.data?.unlockUser).not.toBe(true)
  })
})
