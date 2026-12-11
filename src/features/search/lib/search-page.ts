/**
 * Search: page size, URL param reading and `searchEntityPage` (one Typesense
 * query, then hydrated documents) shared by the `/search/{contents,objects}` pages (tours use `hydrate.ts` directly).
 */
import { parsePageParam } from '@/lib/page-param'
import type { Payload, TypedLocale } from 'payload'
import { docsInHitOrder } from './hydrate'
import { searchItems } from './query'
import { SEARCH_KIND_BY_COLLECTION, type SearchCollection } from './types'

/** Results per page of the contents and objects search pages. */
export const SEARCH_PAGE_SIZE = 12

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

/** The search box text and the page number of a search page's URL. */
export function readSearchPageParams(searchParams: Record<string, string | string[] | undefined>) {
  return {
    query: (firstValue(searchParams.q) ?? '').trim(),
    page: parsePageParam(searchParams.page),
  }
}

/**
 * The plain (non-picker) search of one entity page: one Typesense query, then
 * the hits' Payload documents in ranking order. No Payload fallback: an outage
 * is reported as `searchFailed` (the page shows it), not replaced by other
 * results.
 */
export async function searchEntityPage<T>({
  payload,
  collection,
  locale,
  query,
  page,
  museumId,
  filterBy,
  queryBy,
  queryByWeights,
}: {
  payload: Payload
  collection: Extract<SearchCollection, 'contents' | 'objects'>
  locale: TypedLocale
  query: string
  page: number
  museumId: string | null | undefined
  filterBy: string[]
  queryBy: string[]
  queryByWeights: string
}) {
  try {
    const { hits, total } = await searchItems({
      q: query,
      kinds: [SEARCH_KIND_BY_COLLECTION[collection]],
      museumId,
      page,
      limit: SEARCH_PAGE_SIZE,
      queryBy,
      queryByWeights,
      filterBy,
    })
    const docs = await docsInHitOrder<T>({ payload, collection, hits, locale })
    return {
      docs,
      total,
      totalPages: Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE)),
      searchFailed: false,
    }
  } catch (error) {
    console.error(`[search] Typesense ${collection} search failed`, error)
    return { docs: [] as T[], total: 0, totalPages: 1, searchFailed: true }
  }
}
