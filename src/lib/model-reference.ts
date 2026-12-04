import { mintServerClient } from '@/lib/mint/mint-server-client'
import { uploadReferenceImage } from '@/lib/pascal/mint/client'
import { zGenerateModelBody, zUploadReferenceImageBody } from '@/lib/pascal/mint/client/zod.gen'
import {
  artworkById,
  artworkPromptLine,
  downloadCommonsImage,
  findArtwork,
} from '@/lib/wikidata-artwork'
import type { PayloadRequest } from 'payload'
import type { z } from 'zod'

export type Generation = z.input<typeof zGenerateModelBody>
type Fetch = typeof fetch

/**
 * Adds a work's Wikidata reference to a Mint generation (both workflows,
 * `src/jobs/`): the item's label and description are appended to the prompt
 * and, unless the generation already has reference images, its Commons
 * picture becomes `imageUrl` (uploaded to Mint, which hosts it: Mint can't
 * be relied on to fetch Wikimedia, which asks clients to identify themselves).
 *
 * The item is the object's own `wikidataId`; only with `search` (the
 * automatic flow, where nobody is asked) is the name looked up
 * conservatively (`findArtwork`). Best effort: Wikidata or Commons down, no
 * match, or a failed upload all leave the generation as it was.
 */
export async function withWikidataReference(
  req: PayloadRequest,
  object: { id: string; name: string; wikidataId?: string | null },
  generation: Generation,
  { search = false, fetchImpl = fetch }: { search?: boolean; fetchImpl?: Fetch } = {},
): Promise<{ generation: Generation; wikidataId?: string }> {
  try {
    const work = object.wikidataId
      ? await artworkById(object.wikidataId, fetchImpl)
      : search
        ? await findArtwork(object.name, fetchImpl)
        : null
    if (!work) return { generation }
    const prompt = `${generation.prompt}\nArtwork: ${artworkPromptLine(work)}.`.slice(0, 8000)
    let imageUrl: string | undefined
    if (work.image && !generation.imageUrl && !generation.sourceImages?.length) {
      const image = await downloadCommonsImage(work.image, fetchImpl)
      if (image) {
        const { data } = await uploadReferenceImage({
          client: mintServerClient,
          // Stable per picture: retries and later generations reuse the asset.
          headers: { 'Idempotency-Key': `wikidata:${work.id}:${work.image}`.slice(0, 255) },
          body: zUploadReferenceImageBody.parse({
            base64Data: image.bytes.toString('base64'),
            fileName: work.image.slice(0, 160),
            contentType: image.contentType,
          }),
          throwOnError: true,
        })
        imageUrl = data.thumbnailUrl ?? undefined
      }
    }
    req.payload.logger.info({
      msg: 'Wikidata reference added to model generation',
      objectId: object.id,
      wikidataId: work.id,
      withImage: Boolean(imageUrl),
    })
    return {
      generation: zGenerateModelBody.parse({
        ...generation,
        prompt,
        ...(imageUrl && { imageUrl }),
      }),
      wikidataId: work.id,
    }
  } catch (error) {
    req.payload.logger.warn({ msg: 'Wikidata reference skipped', objectId: object.id, error })
    return { generation }
  }
}
