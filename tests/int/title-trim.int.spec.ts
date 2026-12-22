import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the editors trim a title before saving, the REST API didn't.
 * A content or tour could be titled with blanks only (an empty card in the
 * marketplace), and "Title " slipped past the one-title-per-author rule
 * beside "Title". Real MongoDB through the Local API.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: { collection: 'contents' | 'users'; id: string }[] = []
let authorId: string

const body = {
  root: {
    type: 'root',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: [
      { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'x' }] },
    ],
  },
} as never

const createTitled = async (title: string) => {
  const doc = await payload.create({
    collection: 'contents',
    locale: 'en',
    data: { title, difficulty: 'easy', body, author: authorId } as never,
    overrideAccess: true,
  })
  created.push({ collection: 'contents', id: String(doc.id) })
  return doc
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const author = await payload.create({
    collection: 'users',
    data: {
      email: `trim-${suffix}@example.com`,
      password: 'test-password',
      username: `trim${suffix}`,
      name: { firstName: 'Trim', lastName: 'Spec' },
    } as never,
    overrideAccess: true,
  })
  authorId = String(author.id)
  created.push({ collection: 'users', id: authorId })
})

afterAll(async () => {
  for (const { collection, id } of created.reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('content titles', () => {
  it('refuses a title of only spaces', async () => {
    await expect(createTitled('   ')).rejects.toThrow(/invalid: Title/)
  })

  it('stores the title trimmed, so a trailing space is no second title', async () => {
    const first = await createTitled(`  Trimmed ${suffix} `)
    expect(first.title).toBe(`Trimmed ${suffix}`)
    await expect(createTitled(`Trimmed ${suffix} `)).rejects.toThrow(/invalid: Title/)
  })
})

describe('tour titles', () => {
  it('trims the title before validating it', async () => {
    const title = payload.collections.tours.config.flattenedFields.find(
      (field) => field.name === 'title',
    )!
    const hooks = ('hooks' in title && title.hooks?.beforeValidate) || []
    let value: unknown = '  A tour  '
    for (const hook of hooks) value = await hook({ value } as never)
    expect(value).toBe('A tour')
  })
})

/**
 * Regression: titles and museum names had no length cap (forms or server):
 * a REST call could store a megabyte title, shown on every card, and a
 * paid one over 500 characters couldn't even be checked out.
 */
describe('title lengths', () => {
  const maxLength = (collection: 'contents' | 'tours' | 'museums' | 'objects', name: string) => {
    const field = payload.collections[collection].config.flattenedFields.find(
      (candidate) => candidate.name === name,
    )
    return field && 'maxLength' in field ? field.maxLength : undefined
  }

  it('caps titles at 120 characters, museum names at 100, work names at 200', () => {
    expect(maxLength('contents', 'title')).toBe(120)
    expect(maxLength('tours', 'title')).toBe(120)
    expect(maxLength('museums', 'name')).toBe(100)
    expect(maxLength('objects', 'name')).toBe(200)
  })

  it('refuses a longer content title', async () => {
    await expect(createTitled('T'.repeat(121))).rejects.toThrow(/invalid: Title/)
  })
})
