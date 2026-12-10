import { expect, test } from '@playwright/test'

/**
 * The Stripe success page on a phone (`checkout/CheckoutOutcome.tsx`). Its
 * payment reference is a ~66-character session id with no spaces: printed
 * unbroken, it widened the page past the viewport, so the phone zoomed out
 * and the footer's action fell below the screen. The signed-out branch needs
 * no fixture or Stripe: it shows the reference and a sign-in action.
 */
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

test('the checkout success page fits a phone, action included', async ({ page }) => {
  const sessionId = `cs_test_${'a1B2c3D4e5F6g7H8i9J0'.repeat(3)}`
  await page.goto(
    `http://localhost:3000/en/checkout/success?session_id=${sessionId}&collection=tours&id=x`,
    {
      timeout: 120_000,
    },
  )
  await expect(page.getByText(sessionId)).toBeVisible({ timeout: 60_000 })

  // No horizontal overflow, so the phone keeps its 375px layout viewport.
  const widths = await page.evaluate(() => ({
    inner: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }))
  expect(widths.inner).toBe(375)
  expect(widths.scroll).toBeLessThanOrEqual(widths.inner)
  // The footer's action is fully on screen.
  await expect(page.locator('.mantine-AppShell-footer').getByRole('link')).toBeInViewport({
    ratio: 1,
  })
})
