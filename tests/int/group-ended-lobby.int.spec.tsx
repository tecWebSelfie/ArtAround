// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import GroupConnection from '@/features/group-tours/components/GroupConnection'
import type { GroupContextValue } from '@/features/group-tours/components/GroupProvider'

/**
 * Regression: when the host ended the group, a guest in the waiting room was
 * sent back to the invitation ("Join the group"), because the room page is
 * rendered on the server and nothing read it again. It must refresh, so the
 * page says the group has ended. Elsewhere (a tour already started) the
 * visitor just carries on, without a reload of the map.
 */
const refresh = vi.fn()
let pathname = ''
const router = { refresh, push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => pathname,
  useParams: () => ({ lng: 'en' }),
  useSearchParams: () => new URLSearchParams(),
}))

const server = setupServer(
  // The room is gone: no token, and its own address says so.
  http.post('*/api/rooms/token', () => new HttpResponse(null, { status: 404 })),
  http.get('*/api/rooms/AB3X9K', () => new HttpResponse(null, { status: 404 })),
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  refresh.mockClear()
  const interceptedFetch = globalThis.fetch
  // Node's fetch needs an absolute URL; browser code uses its own origin.
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    interceptedFetch(
      typeof input === 'string' ? new URL(input, window.location.href) : input,
      init,
    ),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function loseTheGroup() {
  const setMembership = vi.fn()
  const group = {
    membership: { code: 'AB3X9K', tourId: 'tour', name: 'Luca', role: 'guest' },
    host: {},
    publish: () => {},
  } as unknown as GroupContextValue
  render(
    <GroupConnection
      group={group}
      setMembership={setMembership}
      onRoom={() => {}}
      onHost={() => {}}
      onSettings={() => {}}
      onElsewhere={() => {}}
    />,
  )
  await waitFor(() => expect(setMembership).toHaveBeenCalledWith(null))
}

describe('a group that has ended', () => {
  it("reads the room's page again for a guest in the waiting room", async () => {
    pathname = '/en/room/AB3X9K'
    await loseTheGroup()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('leaves a visitor on the tour where they are', async () => {
    pathname = '/en/museum/m/navigation/tour/tour/1'
    await loseTheGroup()
    expect(refresh).not.toHaveBeenCalled()
  })
})
