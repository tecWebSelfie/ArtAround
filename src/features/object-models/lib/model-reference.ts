/**
 * Object 3D models: adds a work's Wikidata reference (label, Commons picture) or
 * the object's own photo to a Mint generation. Server code called by the model
 * workflows in `src/jobs/` and `src/endpoints/objectModelGeneration.ts`; best effort,
 * Wikidata failures never block a generation.
 */
import { uploadMintReferenceImage } from '@/features/object-models/mint/reference-image'
import { objectThumbnailFile } from '@/features/objects/lib/object-thumbnail'
import {
  zGenerateModelBody,
  zUploadReferenceImageBody,
} from '@/features/object-models/mint/client/zod.gen'
import {
  artworkById,
  artworkPromptLine,
  downloadCommonsImage,
  findArtwork,
  type ArtworkHints,
} from '@/features/subjects/lib/wikidata-artwork'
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
    let work = null
    if (object.wikidataId) work = await artworkById(object.wikidataId, fetchImpl)
    else if (search) work = await findArtwork(object.name, fetchImpl, object)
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

const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const PHOTO_MAX_BYTES = 5 * 1024 * 1024

/**
 * The object's own photo (its thumbnail, as its curator uploaded it),
 * uploaded to Mint as a reference image: its hosted URL, or nothing. The
 * first reference of a generation nobody steers (the automatic flow, a
 * non-owner's), before the Wikidata picture (`withWikidataReference` keeps
 * an `imageUrl` it is given): a photo of this very piece, often taken in
 * its museum. A thumbnail that is a model's render (Mint's, a Wikidata
 * picture's, which replace the object's) is no photo, and is left out.
 * Best effort: an unreadable or unsupported file, or a refused upload,
 * leaves a text-only generation.
 */
export async function objectPhotoReference(
  req: PayloadRequest,
  object: { id: string; thumbnail?: string | { id: string } | null },
  fetchImpl: Fetch = fetch,
): Promise<string | undefined> {
  const thumbnailId = typeof object.thumbnail === 'object' ? object.thumbnail?.id : object.thumbnail
  if (!thumbnailId) return undefined
  try {
    const { totalDocs: renders } = await req.payload.count({
      collection: 'objectsModels',
      where: {
        and: [
          { thumbnail: { equals: thumbnailId } },
          { or: [{ mintModelId: { exists: true } }, { wikidataId: { exists: true } }] },
        ],
      },
      req,
    })
    if (renders) return undefined
    const file = await objectThumbnailFile(req, thumbnailId, fetchImpl)
    if (!file || !PHOTO_TYPES.includes(file.thumbnail.mimeType ?? '')) return undefined
    if (file.bytes.byteLength > PHOTO_MAX_BYTES) return undefined
    const uploaded = await uploadMintReferenceImage(
      zUploadReferenceImageBody.parse({
        base64Data: file.bytes.toString('base64'),
        fileName: file.thumbnail.filename ?? `${object.id}-thumbnail`,
        contentType: file.thumbnail.mimeType ?? undefined,
      }),
      // Stable per photo: retries and later generations reuse the same asset.
      `object-thumbnail:${object.id}:${thumbnailId}`,
    )
    return uploaded.url
  } catch (error) {
    req.payload.logger.warn({
      msg: 'Object photo left out of the generation',
      objectId: object.id,
      error,
    })
    return undefined
  }
}
