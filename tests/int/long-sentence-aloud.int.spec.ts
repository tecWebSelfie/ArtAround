/**
 * Regression: "Listen" dropped the end of a sentence longer than one speech
 * request (or refused a request too long, when it wasn't the last sentence).
 */
import { expect, it } from 'vitest'
import { speechChunks } from '@/features/content-expansion/lib/read-aloud'

const long = `${Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ')}.`

it.each([
  ['last', `Short one. ${long}`],
  ['first', `${long} Short one.`],
])('reads a long sentence to its end (%s)', (_, text) => {
  const chunks = speechChunks(text)
  expect(chunks.join(' ')).toBe(text)
  for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(550)
})

it('cuts even a text without spaces', () => {
  const chunks = speechChunks('a'.repeat(1200))
  expect(chunks.join('')).toHaveLength(1200)
  for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(550)
})
