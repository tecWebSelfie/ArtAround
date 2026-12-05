import { buildFlatArtworkModel, TEXTURE_SIZE } from '@/lib/flat-artwork-model'
import { FLAT_WORK_WITHOUT_PICTURE } from '@/lib/model-generation'
import { objectThumbnailFile } from '@/lib/object-thumbnail'
import {
  artworkById,
  type ArtworkHints,
  type ArtworkReference,
  downloadCommonsImage,
  findArtwork,
  type FlatSurface,
} from '@/lib/wikidata-artwork'
import type { PayloadRequest } from 'payload'

type Fetch = typeof fetch

/**
 * What a flat work's model is built from: its surface, its real size (in
 * metres, when known) and its picture, either its Wikidata item's on
 * Commons (`wikidataId`, `image`) or the object's own thumbnail
 * (`thumbnailId`). Neither: the curator marked a painting with no photo,
 * and its job fails with `FLAT_WORK_WITHOUT_PICTURE`.
 */
export type FlatArtwork = {
  surface: FlatSurface
  height?: number
  width?: number
  label: string
  wikidataId?: string
  image?: string
  thumbnailId?: string
}

/** The object fields a flat work is told by. */
export type FlatObject = {
  name: string
  wikidataId?: string | null
  thumbnail?: string | { id: string } | null
  flatWork?: {
    surface?: FlatSurface | null
    height?: number | null
    width?: number | null
  } | null
} & ArtworkHints

const metres = (centimetres?: number | null) => (centimetres ? centimetres / 100 : undefined)

/**
 * The object's flat work (a painting, a fresco…), whose model is built from
 * its picture (`src/lib/flat-artwork-model.ts`), not by Mint; null for any
 * other object. Flat when its Wikidata work is (the object's own
 * `wikidataId`, or with `search`, the automatic flow, the one work named
 * like it: its artist and museums tell same-named works apart), or when
 * its curator marked it (`flatWork.surface`). The picture is the Wikidata
 * work's, else the thumbnail; the size is the curator's, else Wikidata's.
 * Wikidata errors are thrown: a painting must not fall through to Mint (and
 * spend credits on a scene) because Wikidata hiccuped.
 */
export async function flatArtworkOf(
  object: FlatObject,
  { search = false, fetchImpl = fetch }: { search?: boolean; fetchImpl?: Fetch } = {},
): Promise<FlatArtwork | null> {
  let work: ArtworkReference | null = null
  if (object.wikidataId) work = await artworkById(object.wikidataId, fetchImpl)
  else if (search) work = await findArtwork(object.name, fetchImpl, object)
  const marked = object.flatWork?.surface ?? undefined
  const surface = marked ?? work?.surface
  if (!surface) return null
  const own = { height: metres(object.flatWork?.height), width: metres(object.flatWork?.width) }
  const size = own.height || own.width ? own : { height: work?.height, width: work?.width }
  if (work?.image) {
    return { surface, ...size, label: work.label, wikidataId: work.id, image: work.image }
  }
  // Only a work the curator marked gets this far without a Wikidata picture.
  const thumbnail = typeof object.thumbnail === 'object' ? object.thumbnail?.id : object.thumbnail
  return { surface, ...size, label: object.name, thumbnailId: thumbnail ?? undefined }
}

/** The work's picture: its Commons file, or the object's thumbnail. */
async function flatArtworkPicture(req: PayloadRequest, work: FlatArtwork, fetchImpl: Fetch) {
  if (work.image) {
    const picture = await downloadCommonsImage(work.image, fetchImpl, TEXTURE_SIZE)
    if (!picture) throw new Error(`Commons did not serve the picture of ${work.wikidataId}`)
    return picture.bytes
  }
  if (!work.thumbnailId) throw new Error(FLAT_WORK_WITHOUT_PICTURE)
  const file = await objectThumbnailFile(req, work.thumbnailId, fetchImpl)
  if (!file) throw new Error(`The thumbnail ${work.thumbnailId} could not be read`)
  return file.bytes
}

/**
 * Builds the flat work's model and saves it as the object's model, like a
 * Mint model (`persistMintModelAssets`), with what Pascal needs to hang it
 * on a wall (`mounting`). Built from a Wikidata picture, its thumbnail
 * (the picture, smaller) becomes the object's too; built from the object's
 * own thumbnail, that one stays. Idempotent: an object already holding the
 * same model (same picture, same size) keeps it, so a retried job saves
 * nothing twice.
 */
export async function saveFlatArtworkModel(
  req: PayloadRequest,
  objectId: string,
  work: FlatArtwork,
  fetchImpl: Fetch = fetch,
): Promise<{ objectsModelId: string }> {
  const object = await req.payload.findByID({
    collection: 'objects',
    id: objectId,
    depth: 1,
    select: { model: true },
    req,
  })
  const current = typeof object.model === 'object' ? object.model : null
  const currentThumbnail =
    typeof current?.thumbnail === 'object' ? current.thumbnail?.id : current?.thumbnail
  // A generated model (Mint's, or from a Wikidata picture) replaced the
  // object's thumbnail with its own render: that is no photo of the work.
  if (work.thumbnailId === currentThumbnail && (current?.mintModelId || current?.wikidataId)) {
    throw new Error(FLAT_WORK_WITHOUT_PICTURE)
  }
  const model = await buildFlatArtworkModel(await flatArtworkPicture(req, work, fetchImpl), work)
  const [width, height, depth] = model.dimensions
  if (
    current?.mounting?.attachTo &&
    current.mounting.width === width &&
    current.mounting.height === height &&
    (work.wikidataId
      ? current.wikidataId === work.wikidataId
      : !current.wikidataId && currentThumbnail === work.thumbnailId)
  ) {
    return { objectsModelId: String(current.id) }
  }
  const name = `object-${objectId}-${work.wikidataId ?? 'photo'}`
  const thumbnailId =
    work.thumbnailId ??
    (
      await req.payload.create({
        collection: 'objectsThumbnails',
        data: { alt: work.label.slice(0, 300) },
        file: {
          data: model.thumbnail,
          mimetype: 'image/jpeg',
          name: `${name}.jpg`,
          size: model.thumbnail.length,
        },
        req,
      })
    ).id
  const objectsModel = await req.payload.create({
    collection: 'objectsModels',
    data: {
      userGenerated: false,
      wikidataId: work.wikidataId,
      thumbnail: thumbnailId,
      mounting: { attachTo: 'wall-side', width, height, depth },
    },
    file: {
      data: model.glb,
      mimetype: 'model/gltf-binary',
      name: `${name}.glb`,
      size: model.glb.length,
    },
    req,
  })
  await req.payload.update({
    collection: 'objects',
    id: objectId,
    data: { model: objectsModel.id, thumbnail: thumbnailId },
    // Its own save must not queue the automatic generation again.
    context: { skipMintModelGeneration: true },
    req,
  })
  req.payload.logger.info({
    msg: 'Built the model of a flat work from its picture',
    objectId,
    wikidataId: work.wikidataId,
    fromThumbnail: Boolean(work.thumbnailId),
    surface: work.surface,
    dimensions: model.dimensions,
    glbSizeBytes: model.glb.length,
  })
  return { objectsModelId: String(objectsModel.id) }
}
