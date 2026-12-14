/**
 * Objects: fetches an object's thumbnail document and original bytes through
 * Payload's file route (server only). Used by the 3D-model code in
 * `features/object-models` (`model-reference.ts`, `flat-artwork.ts`) and
 * `src/endpoints/objectModelGeneration.ts`.
 */
import { SELF_ORIGIN } from '@/features/translation/lib/localized'
import type { PayloadRequest } from 'payload'

/**
 * An object's thumbnail document and its original file's bytes, or nothing
 * when it has no file or it can't be read. The bytes come through Payload's
 * own file route, so any storage adapter works, on the server's own origin
 * (`SELF_ORIGIN`), not a request's public one. Used for Mint reference
 * images (`src/endpoints/objectModelGeneration.ts`) and for a flat work
 * built from its photo (`src/features/object-models/lib/flat-artwork.ts`).
 */
export async function objectThumbnailFile(
  req: PayloadRequest,
  thumbnailId: string,
  fetchImpl: typeof fetch = fetch,
) {
  const thumbnail = await req.payload.findByID({
    collection: 'objectsThumbnails',
    id: thumbnailId,
    depth: 0,
    req,
  })
  if (!thumbnail.url) return undefined
  const file = await fetchImpl(new URL(thumbnail.url, SELF_ORIGIN))
  if (!file.ok) return undefined
  return { thumbnail, bytes: Buffer.from(await file.arrayBuffer()) }
}
