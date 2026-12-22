import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import type { Content } from '@/payload-types'
import { requireMongoDB } from '../helpers/mongodb'
import { must } from '@/lib/must'

/**
 * The content page's related rows ("Written by", "In these tours", "More
 * about this object") show each item's own picture: the author's profile
 * picture, the tour's thumbnail, the other content's first image. The loader
 * (`src/features/contents/lib/content-details.ts`) must hand `ContentDetails` those pictures
 * populated, with a URL, read as an anonymous visitor. A tour without its own
 * thumbnail borrows its first stop's picture, as the tour page's cover does;
 * the rows fall back to initials or an icon only when there is no picture.
 */

vi.mock('server-only', () => ({}))
// A page read outside a request: an anonymous visitor, not in museum mode.
vi.mock('@/features/auth/lib/session', async () => {
  const { getPayload: load } = await import('payload')
  const { default: payloadConfig } = await import('@/payload.config')
  return {
    getSession: async () => ({ payload: await load({ config: await payloadConfig }), user: null }),
    asViewer: async () => ({ user: null, overrideAccess: false as const }),
  }
})
vi.mock('@/features/museums/lib/museum-mode', () => ({ lockedMuseumId: async () => null }))

const { loadContentDetails } = await import('@/features/contents/lib/content-details')
const { getLocalizedPageDocument } = await import('@/features/translation/lib/localized-page')

const suffix = Math.random().toString(36).slice(2, 8)

/** A tiny PNG, as an upload's `file`. */
async function png(name: string) {
  const data = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 80, b: 40 } },
  })
    .png()
    .toBuffer()
  return { data, mimetype: 'image/png', name: `${name}-${suffix}.png`, size: data.length }
}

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
}

describe('loadContentDetails pictures', () => {
  let payload: Payload
  const created: { collection: string; id: string }[] = []
  let contentId: string
  let details: Awaited<ReturnType<typeof loadContentDetails>>

  const create = async <T extends { id: string }>(
    collection: string,
    data: Record<string, unknown>,
    file?: Awaited<ReturnType<typeof png>>,
  ): Promise<T> => {
    const doc = (await payload.create({
      collection: collection as never,
      data: data as never,
      ...(file && { file }),
      context: { skipMintModelGeneration: true },
      overrideAccess: true,
    })) as unknown as T
    created.push({ collection, id: doc.id })
    return doc
  }

  beforeAll(async () => {
    await requireMongoDB()
    payload = await getPayload({ config: await config })

    const museum = await create('museums', {
      name: `CD museum ${suffix}`,
      accessibility: { isAccessible: false },
      shortDescription: 'Content details spec',
      ticketInfo: { label: 'free' },
      location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
    })
    const propic = await create('usersPropics', { alt: 'Anna' }, await png('propic'))
    const author = await create('users', {
      email: `cd-${suffix}@example.com`,
      password: 'test-password',
      username: `cd${suffix}`,
      name: { firstName: 'Anna', lastName: 'Rossi' },
      avatar: propic.id,
    })
    const contentImage = await create('contentImages', { alt: 'Detail' }, await png('content'))
    const contents: string[] = []
    for (const [title, images] of [
      ['main', []],
      ['sibling', [contentImage.id]],
    ] as const) {
      const content = await create('contents', {
        title: `CD ${title} ${suffix}`,
        difficulty: 'easy',
        body,
        author: author.id,
        images,
      })
      contents.push(content.id)
    }
    contentId = must(contents[0])
    await create('objects', { name: `CD work ${suffix}`, contents, museums: [museum.id] })
    await create('subjects', { kind: 'person', name: `CD artist ${suffix}`, contents: [contentId] })
    const tourThumbnail = await create('toursThumbnails', { alt: 'Tour' }, await png('tour'))
    const tour = await create('tours', {
      title: `CD tour ${suffix}`,
      museum: museum.id,
      contents,
      thumbnail: tourThumbnail.id,
    })
    // A tour without its own picture: its first stop has none either, the
    // second has the sibling's image.
    const bare = await create('tours', {
      title: `CD bare tour ${suffix}`,
      museum: museum.id,
      contents,
    })
    // The works aren't placed on a map, so the tours would count no
    // visitable stop and stay out of lists: without the stored counts they
    // are listed with every stop (`LISTED_TOURS`, `withVisitableStops`).
    await must(payload.db.collections.tours).updateMany(
      { _id: { $in: [tour.id, bare.id] } },
      { $unset: { visitableStops: 1, visitableContents: 1 } },
    )

    // A tour whose stop at this content can't be visited: only the sibling is.
    const elsewhere = await create('tours', {
      title: `CD elsewhere ${suffix}`,
      museum: museum.id,
      contents,
    })
    await must(payload.db.collections.tours).updateMany(
      { _id: elsewhere.id },
      { $set: { visitableStops: 1, visitableContents: [must(contents[1])] } },
    )

    const content = (await getLocalizedPageDocument('contents', contentId, 'en')) as Content
    details = await loadContentDetails(content, contentId, 'en')
  })

  afterAll(async () => {
    for (const { collection, id } of created.reverse()) {
      await payload
        .delete({ collection: collection as never, id, overrideAccess: true })
        .catch(() => {})
    }
  })

  it("gives the author's profile picture", () => {
    expect(details.author?.avatar).toMatchObject({ url: expect.stringContaining('propic') })
  })

  // Regression: a content about an artist never said which one.
  it('names the artist, style or event it was written about', () => {
    expect(details.subjects?.map(({ name }) => name)).toEqual([`CD artist ${suffix}`])
  })

  it("gives each tour's thumbnail", () => {
    const tour = details.tours?.find((t) => t.title === `CD tour ${suffix}`)
    expect(tour?.thumbnail).toMatchObject({ url: expect.stringContaining('tour') })
  })

  it("gives a tour without a thumbnail its first stop's picture, as its page does", () => {
    const bare = details.tours?.find((t) => t.title === `CD bare tour ${suffix}`)
    expect(bare).toBeDefined()
    expect(bare?.stopPicture).toMatchObject({ url: expect.stringContaining('content') })
  })

  // Regression: a tour was offered under "In these tours" even when its stop
  // at this content is one visitors never see (the work left the map).
  it("leaves out a tour that doesn't take visitors to it", () => {
    expect(details.tours?.map((t) => t.title)).not.toContain(`CD elsewhere ${suffix}`)
    expect(details.tours).toHaveLength(2)
  })

  it("gives the other contents' images", () => {
    expect(details.related).toHaveLength(1)
    expect(details.related?.[0]?.images?.[0]).toMatchObject({
      url: expect.stringContaining('content'),
    })
  })
})
