/**
 * Search: Payload-backed (not Typesense) candidate lists for the picker modes of
 * the search pages (tour editor "Browse contents", map editor "Browse the
 * catalog"). Used by `/search/contents` and `/search/objects`.
 */
import type { Payload, Where } from 'payload'
import type { ActiveFilter, FilterDefinition } from 'mantine-composite-filters'
import { getT } from '@/i18n.server'
import type { getTourEditorData } from '@/features/tours/lib/tour-editing'
import type { Content } from '@/payload-types'
import { SEARCH_PAGE_SIZE } from './search-page'
import { activeFiltersToWhere } from './search-filters'

/**
 * The picker modes of the contents and objects search pages (tour editor's
 * "Browse contents", map editor's "Browse the catalog"): permission-scoped
 * candidate lists that stay on Payload, with composite filters, instead of
 * the site's Typesense search.
 */

const TEXT_OPERATORS: FilterDefinition['operators'] = ['contains', 'starts_with', 'ends_with', '=']

/** Filters of the contents picker. */
export async function contentPickerDefinitions(): Promise<FilterDefinition[]> {
  const { t } = await getT('search')
  const { t: tCard } = await getT('contents-carousel-card')
  return [
    { key: 'title', label: t('Title'), type: 'text', operators: TEXT_OPERATORS },
    {
      key: 'difficulty',
      label: t('Difficulty'),
      type: 'select',
      operators: ['='],
      options: [
        { value: 'easy', label: tCard('Easy') },
        { value: 'medium', label: tCard('Medium') },
        { value: 'hard', label: tCard('Hard') },
      ],
    },
    {
      // Exact length in seconds (`src/lib/duration.ts`).
      key: 'durationSeconds',
      label: t('Length in seconds'),
      type: 'number',
      operators: ['=', '!=', '>', '<', '>=', '<='],
    },
  ]
}

/** Filters of the objects picker. */
export async function objectPickerDefinitions(): Promise<FilterDefinition[]> {
  const { t } = await getT('search')
  return [
    { key: 'name', label: t('Name'), type: 'text', operators: TEXT_OPERATORS },
    { key: 'description', label: t('Description'), type: 'text', operators: TEXT_OPERATORS },
  ]
}

/** The museum's tour candidates (permission-scoped), filtered and paged. */
export async function readTourPickerContents({
  payload,
  editor,
  filters,
  definitions,
  page,
}: {
  payload: Payload
  editor: Awaited<ReturnType<typeof getTourEditorData>>
  filters: ActiveFilter[]
  definitions: FilterDefinition[]
  page: number
}) {
  const allowedIds = editor.candidates.map((candidate) => candidate.id)
  const where: Where = {
    and: [activeFiltersToWhere(filters, definitions), { id: { in: allowedIds } }],
  }
  const result =
    allowedIds.length === 0
      ? { docs: [] as Content[], totalPages: 1 }
      : await payload.find({
          collection: 'contents',
          where,
          page,
          limit: SEARCH_PAGE_SIZE,
          depth: 1,
        })
  return {
    contents: result.docs,
    total: 'totalDocs' in result ? result.totalDocs : result.docs.length,
    totalPages: result.totalPages ?? 1,
    lockedPrices: new Map(
      editor.candidates
        .filter((candidate) => candidate.locked)
        .map((candidate) => [candidate.id, candidate.price]),
    ) as ReadonlyMap<string, number>,
  }
}
