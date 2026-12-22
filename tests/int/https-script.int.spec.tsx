import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { HttpsScript } from '@/features/shell/components/HttpsScript'

/**
 * Regression: the deployed site opened over http:// stayed there, without
 * microphone, camera, link copying and the works' 3D models.
 */
afterEach(() => vi.unstubAllEnvs())

/** Where the script sends a page opened at `href` (null: it stays). */
function sentTo(href: string) {
  const script = /<script>(.*)<\/script>/.exec(renderToStaticMarkup(<HttpsScript />))?.[1] ?? ''
  const { protocol, host } = new URL(href)
  const replace = vi.fn()
  // The page's own script, run on a stand-in for the browser's address.
  // oxlint-disable-next-line typescript/no-implied-eval -- it exists only as a string in the page
  new Function('location', script)({ protocol, host, href, replace })
  return replace.mock.calls[0]?.[0] ?? null
}

it('moves a page of the public site to https, address kept', () => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://museum.example.org')
  expect(sentTo('http://museum.example.org/it/search/tours?q=a#b')).toBe(
    'https://museum.example.org/it/search/tours?q=a#b',
  )
  expect(sentTo('https://museum.example.org/it')).toBeNull()
  expect(sentTo('http://192.168.1.5:3000/it')).toBeNull()
})

it('does nothing where the public address is plain http', () => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
  expect(renderToStaticMarkup(<HttpsScript />)).toBe('')
})
