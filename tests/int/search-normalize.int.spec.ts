import { describe, expect, it } from 'vitest'
import { normalizeSearchInput } from '@/features/search/lib/query'

describe('normalizeSearchInput', () => {
  it('never cuts a surrogate pair in half', () => {
    // 511 code units then an emoji: a UTF-16 slice(0, 512) would keep a lone high surrogate.
    const { q } = normalizeSearchInput(`${'a'.repeat(511)}😀tail`, 1)
    expect(() => encodeURIComponent(q)).not.toThrow()
    expect(Array.from(q)).toHaveLength(512)
  })

  // Typesense answers 400 past 4000 encoded characters: a long CJK or emoji
  // query (9 and 12 encoded characters each) was shown as a search outage.
  it.each([
    ['CJK', '漢'],
    ['emoji', '😀'],
  ])('keeps a long %s query within the encoded request limit', (_name, character) => {
    const { q } = normalizeSearchInput(character.repeat(600), 1)
    expect(q.length).toBeGreaterThan(0)
    expect(encodeURIComponent(q).length).toBeLessThan(2500)
  })
})
