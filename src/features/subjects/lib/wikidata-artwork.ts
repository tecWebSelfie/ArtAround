/**
 * Fetches a work's Wikidata item (label, description, P18 picture) as a
 * reference for 3D model generation (feature: Interactive object models, see
 * docs/interactive-object-models.md). Used by `object-models/actions.ts`,
 * `model-reference.ts` and `flat-artwork.ts`; Node-only (uses `node:crypto`).
 */
import { createHash } from 'node:crypto'
import {
  claimIds,
  getWikidataEntities,
  searchWikidata,
  WIKIDATA_ID,
  WIKIMEDIA_USER_AGENT,
  type WikidataEntity,
} from '@/features/subjects/lib/wikidata'

/**
 * A work's Wikidata item as a reference for its 3D model: its English label
 * and description sharpen Mint's prompt, and its picture (P18, on Wikimedia
 * Commons) becomes the reference image. Used by both generation flows
 * (`src/features/object-models/lib/model-reference.ts`):
 *
 * - an object whose `wikidataId` someone chose (the object form, or the
 *   creation modal's Wikidata field) uses that item;
 * - the automatic flow, for an object without one, searches the object's
 *   name, conservatively (`findArtwork`): only a work of art whose label or
 *   alias is exactly the name, and only if it is the only such work, or the
 *   only one by the object's artist (or, still tied, in a museum exhibiting
 *   it): "The Kiss" by Klimt, not Hayez's. A generic title ("Vase",
 *   "Portrait of a woman") still matches many works or none, and then
 *   nothing is used: the model comes from the text alone.
 *   A found item is never saved on the object (that would import its author
 *   and movement): it only steers the model.
 */

/** `instance of` (P31) classes that make an item a physical work of art. */
const ARTWORK_CLASSES = new Set([
  'Q838948', // work of art
  'Q3305213', // painting
  'Q18573970', // panel painting
  'Q860861', // sculpture
  'Q179700', // statue
  'Q241045', // bust
  'Q245117', // relief
  'Q134194', // fresco
  'Q144960', // altarpiece
  'Q1278452', // polyptych
  'Q79218', // triptych
  'Q133067', // mosaic
  'Q93184', // drawing
  'Q184296', // tapestry
  'Q191851', // vase
  'Q11060274', // print
  'Q4502142', // visual artwork
])

/**
 * Flat works (`instance of`): their 3D model is built from their own picture
 * (`src/features/object-models/lib/flat-artwork-model.ts`), not by Mint, which reads a painting's
 * picture as a scene and models the figures in it. `framed`: a canvas in a
 * frame; `bare`: the surface alone (a fresco is part of a wall, a tapestry
 * or a mosaic has no frame).
 */
const FLAT_CLASSES = new Map<string, FlatSurface>([
  ['Q3305213', 'framed'], // painting
  ['Q18573970', 'framed'], // panel painting
  ['Q93184', 'framed'], // drawing
  ['Q11060274', 'framed'], // print
  ['Q144960', 'framed'], // altarpiece
  ['Q1278452', 'framed'], // polyptych
  ['Q79218', 'framed'], // triptych
  ['Q134194', 'bare'], // fresco
  ['Q184296', 'bare'], // tapestry
  ['Q133067', 'bare'], // mosaic
])
/** Solid classes: an item that is also one of these is modelled by Mint. */
const SOLID_CLASSES = new Set(['Q860861', 'Q179700', 'Q241045', 'Q245117', 'Q191851'])

export type FlatSurface = 'framed' | 'bare'

/** How a flat work is modelled, or nothing for any other item. */
function flatSurface(entity: WikidataEntity): FlatSurface | undefined {
  const classes = claimIds(entity, 'P31')
  if (classes.some((id) => SOLID_CLASSES.has(id))) return undefined
  return classes.map((id) => FLAT_CLASSES.get(id)).find(Boolean)
}

/** Wikidata's length units (P2048 height, P2049 width), in metres. */
const LENGTH_UNITS: Record<string, number> = {
  Q174728: 0.01, // centimetre
  Q174789: 0.001, // millimetre
  Q11573: 1, // metre
  Q218593: 0.0254, // inch
  Q3710: 0.3048, // foot
}

/** The first usable length of a property, in metres (preferred rank first). */
function length(entity: WikidataEntity, property: string): number | undefined {
  const claims = [...(entity.claims?.[property] ?? [])]
    .filter((claim) => claim.rank !== 'deprecated')
    .sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
  for (const claim of claims) {
    const value = claim.mainsnak?.datavalue?.value as { amount?: string; unit?: string } | undefined
    const factor = LENGTH_UNITS[value?.unit?.split('/').pop() ?? '']
    const amount = Number(value?.amount)
    if (factor && Number.isFinite(amount) && amount > 0) return amount * factor
  }
  return undefined
}

