import { expect, test } from '@playwright/test'

/**
 * Regressions found on the deployed site (2026-12-11):
 * - a missing page (an unknown path such as `/en/profile`, or a tour id that
 *   does not exist) showed Next's bare black "404 | This page could not be
 *   found." screen, with no header, no translation and no way back;
 * - `/en/marketplace?page=999` showed "103 results" above "No results found",
 *   and a fractional `?page=1.5` reached the search as page 1.5; the
 *   `/search/*` pages did the same ("12 results" above "No visits found",
 *   a pager reading "0.5 1.5 / 5 2.5").
 * Needs a dev server (the config reuses the running one) and the search
 * index of `pnpm seed:e2e`.
 */
const origin = 'http://localhost:3000'

test.describe('missing pages', () => {
  for (const path of ['/en/no-such-page', '/en/tour/000000000000000000000000']) {
    test(`${path} keeps the site header and offers a way back`, async ({ page }) => {
      const response = await page.goto(`${origin}${path}`)
      expect(response?.status()).toBe(404)
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible({
        timeout: 60_000,
      })
      await expect(page.getByRole('link', { name: 'Go to the navigator' })).toHaveAttribute(
        'href',
        '/en/navigator',
      )
    })
  }

  test('is translated in the page language', async ({ page }) => {
    await page.goto(`${origin}/it/no-such-page`)
    await expect(page.getByRole('heading', { name: 'Pagina non trovata' })).toBeVisible({
      timeout: 60_000,
    })
  })
})

test.describe('marketplace pages', () => {
  test('a page past the last one goes to the last page', async ({ page }) => {
    await page.goto(`${origin}/en/marketplace?page=999`)
    await expect(page).toHaveURL(/[?&]page=(?!999$)\d+$/, { timeout: 60_000 })
    const last = new URL(page.url()).searchParams.get('page')!
    expect(last).not.toBe('999')
    // The page it lands on is the last button of the pagination (the price
    // and kind filters mark their choice with data-active too). Only the
    // visible one counts: the redirect can leave the page=999 render in the
    // DOM, hidden, with its own active button (seen in CI).
    await expect(page.locator('button[aria-current="page"]').filter({ visible: true })).toHaveText(
      last,
    )
    await expect(page.getByRole('button', { name: String(Number(last) + 1) })).toHaveCount(0)
  })

  test('a fractional page is read as a whole page', async ({ page }) => {
    await page.goto(`${origin}/en/marketplace?page=1.5`)
    // Page 1: the first page button is the current one.
    await expect(
      page.locator('[data-active="true"]', { hasText: /^1$/ }).filter({ visible: true }),
    ).toBeVisible({
      timeout: 60_000,
    })
  })
})

test.describe('search pages', () => {
  test('a page past the last one goes to the last page, keeping the query', async ({ page }) => {
    await page.goto(`${origin}/en/search/contents?q=a&page=999`)
    await expect(page).toHaveURL(/\/en\/search\/contents\?q=a(&page=(?!999$)\d+)?$/, {
      timeout: 60_000,
    })
    expect(page.url()).not.toContain('page=999')
  })

  test('a fractional page is read as a whole page', async ({ page }) => {
    await page.goto(`${origin}/en/search/contents?page=1.5`)
    await expect(page.getByRole('heading', { name: 'Search contents' })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByText(/\b\d+\.5\b/)).toHaveCount(0)
  })
})
