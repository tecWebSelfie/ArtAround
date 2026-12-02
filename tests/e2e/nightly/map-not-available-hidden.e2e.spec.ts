import { expect, test, type APIRequestContext } from '@playwright/test'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-11-29 (B6): a museum with no saved map answers "Map not
 * available" (docs/tour-navigation.md, TourNavigation's `NavigationStage`),
 * but the message is a bare `<Box>` laid out at the top-left corner of the
 * stage, which sits UNDER the app shell's header bar (z 100, `h=100dvh`
 * stage): in the DOM and "visible" for Playwright, yet nobody sees it. The
 * visitor of a tour in such a museum gets a blank white screen with a
 * "Where are you?" prompt and an "Open next stop" button, no explanation.
 * Expected: the message is actually readable, i.e. the topmost element at its
 * centre is the message itself, not the header, on phone and desktop.
 */
test.setTimeout(240_000)

const rt = (text: string) => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    children: [
      {
        type: 'paragraph',
        format: '',
        indent: 0,
        version: 1,
        direction: 'ltr',
        children: [
          { type: 'text', text, version: 1, format: 0, detail: 0, mode: 'normal', style: '' },
        ],
      },
    ],
  },
})

async function create(request: APIRequestContext, origin: string, headers: Record<string, string>) {
  const unique = `QA-NOMAP-${Date.now()}`
  const post = async (path: string, data: object) => {
    const res = await request.post(`${origin}/api/${path}`, { headers, data })
    expect(res.ok(), `${path}: ${res.status()}`).toBeTruthy()
    return (await res.json()).doc.id as string
  }
  // A museum without a `map`: the seed's fixture museum has one, so make our own.
  const museum = await post('museums', {
    name: unique,
    shortDescription: 'qa',
    ticketInfo: { label: 'Tickets' },
    location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
  })
  const object = await post('objects', { name: `${unique} object` })
  const contents: string[] = []
  for (let i = 0; i < 2; i++) {
    contents.push(
      await post('contents', {
        title: `${unique} stop ${i}`,
        body: rt(`body ${i}`),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
      }),
    )
  }
  const tour = await post('tours', { title: `${unique} tour`, museum, contents })
  return { museum, object, contents, tour }
}

for (const viewport of [
  { name: 'phone', width: 420, height: 900 },
  { name: 'desktop', width: 1280, height: 800 },
]) {
  test(`"Map not available" can be read on ${viewport.name}`, async ({ browser, request }) => {
    const origin = new URL(requireTourFixture().url).origin
    // The seed super admin creates the museum, its work, stops and tour.
    const login = await request.post(`${origin}/api/users/login`, {
      data: { email: 'dev@payloadcms.com', password: 'test' },
    })
    const headers = { Authorization: `JWT ${(await login.json()).token}` }
    const ids = await create(request, origin, headers)

    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    })
    const page = await context.newPage()
    try {
      await page.goto(`${origin}/en/museum/${ids.museum}/navigation/tour/${ids.tour}/0`, {
        waitUntil: 'domcontentloaded',
      })
      const message = page.getByText('Map not available', { exact: true })
      await expect(message).toBeVisible({ timeout: 60_000 })
      // Playwright's "visible" ignores overlap: ask the browser what is on top.
      const covered = await message.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return !(top && (top === element || element.contains(top)))
      })
      expect(covered, 'the message is hidden under the header bar').toBe(false)
    } finally {
      await context.close()
      await request.delete(`${origin}/api/tours/${ids.tour}`, { headers })
      for (const id of ids.contents)
        await request.delete(`${origin}/api/contents/${id}`, { headers })
      await request.delete(`${origin}/api/objects/${ids.object}`, { headers })
      await request.delete(`${origin}/api/museums/${ids.museum}`, { headers })
    }
  })
}
