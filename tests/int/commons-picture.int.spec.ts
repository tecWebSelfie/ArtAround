import { describe, expect, it, vi } from 'vitest'

import { commonsPicture } from '@/app/api/commons/[file]/route'
import { commonsPictureSrc, commonsThumbUrl } from '@/lib/commons'
import { WIKIMEDIA_USER_AGENT } from '@/features/subjects/lib/wikidata'

// Regression: subject pages pointed next/image at the original file on
// upload.wikimedia.org, which the optimizer fetches as "node", and Wikimedia
// answered 429: the deployed site showed no subject pictures. The picture
// now comes from our route, which asks for the standard thumbnail with the
// project's User-Agent.
const FILE = 'Gian Lorenzo Bernini, self-portrait, c1623.jpg'

const image = () =>
  new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })

/** A fetch call's first argument as text: it can be a string, a URL or a Request. */
function calledUrl(input: RequestInfo | URL | undefined) {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input?.url ?? ''
}

describe('subject pictures from Commons', () => {
  it('are a local image for next/image', () => {
    expect(commonsPictureSrc(FILE)).toBe(
      '/api/commons/Gian_Lorenzo_Bernini%2C_self-portrait%2C_c1623.jpg',
    )
  })

  it("fetch the standard thumbnail with the project's User-Agent", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => image())
    const response = await commonsPicture(FILE, fetchImpl)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(response.headers.get('cache-control')).toContain('max-age=2592000')
    const [url, init] = fetchImpl.mock.calls[0]!
    expect(url).toBe(commonsThumbUrl(FILE))
    expect(calledUrl(url)).toMatch(/\/thumb\/.+\/960px-Gian_Lorenzo_Bernini/)
    expect(new Headers(init?.headers).get('user-agent')).toBe(WIKIMEDIA_USER_AGENT)
  })

  it('fall back to the original when there is no thumbnail', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (url) =>
      calledUrl(url).includes('/thumb/') ? new Response('', { status: 400 }) : image(),
    )
    const response = await commonsPicture(FILE, fetchImpl)

    expect(response.status).toBe(200)
    expect(calledUrl(fetchImpl.mock.calls[1]![0])).not.toContain('/thumb/')
  })

  it('refuse anything but a file name', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    expect((await commonsPicture('../secret', fetchImpl)).status).toBe(404)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('render vector files as PNG thumbnails', () => {
    expect(commonsThumbUrl('Logo.svg')).toMatch(/960px-Logo\.svg\.png$/)
  })
})
