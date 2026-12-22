/**
 * Regression: a search without matches in the tour editor's stop picker
 * reloaded for ever. Payload counts 0 pages for an empty list, so page 1 was
 * "past the last one" and was sent to itself.
 */
import { expect, it, vi } from 'vitest'
import { redirectPastLastPage } from '@/lib/page-param'

const redirect = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ redirect }))

it('leaves the first page of an empty list alone', () => {
  const searchParams = { q: 'zzz' }
  redirectPastLastPage({ basePath: '/it/search', searchParams, page: 1, totalPages: 0 })
  expect(redirect).not.toHaveBeenCalled()
  redirectPastLastPage({ basePath: '/it/search', searchParams, page: 4, totalPages: 0 })
  expect(redirect).toHaveBeenCalledExactlyOnceWith('/it/search?q=zzz')
})