/** Languages the name is searched in: the source text, and the maintainers' own. */
const SEARCH_LANGUAGES = ['en', 'it']

export type ArtworkReference = {
  id: string
  label: string
  description?: string
  /** Commons file name of the item's picture (P18), if it has one. */
  image?: string
  /** Set for a flat work (a painting, a fresco…): see `FLAT_CLASSES`. */
  surface?: FlatSurface
  /** Its real height and width in metres (P2048, P2049), when Wikidata has them. */
  height?: number
  width?: number
}

const normalize = (text: string) => text.normalize('NFKC').trim().toLocaleLowerCase()

type Fetch = typeof fetch

/** The item's English texts and picture, if it is a work of art at all. */
function asArtwork(entity: WikidataEntity): ArtworkReference | null {
  if (!claimIds(entity, 'P31').some((id) => ARTWORK_CLASSES.has(id))) return null
  const surface = flatSurface(entity)
  const image = entity.claims?.P18?.find((claim) => claim.rank !== 'deprecated')?.mainsnak
    ?.datavalue?.value as unknown
  return {
    id: entity.id,
    label: entity.labels?.en?.value ?? entity.id,
    description: entity.descriptions?.en?.value,
    image: typeof image === 'string' ? image : undefined,
    ...(surface && { surface, height: length(entity, 'P2048'), width: length(entity, 'P2049') }),
  }
}

/** A chosen item (`objects.wikidataId`), when it is a work of art. */
export async function artworkById(
  id: string,
  fetchImpl: Fetch = fetch,
): Promise<ArtworkReference | null> {
  if (!WIKIDATA_ID.test(id)) return null
  const entity = (await getWikidataEntities([id], ['en'], fetchImpl)).get(id)
  return entity ? asArtwork(entity) : null
}

/** What the object says about its work, to tell same-named works apart. */
export type ArtworkHints = {
  /** The object's `artist`, matched against the work's creator (P170). */
  artist?: string | null
  /** Museums exhibiting the object, matched against its collection or location (P195, P276). */
  museumNames?: readonly string[]
}

/** Languages a creator's or museum's name is compared in (`mul`: names written the same everywhere). */
const HINT_LANGUAGES = ['mul', 'en', 'it', 'es', 'fr', 'de', 'nl']

/** A name's words, without case or accents ("Velázquez" is "velazquez"). */
const words = (text: string) =>
  normalize(text)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/**
 * Whether one of an item's labels names the same thing as `hint`: all the
 * words of one are in the other ("Van Gogh" and "Vincent van Gogh", "Prado"
 * and "Museo del Prado").
 */
function names(entity: WikidataEntity | undefined, hint: string) {
  const wanted = words(hint)
  if (!entity || !wanted.length) return false
  return Object.values(entity.labels ?? {}).some(({ value }) => {
    const label = words(value)
    if (!label.length) return false
    const contains = (outer: string[], inner: string[]) =>
      inner.every((word) => outer.includes(word))
    return contains(label, wanted) || contains(wanted, label)
  })
}

/**
 * The works among same-named ones that match the object's hints: its
 * artist first, then (still more than one) a museum exhibiting it. A hint
 * that matches none leaves none: the object is then about another work.
 */
async function narrowByHints(
  works: { work: ArtworkReference; entity: WikidataEntity }[],
  { artist, museumNames = [] }: ArtworkHints,
  fetchImpl: Fetch,
) {
  const linked = (entity: WikidataEntity, properties: string[]) =>
    properties.flatMap((property) => claimIds(entity, property))
  const related = await getWikidataEntities(
    works.flatMap(({ entity }) => linked(entity, ['P170', 'P195', 'P276'])),
    HINT_LANGUAGES,
    fetchImpl,
  )
  const matching = (pool: typeof works, properties: string[], hint: string) =>
    pool.filter(({ entity }) =>
      linked(entity, properties).some((id) => names(related.get(id), hint)),
    )
  let pool = works
  if (artist?.trim()) pool = matching(pool, ['P170'], artist)
  if (pool.length > 1 && museumNames.length) {
    pool = museumNames.flatMap((museum) => matching(pool, ['P195', 'P276'], museum))
    pool = [...new Map(pool.map((item) => [item.work.id, item])).values()]
  }
  return pool.map(({ work }) => work)
}

/**
 * The one work of art named exactly `name` (label or alias, in a search
 * language), or null when there is none or more than one, after `hints`
 * have told same-named works apart.
 */
