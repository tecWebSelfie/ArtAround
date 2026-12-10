import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, P1): `formBuilderPlugin({})` is registered
 * in `src/payload.config.ts` with no access overrides, so its two collections
 * keep the plugin's bare defaults
 * (`node_modules/@payloadcms/plugin-form-builder/dist/collections/Forms/index.js`
 * and `.../FormSubmissions/index.js`): `forms` sets only `read: () => true`
 * and `form-submissions` sets only `create: () => true`, `read: !!user`,
 * `update: () => false`. Every access function the plugin leaves unset falls
 * back to Payload's own default, `Boolean(user)` (any signed-in user). The
 * app never uses forms (AGENTS.md), yet any self-registered account can
 * create, rewrite and delete any form, and read, list and delete every
 * visitor's submission (personal data such as an email address).
 * Expected behaviour: forms are managed by super admins only; anyone may
 * still read a form and submit to it; submissions are readable and deletable
 * by super admins only.
 */
const sandbox = new Sandbox()
const forms: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of forms) await call('DELETE', `/api/forms/${id}`, { token })
  await sandbox.cleanup()
})

describe('forms and form-submissions access', () => {
  it('keeps forms and their submissions to super admins, except public read/submit', async () => {
    const [admin, plain] = await Promise.all([sandbox.admin(), sandbox.user('formatk')])

    const created = await call('POST', '/api/forms', {
      token: admin,
      body: {
        title: 'qa-admin-form',
        fields: [{ blockType: 'email', name: 'email', label: 'Email', required: true }],
        confirmationType: 'redirect',
        redirect: { url: 'https://example.com/thanks' },
      },
    })
    expect(created.status).toBe(201)
    const formId = created.json.doc.id as string
    forms.push(formId)

    // A visitor (no account) submits personal data: still public.
    const submitted = await call('POST', '/api/form-submissions', {
      body: { form: formId, submissionData: [{ field: 'email', value: 'visitor@qa.test' }] },
    })
    expect(submitted.status).toBe(201)
    const submissionId = submitted.json.doc.id as string

    // A plain signed-in user cannot create, rewrite or delete forms...
    const create = await call('POST', '/api/forms', {
      token: plain.token,
      body: {
        title: 'qa-plain-form',
        fields: [{ blockType: 'email', name: 'email', label: 'Email', required: true }],
        confirmationType: 'redirect',
        redirect: { url: 'https://example.com/thanks' },
      },
    })
    if (create.status === 201) forms.push(create.json.doc.id as string)
    expect(create.status).toBe(403)
    const patch = await call('PATCH', `/api/forms/${formId}`, {
      token: plain.token,
      body: { title: 'pwned' },
    })
    expect(patch.status).toBe(403)
    const delForm = await call('DELETE', `/api/forms/${formId}`, { token: plain.token })
    expect(delForm.status).toBe(403)

    // ...nor read, list or delete the visitors' submissions.
    const one = await call('GET', `/api/form-submissions/${submissionId}`, { token: plain.token })
    expect(one.status).toBe(403)
    const list = await call('GET', '/api/form-submissions?limit=100', { token: plain.token })
    expect(list.status === 403 || list.json.docs?.length === 0).toBe(true)
    const delSub = await call('DELETE', `/api/form-submissions/${submissionId}`, {
      token: plain.token,
    })
    expect(delSub.status).toBe(403)

    // The form stays publicly readable; the super admin still reads the submission.
    expect((await call('GET', `/api/forms/${formId}`)).status).toBe(200)
    const kept = await call('GET', `/api/form-submissions/${submissionId}`, { token: admin })
    expect(kept.status).toBe(200)
  })
})
