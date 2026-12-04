import { buildFlatArtworkModel, TEXTURE_SIZE } from '@/lib/flat-artwork-model'
import {
  artworkById,
  type ArtworkHints,
  type ArtworkReference,
  downloadCommonsImage,
  findArtwork,
} from '@/lib/wikidata-artwork'
import type { PayloadRequest } from 'payload'

type Fetch = typeof fetch

/** A flat work with a picture: what `saveFlatArtworkModel` builds from. */
export type FlatArtwork = ArtworkReference & {
  surface: NonNullable<ArtworkReference['surface']>
  image: string
}

/**
 * The object's work, when it is a flat one (a painting, a fresco…) with a
 * picture on Commons: its model is then built from the picture
 * (`src/lib/flat-artwork-model.ts`), not by Mint. The object's own
 * `wikidataId`, or (`search`, the automatic flow) the one work named
 * exactly like it (its artist and museums tell same-named works apart). Wikidata errors are thrown: a painting must not fall
 * through to Mint (and spend credits on a scene) because Wikidata hiccuped.
 */
export async function flatArtworkOf(
  object: { name: string; wikidataId?: string | null } & ArtworkHints,
  { search = false, fetchImpl = fetch }: { search?: boolean; fetchImpl?: Fetch } = {},
): Promise<FlatArtwork | null> {
  let work: ArtworkReference | null = null
  if (object.wikidataId) work = await artworkById(object.wikidataId, fetchImpl)
  else if (search) work = await findArtwork(object.name, fetchImpl, object)
  return work?.surface && work.image ? (work as FlatArtwork) : null
}

/**
 * Builds the flat work's model and saves it as the object's model and
 * thumbnail, like a Mint model (`persistMintModelAssets`), with what Pascal
 * needs to hang it on a wall (`mounting`). Idempotent: an object already
 * holding this work's picture model keeps it.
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
  if (current?.wikidataId === work.id && current.mounting?.attachTo) {
    return { objectsModelId: String(current.id) }
  }
  const picture = await downloadCommonsImage(work.image, fetchImpl, TEXTURE_SIZE)
  if (!picture) throw new Error(`Commons did not serve the picture of ${work.id}`)
  const model = await buildFlatArtworkModel(picture.bytes, work)
  const [width, height, depth] = model.dimensions
  const name = `object-${objectId}-${work.id}`
  const thumbnail = await req.payload.create({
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
  const objectsModel = await req.payload.create({
    collection: 'objectsModels',
    data: {
      userGenerated: false,
      wikidataId: work.id,
      thumbnail: thumbnail.id,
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
    data: { model: objectsModel.id, thumbnail: thumbnail.id },
    // Its own save must not queue the automatic generation again.
    context: { skipMintModelGeneration: true },
    req,
  })
  req.payload.logger.info({
    msg: 'Built the model of a flat work from its picture',
    objectId,
    wikidataId: work.id,
    surface: work.surface,
    dimensions: model.dimensions,
    glbSizeBytes: model.glb.length,
  })
  return { objectsModelId: String(objectsModel.id) }
}
