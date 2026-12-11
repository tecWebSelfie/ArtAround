/**
 * Object 3D models (Mint): uploads a reference image to Mint and waits for its
 * URL (server only, polls the upload operation). Used by `lib/model-reference.ts`
 * and the `/api/mint/v1/reference-images` bridge in `src/endpoints/mint.ts`.
 */
import { mintServerClient } from '@/features/object-models/mint/mint-server-client'
import {
  getOperation,
  getReferenceImage,
  uploadReferenceImage,
} from '@/features/object-models/mint/client'
import type { zUploadReferenceImageBody } from '@/features/object-models/mint/client/zod.gen'
import type { z } from 'zod'

/**
 * Uploads a reference image to Mint and returns the image itself, with the
 * URL a generation takes as `imageUrl` or `sourceImages`. Used for the
 * Wikidata picture (`src/features/object-models/lib/model-reference.ts`) and the curator's own
 * images (the `/api/mint/v1/reference-images` bridge).
 *
 * Mint answers an upload (and its idempotent replay) with an operation whose
 * `resource` is the image, not with the image as the generated SDK types say
 * (a `LibraryAsset`): the URL is read from the image once the operation has
 * succeeded. An answer that already is the image is taken as it is.
 */
type UploadAnswer = {
  object?: string
  id?: string
  status?: string | null
  url?: string | null
  thumbnailUrl?: string | null
  resource?: { type?: string; id?: string } | null
}

const POLL_INTERVAL_MS = 1_000
const POLL_ATTEMPTS = 20

export async function uploadMintReferenceImage(
  body: z.infer<typeof zUploadReferenceImageBody>,
  idempotencyKey: string,
): Promise<{ id: string; url: string }> {
  const { data } = await uploadReferenceImage({
    client: mintServerClient,
    headers: { 'Idempotency-Key': idempotencyKey },
    body,
    throwOnError: true,
  })
  let answer = data as UploadAnswer
  if (answer.object !== 'operation') {
    const url = answer.url ?? answer.thumbnailUrl
    if (!url) throw new Error('Mint returned no usable reference image URL')
    return { id: answer.id ?? '', url }
  }
  for (let attempt = 0; answer.status !== 'succeeded'; attempt++) {
    if (answer.status === 'failed' || answer.status === 'canceled' || attempt >= POLL_ATTEMPTS) {
      throw new Error(`Mint reference image upload ${answer.status ?? 'did not finish'}`)
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
    const { data: next } = await getOperation({
      client: mintServerClient,
      path: { operationId: answer.id! },
      throwOnError: true,
    })
    answer = next as UploadAnswer
  }
  const imageId = answer.resource?.type === 'reference_image' ? answer.resource.id : undefined
  if (!imageId) throw new Error('Mint returned no reference image')
  const { data: image } = await getReferenceImage({
    client: mintServerClient,
    path: { referenceImageId: imageId },
    throwOnError: true,
  })
  // `url` is the full picture (live API; the generated types lack it).
  const { url: full } = image as { url?: string | null }
  const url = full ?? image.thumbnailUrl
  if (!url) throw new Error('Mint returned no usable reference image URL')
  return { id: image.id, url }
}
