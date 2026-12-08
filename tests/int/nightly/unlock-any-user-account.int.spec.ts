import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02, flow A1 (area A: auth lifecycle).
 *
 * `users` defines no `access.unlock`, so Payload's default (any signed-in
 * user) applies: a self-registered attacker calls `POST /api/users/unlock`
 * (or GraphQL `unlockUser`) with a victim's username/email and clears their
 * brute-force lock. Combined with the public username, the attacker can try
 * 5 passwords, unlock, try 5 more, ... and the lock (5 attempts, 10 min)
 * never holds.
 * Expected: unlock is reserved to super admins; the victim stays locked.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

const badLogins = async (username: string, n: number) => {
  for (let i = 0; i < n; i++) {
    await call('POST', '/api/users/login', { body: { username, password: `wrong-${i}` } })
  }
}

async function lockedVictim() {
  const [victim, attacker] = await Promise.all([
    sandbox.user('qa1202-victim'),
    sandbox.user('qa1202-atk'),
  ])
  const username = victim.email.split('@')[0]!
  await badLogins(username, 5)
  const locked = await call('POST', '/api/users/login', {
    body: { username, password: 'Passw0rd!x' },
  })
  expect(locked.status).toBe(401) // the correct password is refused while locked
  return { victim, attacker, username }
}

describe("unlocking another user's locked account", () => {
  it('REST: a signed-in stranger cannot clear the lock', async () => {
    const { victim, attacker, username } = await lockedVictim()
    const unlock = await call('POST', '/api/users/unlock', {
      token: attacker.token,
      body: { username },
    })
    expect(unlock.status).toBe(403)
    const login = await call('POST', '/api/users/login', {
      body: { email: victim.email, password: 'Passw0rd!x' },
    })
    expect(login.status).toBe(401)
  })

  it('GraphQL: unlockUser is refused too', async () => {
    const { victim, attacker, username } = await lockedVictim()
    const gql = await call('POST', '/api/graphql', {
      token: attacker.token,
      body: { query: `mutation{unlockUser(username:"${username}",email:"${victim.email}")}` },
    })
    expect(gql.json.data?.unlockUser).not.toBe(true)
    const login = await call('POST', '/api/users/login', {
      body: { email: victim.email, password: 'Passw0rd!x' },
    })
    expect(login.status).toBe(401)
  })

  it('the lock holds across 15 guesses with an unlock between every 5', async () => {
    const { attacker, username } = await lockedVictim()
    let accepted = 0 // guesses really evaluated (answered "incorrect", not "locked")
    for (let round = 0; round < 3; round++) {
      await call('POST', '/api/users/unlock', { token: attacker.token, body: { username } })
      for (let i = 0; i < 5; i++) {
        const guess = await call('POST', '/api/users/login', {
          body: { username, password: `wrong-${round}-${i}` },
        })
        if (!/locked/i.test(guess.json.errors?.[0]?.message)) accepted++
      }
    }
    expect(accepted).toBe(0)
  })
})
