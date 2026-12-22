/**
 * Wikidata, the universal identifiers of works, artists, styles and events
 * (requirement 5 of `docs/plan/requisiti-18-33.md`). Objects and subjects
 * store a Q-id (`wikidataId`) beside their own Payload id; nothing else is
 * kept from Wikidata but what the app shows (names, descriptions, a subject's
 * Commons image name) and the links it follows (author, movement, events),
 * so other identifiers (ULAN,
 * AAT, VIAF) stay one request away instead of being copied.
 *
 * Plain `fetch` on the public API (`wbsearchentities`, `wbgetentities`); the
 * `fetchImpl` parameter lets tests answer from recorded responses.
 */

const API = 'https://www.wikidata.org/w/api.php'
/** Wikimedia asks API clients to identify themselves (Wikidata, Wikipedia, Commons). */
export const WIKIMEDIA_USER_AGENT = 'ArtAround/1.0 (university museum guide project)'
const TIMEOUT_MS = 10_000

export const WIKIDATA_ID = /^Q[1-9]\d*$/

/** Jobs queue of the Wikidata imports (`jobs.autoRun` in `payload.config.ts`). */
export const WIKIDATA_QUEUE = 'wikidata'

/** The statements followed from a work to its subjects, one level only. */
export const SUBJECT_PROPERTIES = {
  /** creator: the author */
  P170: 'person',
  /** movement: the style */
  P135: 'movement',
  /** significant event */
  P793: 'event',
} as const

export type SubjectKind = (typeof SUBJECT_PROPERTIES)[keyof typeof SUBJECT_PROPERTIES]

export type WikidataSearchResult = {
  id: string
  label: string
  description: string | null
  /** The label or alias the query matched (may differ from `label`). */
  match?: string
}

/**
 * A statement's value: `{ id }` for an item, `{ amount, unit }` for a
 * quantity, the file name for a Commons image (P18).
 */
type Snak = { datavalue?: { value?: { id?: string; amount?: string; unit?: string } | string } }

/** image: the subject's picture on Wikimedia Commons (a portrait, for a person). */
export const IMAGE_PROPERTY = 'P18'
export type WikidataEntity = {
  id: string
  labels?: Record<string, { value: string }>
  descriptions?: Record<string, { value: string }>
  claims?: Record<string, { mainsnak?: Snak; rank?: string }[]>
}

type Fetch = typeof fetch

/** Waits before each retry of a rate-limited request (429 or 503). */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000]

async function call(params: Record<string, string>, fetchImpl: Fetch) {
  const url = new URL(API)
  url.search = new URLSearchParams({ format: 'json', ...params }).toString()
  for (let attempt = 0; ; attempt++) {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) return response.json() as Promise<Record<string, unknown>>
    // Wikimedia rate-limits busy clients: wait as asked (or a bit more each time).
    const limited = response.status === 429 || response.status === 503
    if (!limited || attempt >= RETRY_DELAYS_MS.length) {
      throw new Error(`Wikidata answered ${response.status}`)
    }
    const retryAfter = Number(response.headers.get('retry-after')) * 1000
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(retryAfter || RETRY_DELAYS_MS[attempt]!, 30_000)),
    )
  }
}

/** Items matching what the curator typed, labelled in their language. */
export async function searchWikidata(
  query: string,
  language: string,
  fetchImpl: Fetch = fetch,
): Promise<WikidataSearchResult[]> {
  if (query.trim().length < 2) return []
  const data = await call(
    {
      action: 'wbsearchentities',
      search: query.trim(),
      language,
      uselang: language,
      type: 'item',
      limit: '8',
    },
    fetchImpl,
  )
  return (
    (data.search ?? []) as {
      id: string
      label?: string
      description?: string
      match?: { text?: string }
    }[]
  ).map((item) => ({
    id: item.id,
    label: item.label ?? item.id,
    description: item.description ?? null,
    ...(item.match?.text ? { match: item.match.text } : {}),
  }))
}

/**
 * Entities by id, keyed by the id that was asked for. Wikidata follows
 * redirects (merged items), so `entity.id` is the current id, which may
 * differ from the key: callers store the current one.
 */
