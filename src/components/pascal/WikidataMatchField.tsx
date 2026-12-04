'use client'

import { WIKIDATA_ID } from '@/lib/wikidata'
import { Select } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { searchWikidataWorks } from './actions'

/** The option that keeps the object off Wikidata (a Select needs a value). */
const NONE = 'none'

/**
 * The creation modal's "Work on Wikidata" field: the new object's title is
 * looked up on Wikidata as it is typed, and the curator confirms the work
 * among the results (or keeps "Don't use Wikidata", the default). A chosen
 * item is saved as the object's `wikidataId` (its author and movement are
 * linked), and the generation uses its description and picture
 * (`src/lib/model-reference.ts`). Nothing is chosen for the curator: a title
 * often names several things (the painting, a film, a song).
 */
export function WikidataMatchField({
  title,
  value,
  onChange,
}: {
  title: string
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation('map-editor')
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  const [query] = useDebouncedValue(title.trim(), 500)
  const results = useQuery({
    queryKey: ['wikidata-works', lng, query],
    queryFn: () => searchWikidataWorks(query, lng),
    enabled: query.length >= 2,
    staleTime: 10 * 60_000,
  })
  const items = query.length >= 2 ? (results.data ?? []) : []
  let description = t('Type the title to look the work up.')
  if (results.isFetching) description = t('Searching Wikidata…')
  else if (query.length >= 2 && items.length === 0) description = t('No match on Wikidata.')
  else if (items.length > 0) {
    description = t('Choose the work to use its description and picture for the model.')
  }
  return (
    <Select
      label={t('Work on Wikidata (optional)')}
      description={description}
      value={WIKIDATA_ID.test(value) ? value : NONE}
      onChange={(next) => onChange(next && next !== NONE ? next : '')}
      data={[
        { value: NONE, label: t("Don't use Wikidata") },
        ...items.map((item) => ({
          value: item.id,
          label: [item.label, item.description].filter(Boolean).join(' · '),
        })),
      ]}
    />
  )
}
