import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { requireMongoDB } from '../../helpers/mongodb'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02, flow A3 (area A: auth lifecycle).
 *
 * A password-reset link (emailed, valid 1 h) must stop working once the
 * account's password changed by other means, and resetting a password
 * (typically after a suspected compromise) must end the sessions opened with
 * the old one. Payload keeps the reset token after a successful login and
 * after `PATCH /api/users/:id { password }`, and `reset-password` leaves the
 * existing JWTs valid, so a leaked old mail or a stolen session survives the
 * victim's own recovery.
 * Expected: the token is refused after a password change; old JWTs are
 * refused after a reset.
 */
const sandbox = new Sandbox()
let payload: Payload
beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
})
afterAll(() => sandbox.cleanup())

async function requestReset(email: string) {
  await call('POST', '/api/users/forgot-password', { body: { email } })
  const found = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    showHiddenFields: true,
    overrideAccess: true,
    limit: 1,
    depth: 0,
  })
  return (found.docs[0] as unknown as { resetPasswordToken: string }).resetPasswordToken
}

describe('password reset lifecycle', () => {
  it('a reset token is refused after the user changed the password', async () => {
    const user = await sandbox.user('qa1202-reset')
    const token = await requestReset(user.email)
    const patch = await call('PATCH', `/api/users/${user.id}`, {
      token: user.token,
      body: { password: 'NewPassw0rd!y' },
    })
    expect(patch.status).toBe(200)
    const reset = await call('POST', '/api/users/reset-password', {
      body: { token, password: 'Hijack1!zz' },
    })
    expect(reset.status).toBe(403)
  })

  it('a reset token is refused after a successful login', async () => {
    const user = await sandbox.user('qa1202-reset')
    const token = await requestReset(user.email)
    const login = await call('POST', '/api/users/login', {
      body: { email: user.email, password: 'Passw0rd!x' },
    })
    expect(login.status).toBe(200)
    const reset = await call('POST', '/api/users/reset-password', {
      body: { token, password: 'Hijack1!zz' },
    })
    expect(reset.status).toBe(403)
  })

  it('resetting the password ends the sessions opened before', async () => {
    const user = await sandbox.user('qa1202-reset')
    const token = await requestReset(user.email)
    const reset = await call('POST', '/api/users/reset-password', {
      body: { token, password: 'Reset1!zzz' },
    })
    expect(reset.status).toBe(200)
    const me = await call('GET', '/api/users/me', { token: user.token })
    expect(me.json.user).toBeFalsy()
  })
})
