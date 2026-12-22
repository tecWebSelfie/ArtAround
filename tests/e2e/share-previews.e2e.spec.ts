import { expect, test } from '@playwright/test'

/**
 * Regression: every page carried the same site-wide description and no Open
 * Graph tags, so a tour or museum shared with the app's own Share button
 * previewed in a chat as a bare title, without its picture or what it is.
 * Uses a public catalog tour with a cover and a description.
 */
const origin = 'http://localhost:3000'

test('a shared tour previews with its description and cover', async ({ request }) => {
  test.setTimeout(300_000)
  const tours = await request.get(
    `${origin}/api/tours?limit=50&depth=0&locale=en&where[visibility][equals]=public`,
  )
  const tour = (
    (await tours.json()) as {
      docs: { id: string; title: string; description?: string; thumbnail?: string }[]
    }
  ).docs.find((doc) => doc.thumbnail && doc.description)
  expect(tour, 'a public tour with a cover and a description').toBeTruthy()

  const html = await (
    await request.get(`${origin}/en/tour/${tour!.id}`, { timeout: 240_000 })
  ).text()
  const meta = (key: string) =>
    new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1]
  expect(meta('description')).toBe(tour!.description)
  expect(meta('og:title')).toBe(tour!.title)
  expect(meta('og:description')).toBe(tour!.description)
  // Absolute, on the site's own origin: chat apps can't resolve a path.
  expect(meta('og:image')).toMatch(new RegExp(`^${origin}/api/toursThumbnails/file/`))
})

test('a shared museum previews with its summary and photo', async ({ request }) => {
  test.setTimeout(300_000)
  const museums = await request.get(`${origin}/api/museums?limit=50&depth=0&locale=en`)
  const museum = (
    (await museums.json()) as {
      docs: { id: string; name: string; shortDescription: string; thumbnails?: string[] }[]
    }
  ).docs.find((doc) => doc.thumbnails?.length)
  expect(museum, 'a museum with a photo').toBeTruthy()

  const html = await (
    await request.get(`${origin}/en/museum/${museum!.id}`, { timeout: 240_000 })
  ).text()
  const meta = (key: string) =>
    new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1]
  const decode = (value?: string) => value?.replaceAll('&#x27;', "'").replaceAll('&amp;', '&')
  expect(decode(meta('og:title'))).toBe(museum!.name)
  expect(decode(meta('og:description'))).toBe(museum!.shortDescription)
  expect(meta('og:image')).toMatch(new RegExp(`^${origin}/api/museumThumbnails/file/`))
})

test('a shared work and a content preview with a photo', async ({ request }) => {
  test.setTimeout(300_000)
  const objects = await request.get(`${origin}/api/objects?limit=50&depth=0&locale=en`)
  const object = (
    (await objects.json()) as { docs: { id: string; thumbnail?: string }[] }
  ).docs.find((doc) => doc.thumbnail)
  expect(object, 'a work with a photo').toBeTruthy()
  const contents = await request.get(
    `${origin}/api/contents?limit=50&depth=0&locale=en&where[images][exists]=true`,
  )
  // `exists` also matches an emptied list of pictures.
  const content = (
    (await contents.json()) as { docs: { id: string; images?: string[] }[] }
  ).docs.find((doc) => doc.images?.length)
  expect(content, 'a content with a picture').toBeTruthy()

  for (const path of [`/en/object/${object!.id}`, `/en/content/${content!.id}`]) {
    const html = await (await request.get(`${origin}${path}`, { timeout: 240_000 })).text()
    const image = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1]
    expect(image, path).toMatch(
      new RegExp(`^${origin}/api/(objectsThumbnails|contentImages)/file/`),
    )
  }
})
