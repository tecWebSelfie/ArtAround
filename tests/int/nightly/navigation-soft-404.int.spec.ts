import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, Sandbox } from './helpers'

/**
 * Nightly QA 2026-11-29, flow B2 (area B: tour navigation URLs).
 *
 * Below `museum/[id]/navigation` the map shell streams first, so a
 * `notFound()` raised by a nested segment (`tour/[tourId]/[stepId]` for a
 * cursor that is not a number, `tour/[tourId]` of another museum, `/open` past
 * the end, `content/[id]`/`object/[id]` that do not exist) arrives after the
 * 200 status line was sent: the visitor sees the 404 page but the response is
 * `200`, and the browser logs React error #419. Crawlers index these soft
 * 404s, and monitoring cannot tell them from real pages; the museum layout's
 * own 404 (`/museum/zzz/navigation`) and the canonical `/content/zzz` do answer
 * 404.
 * Expected: 404 for every one of them.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

let base = ''
let otherMuseumBase = ''

const status = async (path: string) => (await fetch(BASE + path, { redirect: 'manual' })).status

beforeAll(async () => {
  const author = await sandbox.user('qanav')
  // Stops on a placed object: a tour with nothing to visit redirects to its page.
  const { museum, object } = await sandbox.placedAnchors()
  const first = await sandbox.content(author, object)
  const second = await sandbox.content(author, object)
  const tour = await sandbox.tour(author, museum, [first.id, second.id])
  if (tour.status !== 201) throw new Error(`tour not created: ${tour.status}`)
  base = `/en/museum/${museum}/navigation/tour/${tour.json.doc.id}`
  // A museum that is not the tour's: the tour layout must 404 there.
  const museums = (await (await fetch(`${BASE}/api/museums?limit=5&depth=0`)).json()).docs as {
    id: string
  }[]
  const other = museums.find((candidate) => candidate.id !== museum)
  if (!other) throw new Error('needs a second museum: run `pnpm seed:e2e`')
  otherMuseumBase = `/en/museum/${other.id}/navigation/tour/${tour.json.doc.id}`
})

describe('navigation URLs that are not found answer 404', () => {
  it('sanity: the museum layout and a canonical content page do', async () => {
    expect(await status('/en/museum/zzz/navigation')).toBe(404)
    expect(await status('/en/content/zzz')).toBe(404)
  })

  it.each(['abc', '-1', '1e3', '1.5'])('a cursor that is not a step: /%s', async (step) => {
    expect(await status(`${base}/${step}`)).toBe(404)
  })

  it('the open modal past the end of the tour', async () => {
    expect(await status(`${base}/2/open`)).toBe(404)
  })

  it("a tour under another museum's navigation", async () => {
    expect(await status(`${otherMuseumBase}/0`)).toBe(404)
  })

  it('content and object modals that do not exist', async () => {
    expect(await status(`${base}/0/content/zzz`)).toBe(404)
    expect(await status(`${base}/0/object/zzz`)).toBe(404)
  })
})
