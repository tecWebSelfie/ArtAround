import { expect, it, vi } from 'vitest'
import { dropVariantsOfChangedContent } from '@/features/content-expansion/lib/stale-variants'

/**
 * Regression: a rating saves the content's totals at the default depth, where
 * the pictures and works inside the text come as whole documents, while the
 * previous text has their ids. The two looked different, and every generated
 * version of the content was deleted with its audio.
 */
const body = (value: unknown, text = 'A bronze.') => ({
  root: {
    children: [
      { type: 'paragraph', children: [{ type: 'text', text }] },
      { type: 'upload', relationTo: 'media', value },
      {
        type: 'link',
        fields: { linkType: 'internal', doc: { relationTo: 'objects', value } },
      },
    ],
  },
})

async function lookups(doc: object, previousDoc: object) {
  const find = vi.fn(async () => ({ docs: [] }))
  await dropVariantsOfChangedContent({
    operation: 'update',
    doc: { id: 'c1', body: doc },
    previousDoc: { id: 'c1', body: previousDoc },
    req: { locale: 'en', payload: { find } },
  } as never)
  return find.mock.calls.length
}

it('keeps the versions of a text whose embedded documents are only populated', async () => {
  expect(await lookups(body({ id: 'm1', url: '/a.jpg' }), body('m1'))).toBe(0)
})

it('drops them when the words or an embedded document change', async () => {
  expect(await lookups(body('m1', 'Two bronzes.'), body('m1'))).toBeGreaterThan(0)
  expect(await lookups(body({ id: 'm2' }), body('m1'))).toBeGreaterThan(0)
})
