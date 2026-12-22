import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

/**
 * Regression: a missing work's page answered 404 but logged an
 * "unhandledRejection" on the server: the page's combined reads rejected
 * while it still awaited its translations, before anything observed them.
 * Only `next dev` writes this log; on a production server the spec skips.
 */
const origin = 'http://localhost:3000'
const LOG = '.next/dev/logs/next-development.log'

test("a missing work's 404 leaves no unhandled rejection", async ({ request }) => {
  test.setTimeout(300_000)
  test.skip(!existsSync(LOG), 'needs the next dev log')
  const count = () => readFileSync(LOG, 'utf8').split('unhandledRejection').length
  // Warm the route first, so its compile doesn't fall in the window.
  await request.get(`${origin}/en/object/000000000000000000000001`, { timeout: 240_000 })
  const before = count()
  const response = await request.get(`${origin}/en/object/000000000000000000000000`)
  expect(response.status()).toBe(404)
  await new Promise((resolve) => setTimeout(resolve, 2000))
  expect(count() - before).toBe(0)
})
