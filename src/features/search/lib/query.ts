/**
 * Search: the single read path over the Typesense collection (`searchItems`),
 * with one ranking rule for every search bar. No Payload fallback on purpose: a
 * failure is thrown so each caller shows its own error. Guide: docs/search.md.
 */
import type { OperationMode } from 'typesense/lib/Typesense/Documents'
import { SEARCH_COLLECTION_NAME, isSemanticSearchEnabled, typesense } from './client'
import { SEARCH_EMBEDDING_FIELD, ensureSearchCollection } from './schema'
import {
  SEARCH_COLLECTION_BY_KIND,
  type SearchDocKind,
  type SearchDocument,
  type SearchHit,
} from './types'

/**
 * The single read path over the search collection.
 *
 * Each search bar (navigator, navigator in museum mode, marketplace,
 * `/search/{tours,objects,contents}`) passes the fields it looks at
 * (`queryBy`), its kinds and its own filters; the ranking stays one rule for
 * all: relevance, then the cross-collection priority, then recency.
 *
 * There is deliberately no fallback to Payload: a Typesense failure is thrown
 * to the caller, so every surface shows its own error state. A second result
 * set with different ranking would hide an outage and could surface documents
 * the index already treats as unlisted.
 */

type SearchPrice = 'all' | 'free' | 'paid'

/** The navigator and marketplace look at the same three fields. */
const DEFAULT_QUERY_BY = ['title', 'excerpt', 'city']
const DEFAULT_QUERY_BY_WEIGHTS = '5,2,3'

const DEFAULT_SORT_BY = '_text_match:desc,priority:desc,source_created_at:desc'
/** Hybrid search tuning (see `searchItems`): the semantic share of the score. */
const SEMANTIC_ALPHA = 0.3
/** The farthest a semantic-only hit may be from the query (cosine distance). */
const SEMANTIC_DISTANCE_THRESHOLD = 0.4

/** A wildcard query has no relevance: only priority and recency order it. */
const BROWSING_SORT_BY = 'priority:desc,source_created_at:desc'

export type SearchItemsOptions = {
  q?: string
  /** Empty means every kind (the marketplace "all" tab decides its own list). */
  kinds: SearchDocKind[]
  price?: SearchPrice
  page?: number
  limit?: number
  /** Museum mode: only documents belonging to this museum. */
  museumId?: string | null
  queryBy?: string[]
  queryByWeights?: string
  /** Extra raw `filter_by` conditions, ANDed with the ones above. */
  filterBy?: string[]
  sortBy?: string
}

/**
 * Typesense answers 400 to a request whose whole query string (`q` plus the
 * filter, query_by... parameters, all URL-encoded) exceeds 4000 characters, and
 * to a `page` that is not an unsigned integer. Those are request errors, not
 * outages, but every caller reports any Typesense failure as one, so the input
 * is normalized here, once, for all search surfaces.
 */
/** Far longer than any real query, in characters. */
const MAX_QUERY_LENGTH = 512
/**
 * The same cap once URL-encoded, where one character is up to 12 (an emoji is
 * four bytes of `%XX`): 512 Chinese characters alone passed the 4000. The rest
 * of the 4000 is left to the filters and the other parameters.
 */
const MAX_ENCODED_QUERY_LENGTH = 2400

/** Keeps the characters that fit both caps, never half of one. */
function capQuery(q: string) {
  let kept = ''
  let encodedLength = 0
  // Cut by code points: a UTF-16 slice could split a surrogate pair and leave a
  // lone surrogate, which makes URL encoding throw (reported as an outage).
  // `toWellFormed` replaces one the visitor's own text already carried.
  for (const character of Array.from(q.toWellFormed()).slice(0, MAX_QUERY_LENGTH)) {
    encodedLength += encodeURIComponent(character).length
    if (encodedLength > MAX_ENCODED_QUERY_LENGTH) break
    kept += character
  }
  return kept
}
/** Far beyond any real pager, small enough to stay a safe integer offset. */
const MAX_PAGE = 10_000

export function normalizeSearchInput(q: string, page: number) {
  const safePage = Number.isFinite(page) ? Math.floor(page) : 1
  return {
    q: capQuery(q.trim()),
    page: Math.min(MAX_PAGE, Math.max(1, safePage)),
  }
}

function quote(value: string) {
  // Backticks are Typesense's escape for values with commas/spaces.
  return `\`${value.replaceAll('`', '')}\``
}

/**
 * One `filter_by` condition for "this field equals this value". The search
 * pages' URL scopes (`src/features/search/lib/search-scope.ts`) build their filters with it, so
 * quoting and escaping stay in one place.
 */