export async function findArtwork(
  name: string,
  fetchImpl: Fetch = fetch,
  hints: ArtworkHints = {},
): Promise<ArtworkReference | null> {
  const wanted = normalize(name)
  if (wanted.length < 3) return null
  const exact = new Set<string>()
  for (const language of SEARCH_LANGUAGES) {
    for (const result of await searchWikidata(name, language, fetchImpl)) {
      const matched = [result.label, result.match].filter(Boolean) as string[]
      if (matched.some((text) => normalize(text) === wanted)) exact.add(result.id)
    }
  }
  if (exact.size === 0) return null
  const entities = await getWikidataEntities([...exact], ['en'], fetchImpl)
  const works = [...entities.values()].flatMap((entity) => {
    const work = asArtwork(entity)
    return work ? [{ work, entity }] : []
  })
  // Merged items come back once under their current id.
  const unique = [...new Map(works.map((item) => [item.work.id, item])).values()]
  if (unique.length === 1) return unique[0]!.work
  if (unique.length === 0 || (!hints.artist?.trim() && !hints.museumNames?.length)) return null
  const narrowed = await narrowByHints(unique, hints, fetchImpl)
  return narrowed.length === 1 ? narrowed[0]! : null
}

/** The picture's address, scaled by Commons to a reference-friendly width. */
export const commonsImageUrl = (file: string, width = 1024) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
    file.replaceAll(' ', '_'),
  )}?width=${width}`

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
/** The reference's width, and the heaviest one sent to Mint. */
const REFERENCE_WIDTH = 1024
const REFERENCE_MAX_BYTES = 5 * 1024 * 1024
/**
 * A texture is re-encoded here, so it may weigh more: Commons answers with
 * the original itself, uncompressed further, when it is no wider than asked.
 */
const TEXTURE_MAX_BYTES = 25 * 1024 * 1024

/**
 * The picture's bytes (Mint can't be relied on to fetch Commons itself), at
 * `width` (1024 for a reference, larger for a flat work's own texture).
 */
export async function downloadCommonsImage(
  file: string,
  fetchImpl: Fetch = fetch,
  width = REFERENCE_WIDTH,
) {
  const maxBytes = width > REFERENCE_WIDTH ? TEXTURE_MAX_BYTES : REFERENCE_MAX_BYTES
  const response = await fetchImpl(commonsImageUrl(file, width), {
    headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
    signal: AbortSignal.timeout(15_000),
  })
  const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
  if (!response.ok || !IMAGE_TYPES.includes(contentType)) return null
  const bytes = Buffer.from(await response.arrayBuffer())
  return bytes.byteLength > maxBytes ? null : { bytes, contentType }
}

/** The text added to Mint's prompt: what the work is, per Wikidata. */
export const artworkPromptLine = (work: ArtworkReference) =>
  [work.label, work.description].filter(Boolean).join(', ')

/**
 * A picture's direct Commons thumbnail, for browsers: `Special:FilePath`
 * redirects them, and Wikimedia answers those redirects 429 under load,
 * while the thumbnail itself (its path hashed from the file name, at one
 * of the standard widths) is served from cache.
 */
function commonsThumbnailUrl(file: string, width: 120 | 250 | 330 | 500 = 250) {
  const name = file.replaceAll(' ', '_')
  const hash = createHash('md5').update(name).digest('hex')
  const path = encodeURIComponent(name)
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${path}/${width}px-${path}`
}

/** What the creation modal shows of a chosen item, in the curator's language. */
export type WorkPreview = {
  id: string
  label: string
  description?: string
  /** A small Commons rendition of its picture (P18), if it has one. */
  imageUrl?: string
  /** A flat work with a picture: its model is built from the picture. */
  flat?: boolean
}

/**
 * A chosen item's label, description and picture, so the curator sees what
 * will be linked and used (`WikidataMatchField`). Any item, not only works
 * of art: the curator may have chosen something else.
 */
export async function workPreview(
  id: string,
  language: string,
  fetchImpl: Fetch = fetch,
): Promise<WorkPreview | null> {
  if (!WIKIDATA_ID.test(id)) return null
  const languages = [...new Set([language, 'en'])]
  const entity = (await getWikidataEntities([id], languages, fetchImpl)).get(id)
  if (!entity) return null
  const text = (field: 'labels' | 'descriptions') =>
    languages.map((code) => entity[field]?.[code]?.value).find(Boolean)
  const image = entity.claims?.P18?.find((claim) => claim.rank !== 'deprecated')?.mainsnak
    ?.datavalue?.value as unknown
  return {
    id: entity.id,
    label: text('labels') ?? entity.id,
    description: text('descriptions'),
    imageUrl: typeof image === 'string' ? commonsThumbnailUrl(image) : undefined,
    ...(typeof image === 'string' && flatSurface(entity) && { flat: true }),
  }
}
