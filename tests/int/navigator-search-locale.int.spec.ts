import { expect, it, vi } from 'vitest'

const find = vi.hoisted(() => vi.fn(async () => ({ docs: [] })))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => ({ find }),
}))
vi.mock('@/features/museums/lib/museum-mode', () => ({ museumSearchMuseumId: async () => null }))
vi.mock('@/features/auth/lib/session', () => ({ asViewer: async () => ({ user: null }) }))
vi.mock('@/features/search/lib/query', () => ({
  searchItems: async () => ({
    hits: [{ collection: 'tours', sourceId: 't1', city: '', title: '' }],
  }),
}))

import { GET } from '@/app/api/navigator-search/route'

/**
 * Regression: `?locale=all` is Payload's "every language at once", which the
 * rows can't show: the search answered 500, as if Typesense were down.
 */
it.each([
  ['it', 'it'],
  ['all', 'en'],
  ['*', 'en'],
  ['xx', 'en'],
])('reads the results of ?locale=%s in %s', async (asked, read) => {
  find.mockClear()
  const response = await GET(
    new Request(`http://app.test/api/navigator-search?q=a&locale=${asked}`),
  )
  expect(response.status).toBe(200)
  expect(find).toHaveBeenCalledWith(expect.objectContaining({ locale: read }))
})
