import { expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import { buildSearchDocument } from '@/features/search/lib/documents'

vi.mock('server-only', () => ({}))

/**
 * Regression: museums keep their city as it is written there ("Roma"), so the
 * English home, which suggests "Try a city", found nothing for "Rome".
 */
const museum = {
  id: 'm1',
  name: 'Galleria Borghese',
  createdAt: '2026-01-01T00:00:00.000Z',
  location: { city: 'Roma', region: 'Lazio' },
}
const payload = {
  findByID: async () => museum,
  find: async () => ({ docs: [museum] }),
} as unknown as Payload

it("lets a museum be found by its city's name in the visitor's language", async () => {
  const row = await buildSearchDocument({ payload, collection: 'museums', id: 'm1' } as never)
  expect(row?.excerpt).toContain('Rome')
  expect(row?.excerpt).toContain('Rom ')
  // Shown on the cards: stays as the museum wrote it.
  expect(row?.city).toBe('Roma')
})
