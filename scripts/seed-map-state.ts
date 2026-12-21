import { createHash } from 'node:crypto'
import type { Payload } from 'payload'

/**
 * The protected seed's state (`reports/Supporto multipiano navigazione museo.md`
 * → "Le mappe nuove arrivano in produzione solo con una guardia mappa
 * intatta"): how the seed recognises a map it wrote, so a new map version
 * replaces it only while nobody has edited it. A map saved from the editor never
 * updates this state, so any staff edit protects the map.
 *
 * Two parts:
 * - `structureHash`: the scene's structure (every node but the works, whose
 *   asset URLs carry the deploy's origin), canonical JSON so a round trip
 *   through MongoDB does not change it;
 * - `placementsHash`: where each work stands (its catalog object id, its floor
 *   and its plan point), so moving a work counts as an edit even though its
 *   item id may differ.
 *
 * The state is stored per museum (`seedState` collection) when the seed writes
 * a map, with `mapVersion` = `SEED_MAP_VERSION`. A run replaces the map only if
 * the stored state's version is older and both hashes still match.
 */

/**
 * Bump when a museum map changes: older maps are then replaced if intact.
 * 3: the stairs of the 8 m deep first rooms (Ducale, Galileo, MANN, MArRC)
 * turned along the facade, as they ran into the corridor wall.
 */
export const SEED_MAP_VERSION = 3

export type SeedMapState = {
  mapVersion: number
  structureHash: string
  placementsHash: string
}

export type WorkPlacement = {
  /** The Payload object id (an item's asset id). */
  objectId: string
  /** The level the work stands on. */
  levelId: string | null
  /** Its plan point, level-local, as stored. */
  point: [number, number]
}

type MapLike = { nodes?: Record<string, unknown> | null } | null | undefined
type LegacySeed = { map: MapLike; placements: WorkPlacement[] }

/** Metres to the tenth of a millimetre: the stored map is not bit-exact forever. */
const round = (value: number) => Math.round(value * 10000) / 10000

const hash = (text: string) => createHash('sha256').update(text).digest('hex')

// Default sort: UTF-16 code-unit order, independent of the locale.
const sortedKeys = (object: Record<string, unknown>) => Object.keys(object).sort()

