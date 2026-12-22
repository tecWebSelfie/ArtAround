import { Forbidden, NotFound, type Payload } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveLocalized } from '@/features/translation/lib/localized'

/**
 * Regression: a museum's map and every translated read took any failure for a
 * missing document, so while the database restarted an existing museum, work
 * or content answered "page not found" (404) instead of an error to retry.
 */

const findByID = vi.hoisted(() => vi.fn())
vi.mock('server-only', () => ({}))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => ({ findByID }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_404')
  },
  redirect: vi.fn(),
}))

const outage = new Error('Client must be connected before running operations')
beforeEach(() => {
  findByID.mockReset()
})

describe('a museum map', () => {
  const read = async () => {
    const { getNavigationMuseum } =
      await import('@/features/tour-navigation/lib/navigation-tour.server')
    return getNavigationMuseum('m1', 'en')
  }
  it('is a 404 only for a museum that does not exist', async () => {
    findByID.mockRejectedValue(new NotFound())
    await expect(read()).rejects.toThrow('NEXT_404')
  })
  it('is an error while the database is away', async () => {
    findByID.mockRejectedValue(outage)
    await expect(read()).rejects.toBe(outage)
  })
})

describe('a translated read', () => {
  const read = (locale: 'en' | 'it') =>
    resolveLocalized({ findByID, find: async () => ({ totalDocs: 0 }) } as unknown as Payload, {
      collection: 'objects',
      id: 'o1',
      locale,
    })
  it.each([new NotFound(), new Forbidden()])('finds nothing on %s', async (error) => {
    findByID.mockRejectedValue(error)
    await expect(read('en')).resolves.toEqual({ kind: 'not-found' })
    await expect(read('it')).resolves.toEqual({ kind: 'not-found' })
  })
  it('is an error while the database is away', async () => {
    findByID.mockRejectedValue(outage)
    await expect(read('en')).rejects.toBe(outage)
    await expect(read('it')).rejects.toBe(outage)
  })
})
