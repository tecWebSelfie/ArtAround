import { expect, test } from '@playwright/test'
import { chooseFromManage } from '../../helpers/open-manage'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-12-09, flow editor with two tabs (area D). Medium.
 *
 * The content editor (`ContentEditForm`) loads a snapshot of the content when
 * "Edit content" is pressed and its Save sends EVERY field of that snapshot back
 * (`title`, `difficulty`, `visibility`, `license`, `price`), with no
 * `updatedAt` / version check. So a second tab that was open before the
 * author made the content private silently makes it PUBLIC again (and it is
 * indexed in search again) the moment it saves an unrelated edit such as a new
 * title; more generally the last save wins on every field.
 *
 * Correct behaviour: a save only sends what the user changed (or is refused
 * when the content changed meanwhile); the content stays private.
 */
test.setTimeout(120_000)

test('a stale second tab does not make a private content public again', async ({
  browser,
  request,
}) => {
  const fixture = requireTourFixture()
  const origin = new URL(fixture.url).origin
  const object = await (
    await request.get(`${origin}/api/objects/${fixture.objectIds[0]}?depth=0`)
  ).json()
  expect(object.id).toBeTruthy()

  // A fresh author with one public content, signed in through the API.
  const stamp = Date.now().toString(36)
  const email = `qa-stale-${stamp}@qa.test`
  const password = 'Passw0rd!x'
  await request.post(`${origin}/api/users`, {
    data: { email, password, username: `qastale${stamp}`, name: { firstName: 'Q', lastName: 'S' } },
  })
  const context = await browser.newContext()
  const login = await context.request.post(`${origin}/api/users/login`, {
    data: { email, password },
  })
  const { token, user } = await login.json()
  const body = {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [
        {
          type: 'paragraph',
          format: '',
          indent: 0,
          version: 1,
          direction: 'ltr',
          children: [
            {
              type: 'text',
              text: 'body',
              version: 1,
              format: 0,
              detail: 0,
              mode: 'normal',
              style: '',
            },
          ],
        },
      ],
    },
  }
  const created = await context.request.post(`${origin}/api/contents`, {
    data: {
      title: `qa stale ${stamp}`,
      body,
      difficulty: 'easy',
      rightsDeclaredAt: new Date().toISOString(),
      attachToObject: object.id,
    },
  })
  const id = (await created.json()).doc.id as string

  try {
    const open = async () => {
      const page = await context.newPage()
      await page.goto(`${origin}/en/content/${id}`)
      await chooseFromManage(page, /^Edit content/)
      await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
      // The form is loaded once the title field shows the stored value.
      await expect(page.getByLabel('Title')).toHaveValue(`qa stale ${stamp}`)
      return page
    }
    const stale = await open()
    const fresh = await open()

    // Tab 2 makes it private.
    await fresh.getByText('Private', { exact: true }).click()
    await fresh.getByRole('button', { name: 'Save' }).click()
    await expect
      .poll(
        async () =>
          (await (await context.request.get(`${origin}/api/contents/${id}?depth=0`)).json())
            .visibility,
      )
      .toBe('private')

    // Tab 1 (loaded before) only renames it.
    await stale.getByLabel('Title').fill(`qa stale renamed ${stamp}`)
    await stale.getByRole('button', { name: 'Save' }).click()
    await expect
      .poll(
        async () =>
          (await (await context.request.get(`${origin}/api/contents/${id}?depth=0`)).json()).title,
      )
      .toBe(`qa stale renamed ${stamp}`)

    const final = await (await context.request.get(`${origin}/api/contents/${id}?depth=0`)).json()
    expect(final.visibility).toBe('private')
  } finally {
    const admin = await request.post(`${origin}/api/users/login`, {
      data: { email: 'dev@payloadcms.com', password: 'test' },
    })
    const adminToken = (await admin.json()).token
    await request.delete(`${origin}/api/contents/${id}`, {
      headers: { authorization: `JWT ${adminToken}` },
    })
    await request.delete(`${origin}/api/users/${user.id}`, {
      headers: { authorization: `JWT ${adminToken}` },
    })
    void token
    await context.close()
  }
})
