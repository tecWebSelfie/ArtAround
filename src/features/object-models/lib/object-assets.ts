/**
 * Object 3D models: adapters from Payload objects to Pascal catalog assets and
 * map nodes (default standee fallback, wall-hung flat works, asset URL rebasing).
 * Shared by the map editor/viewer, `Museums.ts`/`Objects.ts` hooks and the seed;
 * `museumObjectId()` in tour-navigation reads back what is written here.
 */
import type { Object as MuseumObject, ObjectsModel } from '@/payload-types'
import type { AssetInput } from '@pascal-app/core'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'

/**
 * Adapters from Payload museum objects to Pascal catalog assets.
 *
 * Every object is placeable on the museum map: an object with a saved Mint
 * model uses it, any other one (generation failed, pending or never started)
 * uses the bundled default info standee (`public/models/default-standee.glb`,
 * built by `pnpm models:standee`). Either way the asset keeps the Payload
 * object ID and the `museum-objects` category, which `museumObjectId()`
 * (`src/features/tour-navigation/lib/tour-navigation.ts`) reads back from placed nodes. When a real
 * model arrives later, `upgradeDefaultModelNode()` swaps it into placed nodes
 * on the next museum map save (`syncMuseumObjects` in `Museums.ts`); a flat
 * work hung on a wall follows its new model the same way, and its build
 * re-saves the maps showing it (`src/features/object-models/lib/flat-artwork.ts`).
 */

/** App-relative path of the default model; matched by pathname, so any origin works. */
const DEFAULT_MODEL_PATH = '/models/default-standee.glb'
const DEFAULT_THUMBNAIL_PATH = '/models/default-standee.svg'
/**
 * Real-world bounding box of the standee (width, height, depth in metres), as
 * printed by the generator. Pascal renders GLBs at native size and uses these
 * only for footprint, snapping and selection, so they must match the file.
 */
const DEFAULT_MODEL_DIMENSIONS: [number, number, number] = [0.35, 1.094, 0.26]
/** Pascal's schema default, used for Mint models (Payload stores no physical size). */
const PASCAL_DEFAULT_DIMENSIONS: [number, number, number] = [1, 1, 1]

/** The fields the adapters read, so narrowed `select` reads (Museums hook) fit too. */
type CatalogObject = Pick<MuseumObject, 'id' | 'name' | 'model' | 'thumbnail'>

/** The origin assets get when `NEXT_PUBLIC_PAYLOAD_URL` is unset (the seed on the server). */
const FALLBACK_ORIGIN = 'http://localhost:3000'

// Pascal resolves relative URLs against its own CDN, so Payload uploads and
// public files must be absolute before entering the catalog or scene graph.
function absolute(url: string) {
  return new URL(url, process.env.NEXT_PUBLIC_PAYLOAD_URL || FALLBACK_ORIGIN).href
}

/**
 * The map with every node asset URL written with the fallback origin moved to
 * `origin` (the page's own); the same object when there is none. Maps saved
 * where `NEXT_PUBLIC_PAYLOAD_URL` was unset (the production seed runs in the
 * server container, where only the build had it) point their standees and
 * uploads at `http://localhost:3000`, which visitors can't reach. Applied by
 * the viewer and the editor on load; never mutates its input.
 */
export function rebaseAssetUrls<T extends { nodes?: Record<string, unknown> }>(
  map: T,
  origin: string,
): T {
  if (!map.nodes || origin === FALLBACK_ORIGIN) return map
  const rebase = (url: unknown) =>
    typeof url === 'string' && url.startsWith(`${FALLBACK_ORIGIN}/`)
      ? origin + url.slice(FALLBACK_ORIGIN.length)
      : url
  // Copied on the first change only: most maps have nothing to rebase.
  let nodes: Record<string, unknown> | null = null
  for (const [id, value] of Object.entries(map.nodes)) {
    const asset = (value as { asset?: { src?: unknown; thumbnail?: unknown } } | null)?.asset
    if (!asset) continue
    const src = rebase(asset.src)
    const thumbnail = rebase(asset.thumbnail)
    if (src === asset.src && thumbnail === asset.thumbnail) continue
    nodes ??= { ...map.nodes }
    nodes[id] = { ...(value as object), asset: { ...asset, src, thumbnail } }
  }
  return nodes ? { ...map, nodes } : map
}

function objectThumbnail(object: CatalogObject) {
  return object.thumbnail && typeof object.thumbnail === 'object' ? object.thumbnail.url : null
}

/**
 * The object's own Mint model as a catalog asset, or null while it has none.
 * The generation modal relies on the null to offer Generate instead of Position.
 */
export function objectAsset(object: CatalogObject): AssetInput | null {
  const model = object.model
  if (!model || typeof model !== 'object' || !model.url) return null

  const thumbnailUrl =
    model.thumbnail && typeof model.thumbnail === 'object'
      ? model.thumbnail.url
      : objectThumbnail(object)

  return {
    id: object.id,
    category: 'museum-objects',
    name: object.name,
    thumbnail: thumbnailUrl ? absolute(thumbnailUrl) : '',
    src: absolute(model.url),
    source: 'library',
    ...wallMounting(model.mounting),
  }
}

