'use client'

/**
 * Map editor "Objects" panel: create, search and pick objects to place, plus
 * `useObjectGeneration`, the hook that opens the generation modal. Mounted by
 * `MapEditor` in place of Pascal's own items panel.
 */

import { objectLibraryOptions } from '@/features/object-models/lib/model-generation-client'
import { museumPickerHref } from '@/features/museums/lib/museum-picker'
import {
  canSteerObject,
  useEditorMuseum,
  useEditorViewer,
} from '@/features/map-editor/lib/editor-viewer'
import { objectAsset, placeableObjectAsset } from '@/features/object-models/lib/object-assets'
import type { Object as MuseumObject } from '@/payload-types'
import type { AssetInput } from '@pascal-app/core'
import {
  ActionIcon,
  Button,
  Image,
  Pagination,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useModals } from '@mantine/modals'
import { Library, Plus, RefreshCw, Search, Sparkles } from 'lucide-react'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useParams } from 'next/navigation'
import { activateCatalogItem, useEditor } from '@pascal-app/editor'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ObjectModelGeneration } from './ObjectModelGeneration'

/**
 * Opens the new-object / generate-model modal; "Position" puts the result in
 * hand. Shared by the catalog panel and the editor's `?create=1` arrival from
 * the objects search (`src/features/museums/lib/museum-picker.ts`).
 */
export function useObjectGeneration() {
  const { t } = useTranslation('map-editor')
  const modals = useModals()
  const viewer = useEditorViewer()
  // `regenerate` opens straight on the form that replaces the saved model.
  return function openGeneration(object?: MuseumObject, { regenerate = false } = {}) {
    const modalId = modals.openModal({
      title: object?.name ?? t('Create a new object'),
      size: 'lg',
      closeButtonProps: { 'aria-label': t('Close') },
      children: (
        // Modals render under the app-level ModalsProvider, outside the
        // editor's context tree, so the viewer is passed explicitly.
        <ObjectModelGeneration
          viewer={viewer}
          object={object}
          regenerate={regenerate}
          onPosition={(asset) => {
            modals.closeModal(modalId)
            activateCatalogItem(asset)
          }}
        />
      ),
    })
  }
}

/**
 * The editor's "Objects" panel: create or browse objects, search them, list
 * the ones still without a Mint model, and pick one to place. Our own grid
 * rather than Pascal's `ItemsPanel`: that panel always shows a category row
 * (a two-letter "OB"/"OG" tile for our single category) and Library /
 * Community / Mine chips that mean nothing here, and has no prop to drop them.
 * Picking a tile is still Pascal's flow (`activateCatalogItem`).
 */
