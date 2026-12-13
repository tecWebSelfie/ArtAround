import { expect, test } from '@playwright/test'

// Regression: the deployed site sent no framing policy, so any other site
// could load a page (a purchase, an account page) in an invisible iframe
// under a decoy (clickjacking).
test('pages and the API refuse to be framed by another site', async ({ request }) => {
  test.setTimeout(300_000)
  for (const path of ['/en/navigator', '/api/users/me']) {
    const response = await request.get(`http://localhost:3000${path}`, { timeout: 240_000 })
    const headers = response.headers()
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'self'")
    expect(headers['x-frame-options'], path).toBe('SAMEORIGIN')
    expect(headers['x-content-type-options'], path).toBe('nosniff')
  }
})
