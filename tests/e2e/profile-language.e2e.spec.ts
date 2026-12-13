import { expect, test } from '@playwright/test'
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'

/**
 * A profile lists its author's tours and contents in the page's language.
 * Regression: the profile read had no locale, so on the deployed site
 * /it/user/<author> showed "Little explorers" where the marketplace showed the
 * same tour as "Piccoli esploratori". Data goes in through the Local API; the
 * Italian title is stored as the translator stores it.
 */
const origin = process.env.E2E_ORIGIN ?? 'http://localhost:3000'
const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let authorId: string
const created: { collection: 'users' | 'contents'; id: string }[] = []

test.beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const author = await payload.create({
    collection: 'users',
    data: {
      email: `pl-${suffix}@example.com`,
      password: 'test-password',
      username: `pl${suffix}`,
      name: { firstName: 'Profile', lastName: 'Language', fullName: 'Profile Language' },
    } as never,
    overrideAccess: true,
  })
  authorId = String(author.id)
  created.push({ collection: 'users', id: authorId })
  const content = await payload.create({
    collection: 'contents',
    locale: 'en',
    data: {
      title: `Count the mothers ${suffix}`,
      difficulty: 'easy',
      author: author.id,
      body: {
        root: {
          type: 'root',
          version: 1,
          direction: 'ltr',
          format: '',
          indent: 0,
          children: [
            { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'x' }] },
          ],
        },
      },
    } as never,
    overrideAccess: true,
  })
  created.push({ collection: 'contents', id: String(content.id) })
  await payload.db.collections.contents!.updateOne(
    { _id: content.id },
    { $set: { 'title.it': `Conta le madri ${suffix}` } },
  )
})

test.afterAll(async () => {
  for (const { collection, id } of [...created].reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

test("a profile lists its author's work in the page's language", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto(`${origin}/it/user/${authorId}?scope=all`, { timeout: 120_000 })
  await expect(page.getByText(`Conta le madri ${suffix}`).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(`Count the mothers ${suffix}`)).toHaveCount(0)
})