/**
 * A flat work's model (`src/features/object-models/lib/flat-artwork.ts`) hangs on a wall at its
 * real size: Pascal's own "Picture" convention (centred model, back on
 * z = 0, lifted by half its height, `wall-side`).
 */
function wallMounting(mounting: MountingFields | null | undefined): Partial<AssetInput> {
  const { attachTo, width, height, depth } = mounting ?? {}
  if (attachTo !== 'wall-side' || !width || !height || !depth) return {}
  return { attachTo, dimensions: [width, height, depth], offset: [0, height / 2, 0] }
}
type MountingFields = NonNullable<ObjectsModel['mounting']>

/** Catalog asset for any object: its Mint model, else the default standee. */
export function placeableObjectAsset(object: CatalogObject): AssetInput {
  return (
    objectAsset(object) ?? {
      id: object.id,
      category: 'museum-objects',
      name: object.name,
      // The object's own picture identifies it better than the generic icon.
      thumbnail: absolute(objectThumbnail(object) ?? DEFAULT_THUMBNAIL_PATH),
      src: absolute(DEFAULT_MODEL_PATH),
      dimensions: DEFAULT_MODEL_DIMENSIONS,
      source: 'library',
    }
  )
}

/** Whether a placed asset still shows the default standee. */
export function usesDefaultModel(asset: { src?: unknown }): boolean {
  if (typeof asset.src !== 'string') return false
  try {
    return new URL(asset.src, 'http://localhost').pathname === DEFAULT_MODEL_PATH
  } catch {
    return false
  }
}

/** A placed asset hung on a wall: a flat work's model (`wallMounting`). */
export function hangsOnWall(asset: { attachTo?: unknown }): boolean {
  return asset.attachTo === 'wall-side'
}

const pathOf = (url: unknown) => {
  try {
    return typeof url === 'string' ? new URL(url, FALLBACK_ORIGIN).pathname : null
  } catch {
    return null
  }
}

/**
 * A placed museum-object node re-pointed at the object's current model, or
 * the node unchanged. Two cases: the default standee, once the object has a
 * model that stands on the floor; a work hung on a wall (a flat work's
 * blank canvas, or its earlier picture), once the object's flat model has
 * changed. Only the model fields change, so the node's id, position,
 * rotation and object ID stay put and tours referencing it keep working.
 */
export function upgradeDefaultModelNode<T extends { asset?: Record<string, unknown> }>(
  node: T,
  object: CatalogObject,
): T {
  const real = node.asset ? objectAsset(object) : null
  if (!node.asset || !real) return node
  if (usesDefaultModel(node.asset)) {
    // A standee stands on the floor: a work that hangs on a wall can't take
    // its place where it stands, so the curator hangs it (the standee stays).
    if (real.attachTo) return node
    return {
      ...node,
      asset: {
        ...node.asset,
        src: real.src,
        thumbnail: real.thumbnail,
        dimensions: real.dimensions ?? PASCAL_DEFAULT_DIMENSIONS,
      },
    }
  }
  if (!hangsOnWall(node.asset) || !real.attachTo || pathOf(node.asset.src) === pathOf(real.src)) {
    return node
  }
  return {
    ...node,
    asset: {
      ...node.asset,
      src: real.src,
      thumbnail: real.thumbnail,
      dimensions: real.dimensions,
      offset: real.offset,
    },
  }
}

/**
 * The map without the nodes placing `objectId`: for a deleted object
 * (`Objects` afterDelete), whose node would otherwise stay on the map with
 * nothing behind it. Parents' `children` and `rootNodeIds` drop the removed
 * ids too. The same map comes back when the object isn't on it, so callers
 * can skip the save.
 */
export function withoutObjectNodes<
  T extends { nodes: Record<string, unknown>; rootNodeIds?: unknown },
>(map: T, objectId: string): T {
  const removed = new Set(
    Object.entries(map.nodes)
      .filter(([, node]) => museumObjectId(node) === objectId)
      .map(([id]) => id),
  )
  if (!removed.size) return map
  const keep = (ids: unknown) =>
    Array.isArray(ids) ? ids.filter((id) => !removed.has(String(id))) : ids
  const nodes = Object.fromEntries(
    Object.entries(map.nodes)
      .filter(([id]) => !removed.has(id))
      .map(([id, node]) => {
        const children = (node as { children?: unknown } | null)?.children
        return [
          id,
          Array.isArray(children) ? { ...(node as object), children: keep(children) } : node,
        ]
      }),
  )
  return {
    ...map,
    nodes,
    ...(map.rootNodeIds !== undefined && { rootNodeIds: keep(map.rootNodeIds) }),
  }
}