export function ObjectCatalogPanel() {
  const { t } = useTranslation('map-editor')
  const openGeneration = useObjectGeneration()
  const { lng } = useParams<{ lng: string }>()
  const museumId = useEditorMuseum()
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, 300)
  const [page, setPage] = useState(1)
  const library = useQuery(objectLibraryOptions(debouncedSearch, page))
  const selectedId = useEditor((state) => state.selectedItem?.id)
  const objects = library.data?.docs ?? []
  // Every object is placeable: without a Mint model (failed, pending or never
  // generated) it is placed as the default info standee, and the model swaps in
  // on a later map save once it exists (see `object-assets.ts`).
  const viewer = useEditorViewer()
  const tiles = objects.map((object) => ({
    asset: placeableObjectAsset(object),
    // Its managers may replace a generated model (never a hand-uploaded one).
    regenerate:
      objectAsset(object) &&
      canSteerObject(viewer, object.createdBy) &&
      !(typeof object.model === 'object' && object.model?.userGenerated)
        ? () => openGeneration(object, { regenerate: true })
        : undefined,
  }))
  // Objects still on the default model also stay listed with a Generate action.
  const missing = objects.filter((object) => !objectAsset(object))
  return (
    // The editor's panel header already names the tab, so no heading here.
    <section className="flex h-full min-h-0 flex-col" aria-label={t('Object catalog')}>
      <Stack gap="xs" p="sm" className="shrink-0">
        {/* One full-width row each: the labels never clip in a narrow sidebar. */}
        <Button
          fullWidth
          variant="default"
          leftSection={<Plus size={16} aria-hidden />}
          onClick={() => openGeneration()}
          type="button"
        >
          {t('Create a new object')}
        </Button>
        {/* The full-page catalog (filters, descriptions, "On show"): picking
            an object there comes back here with it in hand. */}
        {museumId && (
          <Button
            fullWidth
            variant="subtle"
            color="gray"
            component={ProgressLink}
            href={museumPickerHref(lng, museumId) as Route}
            leftSection={<Library size={16} aria-hidden />}
          >
            {t('Browse the catalog')}
          </Button>
        )}
        <TextInput
          aria-label={t('Search objects')}
          placeholder={t('Search objects')}
          leftSection={<Search size={14} aria-hidden />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value)
            setPage(1)
          }}
        />
      </Stack>
      {library.isError ? (
        <Text role="alert" size="sm" px="sm" pb="sm">
          {t('Could not load objects.')}{' '}
          <Button size="xs" variant="default" onClick={() => library.refetch()} type="button">
            {t('Retry')}
          </Button>
        </Text>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto border-(--mantine-color-default-border) border-t">
        {missing.length > 0 ? (
          // Open while short; a long list starts folded so the tiles below stay in reach.
          <details
            className="border-(--mantine-color-default-border) border-b p-(--mantine-spacing-sm)"
            open={missing.length <= 5}
          >
            <summary className="cursor-pointer font-semibold text-sm">
              {t('Needs a model')} ({missing.length})
            </summary>
            <ul className="m-0 mt-(--mantine-spacing-xs) list-none p-0">
              {missing.map((object) => (
                <li
                  key={object.id}
                  className="flex items-center justify-between gap-(--mantine-spacing-sm) py-(--mantine-spacing-xs)"
                >
                  <Text size="sm" className="min-w-0 [overflow-wrap:anywhere]">
                    {object.name}
                  </Text>
                  <Button
                    aria-label={t('Generate model for {{name}}', { name: object.name })}
                    size="xs"
                    variant="default"
                    className="shrink-0"
                    leftSection={<Sparkles size={14} aria-hidden />}
                    onClick={() => openGeneration(object)}
                    type="button"
                  >
                    {t('Generate model')}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <ObjectTiles
          tiles={tiles}
          loading={library.isPending}
          failed={library.isError}
          selectedId={selectedId}
          query={debouncedSearch.trim()}
        />
      </div>
      {library.data && library.data.totalPages > 1 ? (
        <nav className="shrink-0 p-(--mantine-spacing-sm)" aria-label={t('Object pages')}>
          <Pagination
            total={library.data.totalPages}
            value={page}
            onChange={setPage}
            size="sm"
            layout="responsive"
            autoContrast
            formatLabel={({ page, totalPages }) =>
              t('Page {{page}} of {{totalPages}}', { page, totalPages })
            }
            getItemProps={(page) => ({ 'aria-label': t('Page {{page}}', { page }) })}
            getControlProps={(control) => ({
              'aria-label': {
                first: t('First page'),
                previous: t('Previous'),
                next: t('Next'),
                last: t('Last page'),
              }[control],
            })}
          />
        </nav>
      ) : null}
    </section>
  )
}

/**
 * The objects to place, as Pascal's own tile look (square thumbnail, name
 * below) in a grid that fits as many columns as the sidebar's width allows.
 */
function ObjectTiles({
  tiles,
  loading,
  failed,
  selectedId,
  query,
}: {
  /** Each object to place, and how to regenerate its model when allowed. */
  tiles: { asset: AssetInput; regenerate?: () => void }[]
  loading: boolean
  failed: boolean
  /** The catalog item in Pascal's hand, if any. */
  selectedId?: string
  /** The search the tiles answer: with one, an empty list is just no match. */
  query: string
}) {
  const { t } = useTranslation('map-editor')
  const { t: tSearch } = useTranslation('search')
  if (loading)
    return (
      <Text role="status" size="sm" c="dimmed" p="sm">
        {t('Loading objects…')}
      </Text>
    )
  if (tiles.length === 0)
    return failed ? null : (
      <Text size="sm" c="dimmed" p="sm">
        {query
          ? tSearch('Nothing matches “{{query}}”.', { query })
          : t('No models ready to position. Create one above.')}
      </Text>
    )
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-(--mantine-spacing-xs) p-(--mantine-spacing-sm)">
      {tiles.map(({ asset, regenerate }) => (
        <li key={asset.id} className="relative">
          <button
            type="button"
            aria-pressed={selectedId === asset.id}
            onClick={() => activateCatalogItem(asset)}
            className="flex w-full cursor-pointer flex-col gap-1.5 rounded-(--mantine-radius-md) border-0 bg-transparent p-1.5 text-start text-(--mantine-color-text) transition-colors hover:bg-(--mantine-color-default-hover) aria-pressed:bg-(--mantine-color-default-hover) aria-pressed:outline-2 aria-pressed:outline-(--mantine-primary-color-filled) focus-visible:outline-2 focus-visible:outline-(--mantine-primary-color-filled)"
          >
            {/* Decorative: the name below already labels the button. */}
            <Image
              alt=""
              src={asset.thumbnail}
              loading="lazy"
              radius="sm"
              fit="cover"
              className="aspect-square w-full bg-(--mantine-color-default)"
            />
            <span className="line-clamp-2 text-xs font-medium">{asset.name}</span>
          </button>
          {/* Beside the tile's button (a button can't hold another), over
              the thumbnail's corner. */}
          {regenerate ? (
            <Tooltip label={t('Regenerate model')}>
              <ActionIcon
                aria-label={t('Regenerate model for {{name}}', { name: asset.name })}
                variant="default"
                // 28px: a comfortable target over the thumbnail's corner.
                size="md"
                className="absolute top-2.5 right-2.5"
                onClick={regenerate}
              >
                <RefreshCw size={16} aria-hidden />
              </ActionIcon>
            </Tooltip>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
