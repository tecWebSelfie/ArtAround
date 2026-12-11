import { commonsFileUrl, commonsThumbUrl } from '@/lib/commons'
import { WIKIMEDIA_USER_AGENT } from '@/features/subjects/lib/wikidata'

/**
 * A subject's Commons picture (`commonsPictureSrc`, src/lib/commons.ts),
 * fetched by our server so visitors' browsers never contact Wikimedia:
 *
 *   GET /api/commons/<file name> → the image bytes
 *
 * It asks for the file's standard thumbnail (cached on Wikimedia's edge),
 * then the original when there is no thumbnail (a picture narrower than the
 * thumbnail width), always with the project's User-Agent: Wikimedia answers
 * 429 to the "node" one `next/image` fetches remote pictures with, which
 * left subject pages without their picture on the deployed site. One retry
 * on a 429, after the second its `retry-after` asks for. `next/image` resizes
 * and caches the answer as a local image (`localPatterns` in next.config.ts).
 */
export const runtime = 'nodejs'

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)$/
/** A month: a Commons file name names one picture; a re-upload is rare. */
const CACHE_OK = 'public, max-age=2592000, stale-while-revalidate=86400'

async function fetchImage(url: string, fetchImpl: typeof fetch) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    })
    if (response.status !== 429 || attempt > 0) return response
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error('unreachable')
}

/** The route's work, with `fetch` injectable for the tests. */
export async function commonsPicture(file: string, fetchImpl: typeof fetch = fetch) {
  // One Commons file name: never a path or another host.
  if (!file || file.length > 240 || /[/\\]/.test(file)) {
    return new Response('Not found', { status: 404 })
  }
  try {
    let response = await fetchImage(commonsThumbUrl(file), fetchImpl)
    if (!response.ok && response.status !== 429) {
      response = await fetchImage(commonsFileUrl(file), fetchImpl)
    }
    const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
    if (!response.ok || !IMAGE_TYPES.test(type)) {
      // Not cached long: Wikimedia's limit passes, a missing file may come back.
      return new Response('Picture unavailable', {
        status: response.status === 404 ? 404 : 502,
        headers: { 'Cache-Control': 'public, max-age=300' },
      })
    }
    return new Response(await response.arrayBuffer(), {
      headers: { 'Content-Type': type, 'Cache-Control': CACHE_OK },
    })
  } catch {
    return new Response('Picture unavailable', { status: 502 })
  }
}

export async function GET(_request: Request, { params }: RouteContext<'/api/commons/[file]'>) {
  const { file } = await params
  return commonsPicture(file)
}
