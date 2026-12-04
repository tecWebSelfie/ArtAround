import { uploadMintReferenceImage } from '@/lib/mint/reference-image'
import { zGenerateModelBody, zUploadReferenceImageBody } from '@/lib/pascal/mint/client/zod.gen'
import {
  artworkById,
  artworkPromptLine,
  downloadCommonsImage,
  findArtwork,
  type ArtworkHints,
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
 * conservatively (`findArtwork`, with the object's artist and museums). Best effort: Wikidata down or no match
 * leave the generation as it was; a picture Commons can't serve or Mint
 * refuses is left out, the description kept.
 */
export async function withWikidataReference(
  req: PayloadRequest,
  object: { id: string; name: string; wikidataId?: string | null } & ArtworkHints,
  generation: Generation,
  { search = false, fetchImpl = fetch }: { search?: boolean; fetchImpl?: Fetch } = {},
): Promise<{ generation: Generation; wikidataId?: string }> {
  try {
    const work = object.wikidataId
      ? await artworkById(object.wikidataId, fetchImpl)
      : search
        ? await findArtwork(object.name, fetchImpl, object)
        : null
    if (!work) return { generation }
    const prompt = `${generation.prompt}\nArtwork: ${artworkPromptLine(work)}.`.slice(0, 8000)
    const imageUrl =
      work.image && !generation.imageUrl && !generation.sourceImages?.length
        ? await referencePicture(req, object.id, work, fetchImpl)
        : undefined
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

/**
 * The work's Commons picture, uploaded to Mint, or nothing. On its own, so
 * that a picture Mint refuses (a classical nude: a 422 content-policy
 * problem) or Commons can't serve still leaves the work's description in
 * the prompt.
 */
async function referencePicture(
  req: PayloadRequest,
  objectId: string,
  work: { id: string; image?: string },
  fetchImpl: Fetch = fetch,
): Promise<string | undefined> {
  try {
    const image = await downloadCommonsImage(work.image!, fetchImpl)
    if (!image) return undefined
    const uploaded = await uploadMintReferenceImage(
      zUploadReferenceImageBody.parse({
        base64Data: image.bytes.toString('base64'),
        fileName: work.image!.slice(0, 160),
        contentType: image.contentType,
      }),
      // Stable per picture: retries and later generations reuse the asset.
      `wikidata:${work.id}:${work.image}`.slice(0, 255),
    )
    return uploaded.url
  } catch (error) {
    req.payload.logger.warn({ msg: 'Wikidata picture left out of the generation', objectId, error })
    return undefined
  }
}
