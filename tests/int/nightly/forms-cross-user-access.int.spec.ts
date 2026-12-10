import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, P1): `formBuilderPlugin({})` is registered
 * in `src/payload.config.ts` with no `formOverrides`/`formSubmissionOverrides`,
 * so its two collections keep the plugin's bare defaults
 * (`node_modules/@payloadcms/plugin-form-builder/dist/collections/Forms/index.js`
 * and `.../FormSubmissions/index.js`): `forms` sets only `read: () => true`
 * and `form-submissions` sets only `create: () => true`, `read: !!user`,
 * `update: () => false`. Every access function the plugin leaves unset falls
 * back to Payload's own default, `Boolean(user)`
 * (`payload/dist/auth/defaultAccess.js`) — "any signed-in user", not "the
 * owner". `AGENTS.md` notes the app never reads or writes `forms` at all, so
 * this is dead surface nobody is meant to use, but it is reachable over REST
 * by any self-registered account:
 *  - `forms.create/update/delete` have no owner check: a second user can
 *    rewrite or delete a form they did not create (demonstrated below), and
 *    the same unrestricted `delete` lets any signed-in user wipe anyone
 *    else's submissions.
 *  - `form-submissions.read` (`!!user`) lets any signed-in user list and
 *    read every visitor's submission to every form, including the personal
 *    data (e.g. an email address) an anonymous visitor typed into someone
 *    else's form.
 * Expected behaviour: only the form's/submission's own author (or a super
 * admin) can write or delete it, and the author of a FORM, not every
 * signed-in user, can read its submissions.
 */
const sandbox = new Sandbox()
const forms: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of forms) await call('DELETE', `/api/forms/${id}`, { token })
  await sandbox.cleanup()
})

describe('forms and form-submissions access', () => {
  it('lets any signed-in user rewrite, delete and read what another user owns', async () => {
    const [owner, attacker] = await Promise.all([sandbox.user('formown'), sandbox.user('formatk')])

    const created = await call('POST', '/api/forms', {
      token: owner.token,
      body: {
        title: 'qa-owner-form',
        fields: [{ blockType: 'email', name: 'email', label: 'Email', required: true }],
        confirmationType: 'redirect',
        redirect: { url: 'https://example.com/thanks' },
      },
    })
    expect(created.status).toBe(201)
    const formId = created.json.doc.id as string
    forms.push(formId)

    // A visitor (no account) submits personal data to the owner's form.
    const submitted = await call('POST', '/api/form-submissions', {
      body: { form: formId, submissionData: [{ field: 'email', value: 'visitor@qa.test' }] },
    })
    expect(submitted.status).toBe(201)
    const submissionId = submitted.json.doc.id as string

    // BUG: an unrelated signed-in user can rewrite the owner's form...
    const hijack = await call('PATCH', `/api/forms/${formId}`, {
      token: attacker.token,
      body: { title: 'pwned-by-attacker' },
    })
    expect(hijack.status).toBe(403) // currently 200

    // ...and read the visitor's personal submission to it.
    const leaked = await call('GET', `/api/form-submissions/${submissionId}`, {
      token: attacker.token,
    })
    expect(leaked.status).toBe(403) // currently 200, exposing submissionData

    // ...and delete it outright.
    const wiped = await call('DELETE', `/api/form-submissions/${submissionId}`, {
      token: attacker.token,
    })
    expect(wiped.status).toBe(403) // currently 200

    const stillThere = await call('GET', `/api/form-submissions/${submissionId}`, {
      token: owner.token,
    })
    expect(stillThere.status).toBe(200)
  })
})
