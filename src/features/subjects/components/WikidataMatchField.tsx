'use client'

/**
 * Shows and lets the editor confirm the Wikidata item matched to a work, with a
 * preview, inside the 3D model `GenerationForm` (feature: Interactive object
 * models). Lookups go through the object-models server actions.
 */

import { WIKIDATA_ID, wikidataUrl } from '@/features/subjects/lib/wikidata'
import type { WorkPreview } from '@/features/subjects/lib/wikidata-artwork'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import { Anchor, Group, Image, Paper, Select, Stack, Text } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { lookUpWikidataWork, previewWikidataWork } from '@/features/object-models/actions'

/** The option that keeps the object off Wikidata (a Select needs a value). */
const NONE = 'none'

/**
 * The creation modal's "Link a known work" field: the new object's title is
 * looked up on Wikidata as it is typed.
 *
 * - The one work of art named exactly like the title (the automatic flow's
 *   rule, `findArtwork`) is preselected, so leaving the field alone gives
 *   the same model as an object created elsewhere; the curator checks it
 *   on its card (picture, description, link) or picks "Don't use Wikidata".
 * - An ambiguous title ("David": a statue, a painting, a film) preselects
 *   nothing: the curator chooses among the results, or not at all.
 * - A choice belongs to the title it was made for: editing the title drops
 *   it (a renamed object must not keep another work's author and movement).
 *
 * `useWikidataMatch` holds the state (in the form that submits `id`), the
 * field shows it.
 *
 * A linked item is saved as the object's `wikidataId` (its author and
 * movement are linked), and the generation uses its description and picture
 * (`src/features/object-models/lib/model-reference.ts`).
 */
export function useWikidataMatch(title: string) {
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  const typed = title.trim()
  const [query] = useDebouncedValue(typed, 500)
  // The curator's own choice ("" for "Don't use Wikidata"), for the title it
  // was made for: once the title changes it no longer counts.
  const [pick, setPick] = useState<{ title: string; id: string } | null>(null)
  const lookup = useQuery({
    queryKey: ['wikidata-works', lng, query],
    queryFn: () => lookUpWikidataWork(query, lng),
    enabled: query.length >= 2,
    staleTime: 10 * 60_000,
    retry: 1,
  })
  const settled = query === typed && query.length >= 2
  const match = settled ? (lookup.data?.match ?? null) : null
  const picked = pick?.title === typed ? pick : null
  return {
    lng,
    typed,
    query,
    settled,
    lookup,
    /** The item to link and use: the curator's pick, else the exact work. */
    id: picked ? picked.id : (match ?? ''),
    /** Chosen by the field, not the curator: it asks for a check. */
    preselected: !picked && Boolean(match),
    choose: (id: string) => setPick({ title: typed, id }),
  }
}

/**
 * A Wikidata item's label, description and picture in the page's language
 * (cached: the field's card and the form's button read the same query).
 */
export function useWorkPreview(id: string) {
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  return useQuery({
    queryKey: ['wikidata-work-preview', lng, id],
    queryFn: () => previewWikidataWork(id, lng),
    enabled: WIKIDATA_ID.test(id),
    staleTime: 10 * 60_000,
  })
}

export function WikidataMatchField({ match }: { match: ReturnType<typeof useWikidataMatch> }) {
  const { t } = useTranslation('map-editor')
  const { typed, query, settled, lookup, id, preselected, choose } = match
  const preview = useWorkPreview(id)
  const items = query.length >= 2 ? (lookup.data?.results ?? []) : []
  const chooser = preselected ? 'field' : 'curator'
  return (
    <Stack gap="xs">
      <Select
        label={t('Link a known work (optional)')}
        description={describe(t, {
          searching: lookup.isFetching || (typed.length >= 2 && !settled),
          failed: lookup.isError,
          chosen: id ? chooser : null,
          results: items.length,
          searched: query.length >= 2,
        })}
        loading={lookup.isFetching}
        allowDeselect={false}
        value={id || NONE}
        onChange={(next) => choose(next && next !== NONE ? next : '')}
        data={[
          { value: NONE, label: t("Don't use Wikidata") },
          ...items.map((item) => ({
            value: item.id,
            label: [item.label, item.description].filter(Boolean).join(' · '),
          })),
        ]}
      />
      {id && preview.data ? <WorkCard work={preview.data} /> : null}
    </Stack>
  )
}

/** The field's state in words, under its label. */
function describe(
  t: TFunction<'map-editor'>,
  state: {
    searching: boolean
    failed: boolean
    chosen: 'field' | 'curator' | null
    results: number
    searched: boolean
  },
) {
  if (state.searching) return t('Searching Wikidata…')
  if (state.failed) return t("Couldn't reach Wikidata. You can continue without it.")
  if (state.chosen === 'field') return t('Found on Wikidata: check that it is the right work.')
  if (state.chosen === 'curator') {
    return t(
      'Its author and movement are linked to the object, and its description and picture guide the model.',
    )
  }
  if (state.results > 0) return t('Choose the work to link it, or keep “Don’t use Wikidata”.')
  return state.searched ? t('No match on Wikidata.') : t('Type the title to look the work up.')
}

/**
 * What will be linked and used, to check at a glance (a picture tells the
 * painting from the film faster than its description).
 */
function WorkCard({ work }: { work: WorkPreview }) {
  const { t } = useTranslation('map-editor')
  return (
    <Paper withBorder p="sm" radius="md">
      <Group gap="sm" wrap="nowrap" align="flex-start">
        {work.imageUrl ? (
          <Image
            src={work.imageUrl}
            // A picture Commons can't serve right now still keeps its frame.
            fallbackSrc={PLACEHOLDER_IMAGE}
            alt=""
            w={56}
            h={56}
            radius="md"
            fit="cover"
          />
        ) : null}
        <Stack gap={2}>
          <Text size="sm" fw={600}>
            {work.label}
          </Text>
          {work.description ? (
            <Text size="xs" c="dimmed">
              {work.description}
            </Text>
          ) : null}
          {/* A painting is not sent to Mint (src/features/object-models/lib/flat-artwork.ts): say what to expect. */}
          {work.flat ? (
            <Text size="xs">
              {t('Its model is built from this picture, at its real size, to hang on a wall.')}
            </Text>
          ) : null}
          <Anchor href={wikidataUrl(work.id)} target="_blank" rel="noreferrer" size="xs">
            {t('View on Wikidata')}
          </Anchor>
        </Stack>
      </Group>
    </Paper>
  )
}