/** JSON with sorted keys and rounded numbers: equal scenes give equal text. */
function canonical(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'number') return Number.isFinite(value) ? String(round(value)) : 'null'
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (typeof value !== 'object') return 'null'
  const object = value as Record<string, unknown>
  return `{${sortedKeys(object)
    .filter((key) => object[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonical(object[key])}`)
    .join(',')}}`
}

const nodesOf = (map: MapLike) => map?.nodes ?? null

/**
 * Hash of the map's structure: every node but the works (`type: 'item'`, also
 * left out of their parents' `children`),
 * whose asset URLs are rewritten per deploy and whose item ids the old seed
 * generated at random. Null without a map.
 */
export function structureHash(map: MapLike): string | null {
  const nodes = nodesOf(map)
  if (!nodes) return null
  const isItem = (id: unknown) =>
    (nodes[id as string] as { type?: string } | undefined)?.type === 'item'
  // Works out, and out of their parents' `children` too: those list the item
  // ids, random in an old seed's map and absent from a layout built bare.
  const structure = Object.fromEntries(
    Object.entries(nodes)
      .filter(([id]) => !isItem(id))
      .map(([id, node]) => {
        const children = (node as { children?: unknown } | null)?.children
        return [
          id,
          Array.isArray(children)
            ? { ...(node as object), children: children.filter((child) => !isItem(child)) }
            : node,
        ]
      }),
  )
  return hash(canonical(structure))
}

/** The map's placed works, by catalog object id, floor and plan point. */
export function workPlacements(map: MapLike): WorkPlacement[] {
  const nodes = nodesOf(map)
  if (!nodes) return []
  return Object.values(nodes)
    .flatMap((node) => {
      const item = node as {
        type?: string
        parentId?: string | null
        position?: number[]
        asset?: { id?: unknown }
      } | null
      if (item?.type !== 'item' || typeof item.asset?.id !== 'string') return []
      const [x = 0, , z = 0] = item.position ?? []
      return [
        {
          objectId: item.asset.id,
          levelId: item.parentId ?? null,
          point: [round(x), round(z)] as [number, number],
        },
      ]
    })
    .sort((a, b) => (a.objectId < b.objectId ? -1 : a.objectId > b.objectId ? 1 : 0))
}

export function placementsHash(placements: WorkPlacement[]): string {
  return hash(canonical(placements))
}

/** The state a map written by this seed version records. */
export function mapState(map: MapLike): SeedMapState {
  return {
    mapVersion: SEED_MAP_VERSION,
    structureHash: structureHash(map) ?? '',
    placementsHash: placementsHash(workPlacements(map)),
  }
}

/** Whether `map` is still exactly what the seed wrote when it recorded `state`. */
export function mapIsAsSeeded(map: MapLike, state: SeedMapState): boolean {
  const current = structureHash(map)
  return (
    current !== null &&
    current === state.structureHash &&
    placementsHash(workPlacements(map)) === state.placementsHash
  )
}

/**
 * Whether a map from an older seed can be replaced: its structure is the one
 * that seed built, and its works are still the seeded ones (an old seed gave
 * items random ids, so works are matched by object id and position, not item
 * id). `legacy` is the map that seed would build today and `works` its
 * expected placements.
 */
export function mapIsLegacySeed(map: MapLike, legacy: LegacySeed): boolean {
  return (
    structureHash(map) === structureHash(legacy.map) &&
    placementsHash(workPlacements(map)) === placementsHash(legacy.placements)
  )
}

/**
 * Whether a stored map may be replaced by the current builder's: the marker
 * says it is an older version still exactly as the seed wrote it, or -- first
 * adoption, no marker yet -- it is still the previous seed's untouched
 * layout. Anything else is staff work and stays. `legacy` is called only
 * without a marker: building the old layout is wasted work on every later boot.
 */
export function mapMayBeReplaced({
  map,
  marker,
  legacy,
}: {
  map: MapLike
  marker: SeedMapState | null
  legacy: () => LegacySeed | null
}): boolean {
  if (marker) return marker.mapVersion < SEED_MAP_VERSION && mapIsAsSeeded(map, marker)
  const previous = legacy()
  return previous !== null && mapIsLegacySeed(map, previous)
}

/** A museum's `seedState` document, if the seed ever wrote one. */
async function findSeedState(payload: Payload, museumKey: string) {
  const found = await payload.find({
    collection: 'seedState',
    where: { museumKey: { equals: museumKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return found.docs[0]
}

/** The marker of a museum, if the seed ever wrote one. */
export async function readSeedMapState(
  payload: Payload,
  museumKey: string,
): Promise<SeedMapState | null> {
  const doc = await findSeedState(payload, museumKey)
  if (!doc || typeof doc.mapVersion !== 'number' || !doc.structureHash || !doc.placementsHash) {
    return null
  }
  return {
    mapVersion: doc.mapVersion,
    structureHash: doc.structureHash,
    placementsHash: doc.placementsHash,
  }
}

/** Records the map the seed just wrote: later runs replace it only while intact. */
export async function saveSeedMapState(
  payload: Payload,
  museumKey: string,
  state: SeedMapState,
): Promise<void> {
  const doc = await findSeedState(payload, museumKey)
  if (doc) {
    await payload.update({
      collection: 'seedState',
      id: doc.id,
      data: state,
      overrideAccess: true,
    })
  } else {
    await payload.create({
      collection: 'seedState',
      data: { museumKey, ...state },
      overrideAccess: true,
    })
  }
}

/**
 * What a boot writes over a stored museum: the map (`replace`d by the
 * builder's, else the stored one only `completed` with the works it lacks),
 * the map its navmeshes are generated from (none: keep the stored ones), and
 * whether the seed's marker is saved for it.
 */
export function storedMapWrite<M>({
  existing,
  replace,
  fresh,
  completed,
  navMeshesMissing,
  rewrite,
}: {
  /** The stored map, null when it does not parse. */
  existing: M | null
  replace: boolean
  fresh: () => M
  completed: () => M | undefined
  navMeshesMissing: boolean
  rewrite: boolean
}) {
  const map = replace ? fresh() : completed()
  // Only a map the seed wrote whole is its own: marked, so a later version
  // may replace it, and given the seed's navmeshes. A staff map that merely
  // got a missing work keeps the navmeshes the editor saved for it, and stays
  // unmarked (a marker would make the staff's work replaceable).
  const whole = replace || existing == null
  const navMap = whole
    ? map
    : navMeshesMissing && (map || rewrite)
      ? (map ?? existing ?? undefined)
      : undefined
  return { map, navMap, mark: whole && map !== undefined }
}
