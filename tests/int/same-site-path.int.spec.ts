import { describe, expect, it } from 'vitest'

import { sameSitePath } from '@/lib/same-site-path'

// Regression: the sign-in forms' `?next=` only checked the raw string's
// prefix, so `?next=/%09/evil.example` (a tab browsers drop) sent a visitor
// to another site right after signing in.
describe('sameSitePath', () => {
  it('keeps paths on this site', () => {
    expect(sameSitePath('/en/content/abc?x=1#top')).toBe('/en/content/abc?x=1#top')
  })

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r/evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '',
    null,
  ])('refuses %j', (value) => {
    expect(sameSitePath(value)).toBeNull()
  })
})
