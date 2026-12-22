import { expect, it, vi } from 'vitest'
import { labelSheet } from '@/features/qr/lib/qr-sheet'

/**
 * Regression: "Print the QR codes of all objects" of a museum with nothing on
 * its map yet downloaded a blank page.
 */
vi.mock('server-only', () => ({}))

const base = { museum: 'New museum', hint: 'Scan it', empty: 'No objects available' }

it('says why a museum without objects has no labels', async () => {
  const text = JSON.stringify(await labelSheet({ ...base, codes: [] }))
  expect(text).toContain('No objects available')
})

it('prints only the labels when there are objects', async () => {
  const codes = [{ url: 'https://example.com/object/1', title: 'Vase' }]
  const text = JSON.stringify(await labelSheet({ ...base, codes }))
  expect(text).toContain('Vase')
  expect(text).not.toContain('No objects available')
})
