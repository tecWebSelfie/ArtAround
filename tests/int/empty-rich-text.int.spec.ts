import { expect, it } from 'vitest'
import { lexicalToHTML } from '@/lib/richtext'

const doc = (children: unknown[]) => ({
  root: { type: 'root', children, direction: null, format: '', indent: 0, version: 1 },
})

/**
 * Regression: a museum saved without a description stores a document with
 * nothing in it, whose HTML was an empty wrapper. The Info tab took it for a
 * text and left a gap instead of "No description available".
 */
it('reads an empty rich text as no text', () => {
  expect(lexicalToHTML(doc([]))).toBe('')
  const text = { type: 'text', text: 'Hall', format: 0, detail: 0, mode: 'normal', style: '' }
  const paragraph = { type: 'paragraph', children: [text], format: '', indent: 0, version: 1 }
  expect(lexicalToHTML(doc([paragraph]))).toContain('Hall')
})
