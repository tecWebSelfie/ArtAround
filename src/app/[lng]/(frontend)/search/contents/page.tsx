import type { Metadata } from 'next'
import { ContentsSearchResults } from '@/features/search/components/ContentsSearchResults'
import { EntitySearch } from '@/features/search/components/EntitySearch'
import { SearchHeading } from '@/features/search/components/SearchHeading'
import { SearchShell } from '@/features/search/components/SearchShell'
import { StopSelectionBar } from '@/features/search/components/StopSelection'
import { TourPickerHeading } from '@/features/search/components/TourPickerHeading'
import { SearchUnavailableAlert } from '@/features/search/components/SearchUnavailableAlert'
import { getT } from '@/i18n.server'
import { redirectPastLastPage } from '@/lib/page-param'
import { parseFilterSearchParams } from '@/features/search/lib/search-filters'
import config from '@/payload.config'
import { Container, Stack } from '@mantine/core'
import { getPayload, type TypedLocale } from 'payload'
import { museumSearchMuseumId } from '@/features/museums/lib/museum-mode'
import { getTourEditorData } from '@/features/tours/lib/tour-editing'
import { parseTourPicker, tourPickerParams } from '@/features/tours/lib/tour-picker'
import { resolveSearchScopes, scopeParams } from '@/features/search/lib/search-scope'
import {
  contentPickerDefinitions,
  readTourPickerContents,
} from '@/features/search/lib/picker-reads'
import { readSearchPageParams, searchEntityPage } from '@/features/search/lib/search-page'
import type { Content } from '@/payload-types'

/**
 * Contents search. Two modes:
 * - plain search, backed by Typesense (contents only; museum
 *   mode limits it to the locked museum). The index holds titles and metadata,
 *   never a content body, so a paid text stays unsearchable;
 * - tour picker (`?pick=tour&museum=…&returnTo=…`, from the tour editor's
 *   "Browse contents"): only the contents a tour of that museum can include
 *   (`getTourEditorData`), each card ticking itself for the tour (`StopSelection.tsx`), plus "Write a
 *   new content" for a stop that doesn't exist yet. It stays on Payload because
 *   it is a permission-scoped candidate list, not a site search. See
 *   `src/features/tours/lib/tour-picker.ts`.
 */
/** The tab names the search. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('search')
  return { title: t('Search contents') }
}

export default async function SearchContentsPage(props: {
  params: Promise<{ lng: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { lng } = await props.params
  const searchParams = await props.searchParams
  const basePath = `/${lng}/search/contents`
  // Independent setup reads: started together, and the URL scopes (`?at=`,
  // `?author=`, `?subject=`: a "See all" link's list) as soon as Payload is up.
  const payloadReady = getPayload({ config })
  const setup = Promise.all([payloadReady, museumSearchMuseumId()])
  const scoping = payloadReady.then((payload) =>
    resolveSearchScopes(payload, 'contents', searchParams, lng),
  )
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('search')
  const [payload, museumId] = await setup

  const { query, page } = readSearchPageParams(searchParams)
  const { filters, scopes } = await scoping

  const picker = parseTourPicker(lng, searchParams)
  const editor = picker ? await getTourEditorData(picker.museumId) : null
  const definitions = picker ? await contentPickerDefinitions() : []
  const initialFilters = picker ? parseFilterSearchParams(searchParams, definitions) : []

  // Picker: the museum's tour candidates (on Payload). Otherwise this page's
  // own search bar: museum mode scopes it through `museum_id`, a "See all"
  // link through the URL scopes (`filters`).
  const picked = editor
    ? await readTourPickerContents({ payload, editor, filters: initialFilters, definitions, page })
    : null
  const found = picked
    ? null
    : await searchEntityPage<Content>({
        payload,
        collection: 'contents',
        locale: lng as TypedLocale,
        query,
        page,
        museumId,
        filterBy: filters,
        queryBy: ['title', 'excerpt'],
        queryByWeights: '5,2',
      })
  const contents = picked?.contents ?? found?.docs ?? []
  const total = picked?.total ?? found?.total ?? 0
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
        {picker && editor ? (
          <TourPickerHeading lng={lng} picker={picker} museumName={editor.museum.name} />
        ) : (
          <SearchHeading
            title={t('Search contents')}
            total={searchFailed ? null : total}
            scopes={scopes}
            // This page has no composite filters: only a scope narrows it.
            filtered={false}
            basePath={basePath}
            searchParams={searchParams}
          />
        )}

        {editor && picker ? (
          <>
            <SearchShell
              definitions={definitions}
              initialFilters={initialFilters}
              page={page}
              totalPages={totalPages}
              basePath={basePath}
              storageKeyPrefix="search-contents"
              placeholder={t('Filter contents…')}
              keepParams={tourPickerParams(picker)}
            >
              <ContentsSearchResults
                contents={contents}
                // Cards open the content's page, except while picking a stop for
                // the tour editor: there a stray click would leave the round trip.
                picker={picker}
                lockedPrices={picked?.lockedPrices}
                objectNames={picked?.objectNames}
              />
            </SearchShell>
            <StopSelectionBar returnTo={picker.returnTo} have={picker.have} />
          </>
        ) : (
          <>
            <EntitySearch
              basePath={basePath}
              initialQuery={query}
              page={page}
              totalPages={searchFailed ? 1 : totalPages}
              placeholder={t('Search contents…')}
              labels={{ search: t('Search') }}
              // The search box and the pager keep the "See all" scope.
              keepParams={scopeParams(scopes)}
            />
            {searchFailed ? (
              <SearchUnavailableAlert message={t('Search is not reachable right now.')} />
            ) : (
              <ContentsSearchResults contents={contents} lng={lng} picker={null} />
            )}
          </>
        )}
      </Stack>
    </Container>
  )
}
