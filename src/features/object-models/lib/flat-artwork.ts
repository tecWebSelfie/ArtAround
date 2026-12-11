/**
 * Object 3D models: decides whether an object is a flat work (`flatArtworkOf`)
 * and saves its generated model (`saveFlatArtworkModel`). Used by the model
 * jobs (`src/jobs/*ObjectModelWorkflow.ts`) and `src/endpoints/objectModelGeneration.ts`;
 * the geometry itself is in `flat-artwork-model.ts`.
 */
import {
  buildFlatArtworkModel,
  TEXTURE_SIZE,
} from '@/features/object-models/lib/flat-artwork-model'
import { objectThumbnailFile } from '@/features/objects/lib/object-thumbnail'
import {
  artworkById,
  type ArtworkHints,
  type ArtworkReference,
  downloadCommonsImage,
  findArtwork,
  type FlatSurface,
} from '@/features/subjects/lib/wikidata-artwork'
import type { PayloadRequest } from 'payload'
import sharp from 'sharp'

type Fetch = typeof fetch

/**
 * What a flat work's model is built from: its surface, its real size (in
 * metres, when known) and its picture, either its Wikidata item's on
 * Commons (`wikidataId`, `image`) or the object's own thumbnail
 * (`thumbnailId`). Neither: the curator marked a painting with no photo
 * yet, and its model is a blank canvas until one arrives.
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
 * its picture (`src/features/object-models/lib/flat-artwork-model.ts`), not by Mint; null for any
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
async function flatArtworkPicture(
  req: PayloadRequest,
  work: FlatArtwork,
  thumbnailId: string | undefined,
  fetchImpl: Fetch,
) {
  if (work.image) {
    const picture = await downloadCommonsImage(work.image, fetchImpl, TEXTURE_SIZE)
    if (!picture) throw new Error(`Commons did not serve the picture of ${work.wikidataId}`)
    return picture.bytes
  }
  if (!thumbnailId) return blankCanvas(work)
  const file = await objectThumbnailFile(req, thumbnailId, fetchImpl)
  if (!file) throw new Error(`The thumbnail ${thumbnailId} could not be read`)
  return file.bytes
}

/**
 * A primed, empty canvas in the work's proportions (3:4 portrait when its
 * size is unknown): the model of a painting with no picture yet, so its
 * curator can hang it now. The real one replaces it when a photo arrives.
 */
function blankCanvas({ height, width }: FlatArtwork) {
  const aspect = height && width ? width / height : 3 / 4
  const [w, h] = aspect >= 1 ? [400, Math.round(400 / aspect)] : [Math.round(400 * aspect), 400]
  return sharp({ create: { width: w, height: h, channels: 3, background: '#ebe5d9' } })
    .png()
    .toBuffer()
}

/**
 * Builds the flat work's model and saves it as the object's model, like a
 * Mint model (`persistMintModelAssets`), with what Pascal needs to hang it
 * on a wall (`mounting`). From a Wikidata picture, its thumbnail (the
 * picture, smaller) becomes the object's too; from the object's own photo,
 * that one stays; with no picture, it is a blank canvas (`placeholder`),
 * rebuilt once a photo is added (`queueAutomaticModelGeneration`). Works
 * already hung on museum maps follow the new model (`refreshPlacedWork`).
 * Idempotent: an object already holding the same model (same picture, same
 * size) keeps it, so a retried job saves nothing twice.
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
  // A model's thumbnail that the object took over is that model's render
  // (Mint's, a Wikidata picture's, a blank canvas'): no photo of the work.
  const photoId =
    work.thumbnailId && work.thumbnailId === currentThumbnail && !isOwnPhotoModel(current)
      ? undefined
      : work.thumbnailId
  let source: 'wikidata' | 'photo' | 'blank' = 'blank'
  if (work.image) source = 'wikidata'
  else if (photoId) source = 'photo'
  const model = await buildFlatArtworkModel(
    await flatArtworkPicture(req, work, photoId, fetchImpl),
    work,
  )
  const [width, height, depth] = model.dimensions
  const sameSource = {
    wikidata: current?.wikidataId === work.wikidataId,
    photo: isOwnPhotoModel(current) && currentThumbnail === photoId,
    blank: Boolean(current?.placeholder),
  }[source]
  if (
    current?.mounting?.attachTo &&
    current.mounting.width === width &&
    current.mounting.height === height &&
    sameSource
  ) {
    return { objectsModelId: String(current.id) }
  }
  const name = `object-${objectId}-${work.wikidataId ?? (photoId ? 'photo' : 'blank-canvas')}`
  const thumbnailId =
    photoId ??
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
      placeholder: source === 'blank',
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
    // A blank canvas' picture is no picture of the work: the object keeps none.
    data: { model: objectsModel.id, ...(source === 'wikidata' && { thumbnail: thumbnailId }) },
    // Its own save must not queue the automatic generation again.
    context: { skipMintModelGeneration: true },
    req,
  })
  req.payload.logger.info({
    msg: 'Built the model of a flat work',
    objectId,
    source,
    wikidataId: work.wikidataId,
    surface: work.surface,
    dimensions: model.dimensions,
    glbSizeBytes: model.glb.length,
  })
  if (current?.mounting?.attachTo) await refreshPlacedWork(req, objectId)
  return { objectsModelId: String(objectsModel.id) }
}

/** A flat work's model built from the object's own photo. */
function isOwnPhotoModel(
  model: {
    mounting?: { attachTo?: unknown } | null
    wikidataId?: unknown
    placeholder?: unknown
  } | null,
) {
  return Boolean(model?.mounting?.attachTo && !model.wikidataId && !model.placeholder)
}

/**
 * Re-saves the maps of the museums exhibiting the object, so a work hung
 * there follows its new model: their own save re-points it
 * (`upgradeDefaultModelNode`, `syncMuseumObjects` in `Museums.ts`).
 */
async function refreshPlacedWork(req: PayloadRequest, objectId: string) {
  const { docs } = await req.payload.find({
    collection: 'museums',
    where: { objects: { equals: objectId } },
    select: { map: true },
    depth: 0,
    pagination: false,
    req,
  })
  for (const museum of docs) {
    if (museum.map) {
      await req.payload.update({
        collection: 'museums',
        id: museum.id,
        data: { map: museum.map },
        req,
      })
    }
  }
}
