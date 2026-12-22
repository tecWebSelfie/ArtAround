import type { Route } from 'next'
import { redirect } from 'next/navigation'

/**
 * The `?page=` of the paginated lists (marketplace, `/search/*`), shared so
 * they agree on it. Found on the deployed site: `?page=1.5` reached the
 * search as a fractional page (the pager read "0.5 1.5 / 5 2.5"), and a page
 * past the last one showed "12 results" above "No visits found".
 */
type SearchParams = Record<string, string | string[] | undefined>

/** A whole page number, 1 for anything else. */
export function parsePageParam(value: string | string[] | undefined) {
  const raw = Number(Array.isArray(value) ? value[0] : value)
  // `?page=Infinity` is a number too: only finite ones are pages.
  return Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1
}

/**
 * The URL of `page` with every other parameter kept (query, filters, "See
 * all" scopes); page 1 drops the parameter, as the pagers write it.
 */
export function pageHref(basePath: string, searchParams: SearchParams, page: number) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'page' || value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item)
  }
  if (page > 1) params.set('page', String(page))
  const search = params.toString()
  return (search ? `${basePath}?${search}` : basePath) as Route
}

/**
 * Sends a page past the last one (an old link after results shrank, a typed
 * URL) to the last page. Call it after the search answered, not on a failed
 * one: its total is unknown then.
 */
export function redirectPastLastPage({
  basePath,
  searchParams,
  page,
  totalPages,
}: {
  basePath: string
  searchParams: SearchParams
  page: number
  totalPages: number
}) {
  // An empty list counts 0 pages (Payload), yet its first page is the last one:
  // sending page 1 to itself would never end.
  const lastPage = Math.max(1, totalPages)
  if (page > lastPage) redirect(pageHref(basePath, searchParams, lastPage))
}
