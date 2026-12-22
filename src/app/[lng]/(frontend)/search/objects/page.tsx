import type { Metadata } from 'next'
import config from '@/payload.config'
import { ObjectsSearchResults } from '@/features/search/components/ObjectsSearchResults'
import { EntitySearch } from '@/features/search/components/EntitySearch'
import { SearchHeading } from '@/features/search/components/SearchHeading'
import { SearchShell } from '@/features/search/components/SearchShell'
import { MuseumPickerHeading } from '@/features/search/components/MuseumPickerHeading'
import { SearchUnavailableAlert } from '@/features/search/components/SearchUnavailableAlert'
import { getT } from '@/i18n.server'
import { redirectPastLastPage } from '@/lib/page-param'
import { activeFiltersToWhere, parseFilterSearchParams } from '@/features/search/lib/search-filters'
import { Container, Stack } from '@mantine/core'
import { getPayload, type TypedLocale } from 'payload'
import { museumSearchMuseumId } from '@/features/museums/lib/museum-mode'
import { museumPickerParams, parseMuseumPicker } from '@/features/museums/lib/museum-picker'
import { can } from '@/features/auth/lib/session'
import { resolveSearchScopes, scopeParams } from '@/features/search/lib/search-scope'
import { objectPickerDefinitions } from '@/features/search/lib/picker-reads'
import {
  readSearchPageParams,
  SEARCH_PAGE_SIZE,
  searchEntityPage,
} from '@/features/search/lib/search-page'
import type { Object as ArtObject } from '@/payload-types'

/**
 * Objects search. Two modes:
 * - plain search, backed by Typesense (objects only; museum
 *   mode limits it to the locked museum);
 * - museum picker (`?pick=museum&museum=…`, from the map editor's "Browse the
 *   catalog"): the whole catalog, objects already on the map marked "On
 *   show", the others placed on the map in one click. It stays on Payload
 *   because it is a permission-scoped candidate list, not a site search. See
 *   `src/features/museums/lib/museum-picker.ts`.
 */
/** The tab names the search. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('search')
  return { title: t('Search objects') }
}

export default async function SearchObjectsPage(props: {
  params: Promise<{ lng: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { lng } = await props.params
  const searchParams = await props.searchParams
  const basePath = `/${lng}/search/objects`
  // Independent setup reads: started together, and the URL scopes (`?at=`,
  // `?subject=`: a "See all" link's list) as soon as Payload is up.
  const payloadReady = getPayload({ config })
  const setup = Promise.all([payloadReady, museumSearchMuseumId()])
  const scoping = payloadReady.then((payload) =>
    resolveSearchScopes(payload, 'objects', searchParams, lng),
  )
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('search')
  const [payload, museumId] = await setup

  const { query, page } = readSearchPageParams(searchParams)
  const { filters, scopes } = await scoping

  const requested = parseMuseumPicker(lng, searchParams)
  const picker =
    requested && (await can('museums', requested.museumId, 'update', 'map')) ? requested : null
  const museum = picker
    ? await payload.findByID({
        collection: 'museums',
        id: picker.museumId,
        depth: 0,
        select: { name: true, objects: true },
      })
    : null
  const onShow = new Set(
    (museum?.objects ?? []).map((object) => (typeof object === 'string' ? object : object.id)),
  )

  // The picker keeps the old Payload read (permission-scoped candidates) and
  // its composite filters; the plain search is one full-text query on Typesense.
  const definitions = picker ? await objectPickerDefinitions() : []
  const initialFilters = picker ? parseFilterSearchParams(searchParams, definitions) : []

  const picked = picker
    ? await payload.find({
        collection: 'objects',
        where: activeFiltersToWhere(initialFilters, definitions),
        page,
        limit: SEARCH_PAGE_SIZE,
        depth: 1,
      })
    : null
  const found = picked
    ? null
    : await searchEntityPage<ArtObject>({
        payload,
        collection: 'objects',
        locale: lng as TypedLocale,
        query,
        page,
        museumId,
        filterBy: filters,
        queryBy: ['title', 'artist', 'description'],
        queryByWeights: '5,3,2',
      })
  const objects = picked?.docs ?? found?.docs ?? []
  const total = picked?.totalDocs ?? found?.total ?? 0
  const totalPages = picked?.totalPages ?? found?.totalPages ?? 1
  const searchFailed = found?.searchFailed ?? false

  // A page past the last one goes to the last page, every other parameter kept.
  if (!searchFailed) redirectPastLastPage({ basePath, searchParams, page, totalPages })

  return (
    // Desktop (≥ md): the page sits in the shared `lg` container (≤ 1140px,
    // centered) so title, search and the 3-column grid stop stretching across
    // wide screens. Below md the padding equals the old side margins: no change.
    // Bottom: `--page-end` (globals.css); without it the last result card
    // ended a few pixels above the screen's edge.
    <Container
      component="main"
      size="lg"
      px={{ base: 'md', sm: 'xl' }}
      mt="sm"
      className="pb-(--page-end)"
    >
      <Stack>
        {picker && museum ? (
          <MuseumPickerHeading picker={picker} museumName={museum.name} />
        ) : (
          <SearchHeading
            title={t('Search objects')}
            total={searchFailed ? null : total}
            scopes={scopes}
            // This page has no composite filters: only a scope narrows it.
            filtered={false}
            basePath={basePath}
            searchParams={searchParams}
          />
        )}

        {picker ? (
          <SearchShell
            definitions={definitions}
            initialFilters={initialFilters}
            page={page}
            totalPages={totalPages}
            basePath={basePath}
            storageKeyPrefix="search-objects"
            placeholder={t('Filter objects…')}
            keepParams={museumPickerParams(picker)}
          >
            <ObjectsSearchResults objects={objects} lng={lng} picker={picker} onShow={onShow} />
          </SearchShell>
        ) : (
          <>
            <EntitySearch
              basePath={basePath}
              initialQuery={query}
              page={page}
              totalPages={searchFailed ? 1 : totalPages}
              placeholder={t('Search objects…')}
              labels={{ search: t('Search') }}
              // The search box and the pager keep the "See all" scope.
              keepParams={scopeParams(scopes)}
            />
            {searchFailed ? (
              <SearchUnavailableAlert message={t('Search is not reachable right now.')} />
            ) : (
              <ObjectsSearchResults objects={objects} lng={lng} picker={null} onShow={onShow} />
            )}
          </>
        )}
      </Stack>
    </Container>
  )
}
