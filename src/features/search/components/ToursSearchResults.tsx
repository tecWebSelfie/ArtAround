/**
 * Search: result cards of `/search/tours`. Server component, fed by the
 * Typesense hits hydrated from Payload (`lib/query.ts`, `lib/hydrate.ts`).
 */
import type { Route } from 'next'
import { getT } from '@/i18n.server'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { pictureSrc } from '@/lib/picture'
import type { Tour } from '@/payload-types'

import { SearchResultCard, SearchResultsGrid } from './SearchResultCard'

export const ToursSearchResults = async ({
  tours,
  lng,
}: {
  /** Links each card to its page (`/{lng}/tour/{id}`); omitted, cards are static. */
  lng?: string
  tours: readonly (string | Tour | null | undefined)[] | null | undefined
}) => {
  const { t } = await getT('search')

  return (
    <SearchResultsGrid
      items={filterPopulated<Tour>(tours)}
      getKey={(tour) => tour.id}
      emptyLabel={t('No visits found')}
      renderItem={(tour) => {
        const thumbnail = isPopulated(tour.thumbnail) ? tour.thumbnail : null
        return (
          <SearchResultCard
            imageUrl={pictureSrc(thumbnail, 'card')}
            imageAlt={thumbnail?.alt ?? tour.title}
            title={tour.title}
            href={lng ? (`/${lng}/tour/${tour.id}` as Route) : undefined}
            description={tour.description}
          />
        )
      }}
    />
  )
}
