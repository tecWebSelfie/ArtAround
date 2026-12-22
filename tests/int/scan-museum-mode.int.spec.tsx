// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/**
 * Regression: a printed code scanned with the app's own scanner opened its
 * page without entering the museum it hangs in, which the phone's camera does
 * (`src/proxy.ts`): the scanner dropped the code's `?museum=`.
 */
const state = vi.hoisted(() => ({
  router: { replace: vi.fn(), refresh: vi.fn() },
  from: null as string | null,
  scan: (_url: URL) => {},
}))
vi.mock('@/hooks/use-progress-router', () => ({ useProgressRouter: () => state.router }))
vi.mock('next/navigation', () => ({
  useParams: () => ({ lng: 'it' }),
  useSearchParams: () => new URLSearchParams(state.from ? { from: state.from } : {}),
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
// The camera is the boundary: the spec hands the decoded link over.
vi.mock('@/features/qr/components/Scanner', () => ({
  QrScanner: ({ onScan }: { onScan: (url: URL) => void }) => {
    state.scan = onScan
    return null
  },
}))

const { QrScanPage } = await import('@/features/qr/components/QrScanPage')
const MUSEUM = 'a1b2c3d4e5f6a1b2c3d4e5f6'
const OBJECT = '0123456789abcdef01234567'
const code = (museum = '') => new URL(`https://artaround.example/object/${OBJECT}${museum}`)
const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'))

beforeEach(() => {
  state.from = null
  vi.stubGlobal('fetch', fetched)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('enters the museum a printed code hangs in, then opens the work', async () => {
  render(<QrScanPage />)
  state.scan(code(`?museum=${MUSEUM}`))
  await waitFor(() => expect(state.router.replace).toHaveBeenCalledWith(`/it/object/${OBJECT}`))
  expect(fetched).toHaveBeenCalledOnce()
  expect(fetched.mock.calls[0]?.[0]).toBe('/api/museum-mode')
  expect(JSON.parse(fetched.mock.calls[0]?.[1]?.body as string)).toEqual({ id: MUSEUM, name: null })
  expect(state.router.refresh).toHaveBeenCalledOnce()
})

it('forces no museum on a shared link, nor on a malformed one', async () => {
  render(<QrScanPage />)
  state.scan(code())
  state.scan(code('?museum=nope'))
  expect(state.router.replace).toHaveBeenCalledTimes(2)
  expect(fetched).not.toHaveBeenCalled()
})