export function filterEquals(field: string, value: string) {
  return `${field}:=${quote(value)}`
}

/** Builds the `filter_by` string from the structured options. */
function buildFilterBy({
  kinds,
  price = 'all',
  museumId,
  filterBy = [],
}: Pick<SearchItemsOptions, 'kinds' | 'price' | 'museumId' | 'filterBy'>) {
  const conditions = [...filterBy]
  if (kinds.length > 0) conditions.push(`kind:=[${kinds.join(',')}]`)
  if (price === 'free') conditions.push('price_cents:=0')
  else if (price === 'paid') conditions.push('price_cents:>0')
  if (museumId) conditions.push(filterEquals('museum_id', museumId))
  return conditions.join(' && ')
}

function toHit(document: SearchDocument): SearchHit {
  return {
    searchId: document.id,
    collection: SEARCH_COLLECTION_BY_KIND[document.kind],
    sourceId: document.source_id,
    kind: document.kind,
    title: document.title ?? '',
    excerpt: document.excerpt ?? '',
    city: document.city ?? '',
    priceCents: document.price_cents ?? 0,
    sourceCreatedAt: document.source_created_at
      ? new Date(document.source_created_at * 1000).toISOString()
      : undefined,
  }
}

export async function searchItems({
  q = '',
  kinds,
  price = 'all',
  page = 1,
  limit = 12,
  museumId,
  queryBy = DEFAULT_QUERY_BY,
  queryByWeights = DEFAULT_QUERY_BY_WEIGHTS,
  filterBy,
  sortBy,
}: SearchItemsOptions): Promise<{ hits: SearchHit[]; total: number }> {
  // A fresh cluster has no collection yet. Creating it here (memoized) means
  // the first window after a deploy answers with an empty result instead of a
  // 404; the seed or a save then fills it.
  await ensureSearchCollection()

  const { q: trimmed, page: safePage } = normalizeSearchInput(q, page)
  const filter = buildFilterBy({ kinds, price, museumId, filterBy })
  // Hybrid search (only with TYPESENSE_SEMANTIC, `isSemanticSearchEnabled`:
  // the schema has no embedding otherwise): a text query also looks at the
  // embedding, and Typesense fuses the keyword and the semantic ranking
  // (`_text_match` in `sort_by` is then the fused score). Browsing (`*`) has
  // nothing to embed, so it stays keyword-only. The per-field lists below give the embedding its own
  // entry: weights don't apply to it (0 is a placeholder), and prefix and
  // infix matching are keyword-only.
  const hybrid = trimmed.length > 0 && isSemanticSearchEnabled()
  const fields = hybrid ? [...queryBy, SEARCH_EMBEDDING_FIELD] : queryBy
  // Arrays, not comma strings: the client joins them, and its types accept
  // only known values (`OperationMode` for infix), not a built string.
  const perField = <T>(keyword: T, semantic: T): T[] => [
    ...queryBy.map(() => keyword),
    ...(hybrid ? [semantic] : []),
  ]

  const result = await typesense()
    .collections<SearchDocument>(SEARCH_COLLECTION_NAME)
    .documents()
    .search({
      q: trimmed || '*',
      query_by: fields.join(','),
      query_by_weights: hybrid ? `${queryByWeights},0` : queryByWeights,
      filter_by: filter || undefined,
      sort_by: sortBy ?? (trimmed ? DEFAULT_SORT_BY : BROWSING_SORT_BY),
      page: safePage,
      per_page: limit,
      prefix: perField(true, false),
      // Serves hits in the middle of a word ("ernini" → Bernini) when no
      // prefix match exists. The schema must declare `infix: true` on the same
      // fields (src/features/search/lib/schema.ts): without it Typesense answers 400.
      infix: perField<OperationMode>('fallback', 'off'),
      num_typos: 2,
      min_len_1typo: 4,
      min_len_2typo: 7,
      // The semantic side always finds a "nearest" document, even for a
      // query nothing matches: the threshold keeps only the close ones
      // (cosine distance, 0 identical, 2 opposite). `alpha` is the semantic
      // share of the fused score (Typesense's default, 0.3, made explicit).
      // The vector itself is hundreds of floats per hit, never read here.
      ...(hybrid && {
        vector_query: `${SEARCH_EMBEDDING_FIELD}:([], alpha: ${SEMANTIC_ALPHA}, distance_threshold: ${SEMANTIC_DISTANCE_THRESHOLD})`,
        exclude_fields: SEARCH_EMBEDDING_FIELD,
      }),
    })

  return { hits: (result.hits ?? []).map((hit) => toHit(hit.document)), total: result.found }
}