export async function getWikidataEntities(
  ids: string[],
  languages: readonly string[],
  fetchImpl: Fetch = fetch,
): Promise<Map<string, WikidataEntity>> {
  const result = new Map<string, WikidataEntity>()
  const unique = [...new Set(ids.filter((id) => WIKIDATA_ID.test(id)))]
  // The API takes up to 50 ids per request.
  for (let start = 0; start < unique.length; start += 50) {
    const batch = unique.slice(start, start + 50)
    const data = await call(
      {
        action: 'wbgetentities',
        ids: batch.join('|'),
        props: 'labels|descriptions|claims',
        languages: languages.join('|'),
        redirects: 'yes',
      },
      fetchImpl,
    )
    const entities = (data.entities ?? {}) as Record<
      string,
      WikidataEntity & { missing?: string; redirects?: { from: string; to: string } }
    >
    for (const entity of Object.values(entities)) {
      if (entity.missing !== undefined) continue
      result.set(entity.redirects?.from ?? entity.id, entity)
    }
  }
  return result
}

/**
 * The Wikipedia article about an item: in `language`, else in English; null
 * when neither exists. The item names its own articles, so this is never a
 * namesake's page, as a search by name can be.
 */
export async function wikipediaArticle(
  id: string,
  language: string,
  fetchImpl: Fetch = fetch,
): Promise<{ language: string; title: string } | null> {
  if (!WIKIDATA_ID.test(id)) return null
  const languages = [language, 'en']
  const data = await call(
    {
      action: 'wbgetentities',
      ids: id,
      props: 'sitelinks',
      sitefilter: languages.map((code) => `${code}wiki`).join('|'),
      redirects: 'yes',
    },
    fetchImpl,
  )
  const [entity] = Object.values(
    (data.entities ?? {}) as Record<string, { sitelinks?: Record<string, { title: string }> }>,
  )
  for (const code of languages) {
    const title = entity?.sitelinks?.[`${code}wiki`]?.title
    if (title) return { language: code, title }
  }
  return null
}

/** Item ids a statement points to (deprecated statements left out). */
export function claimIds(entity: WikidataEntity, property: string): string[] {
  return (entity.claims?.[property] ?? [])
    .filter((claim) => claim.rank !== 'deprecated')
    .map((claim) => {
      const value = claim.mainsnak?.datavalue?.value
      return value && typeof value === 'object' ? value.id : undefined
    })
    .filter((id): id is string => typeof id === 'string' && WIKIDATA_ID.test(id))
}

/**
 * The Commons file of the item's image (P18): the preferred statement, else
 * the first that isn't deprecated. Undefined when it has none.
 */
export function imageFile(entity: WikidataEntity): string | undefined {
  const claims = (entity.claims?.[IMAGE_PROPERTY] ?? []).filter((c) => c.rank !== 'deprecated')
  const claim = claims.find((c) => c.rank === 'preferred') ?? claims[0]
  const value = claim?.mainsnak?.datavalue?.value
  return typeof value === 'string' && value.trim() ? value : undefined
}

/** Label and description per language, for the languages Wikidata has. */
export function localizedTexts(entity: WikidataEntity, languages: readonly string[]) {
  return languages.flatMap((language) => {
    const name = entity.labels?.[language]?.value
    return name ? [{ language, name, description: entity.descriptions?.[language]?.value }] : []
  })
}

/**
 * A `fetch` that answers `wbgetentities` from recorded entities, looked up by
 * the id asked for (a merged item: under its old id, with `redirects`); an unknown id
 * answers as missing, any other action fails. The offline seed
 * (`scripts/offline-wikidata.ts`) and the tests use it for `fetchImpl`.
 */
export function recordedWikidataFetch(entities: Record<string, object>): Fetch {
  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.searchParams.get('action') !== 'wbgetentities') {
      return Response.json({ error: 'not recorded' }, { status: 400 })
    }
    const ids = url.searchParams.get('ids')?.split('|') ?? []
    // Keyed as the API answers: by the entity's own (current) id, so a
    // merged item comes back under its target with `redirects`.
    return Response.json({
      entities: Object.fromEntries(
        ids.map((id) => {
          const entity = (entities[id] ?? { id, missing: '' }) as { id?: string }
          return [entity.id ?? id, entity]
        }),
      ),
    })
  }
}

export const wikidataUrl = (id: string) => `https://www.wikidata.org/wiki/${id}`
