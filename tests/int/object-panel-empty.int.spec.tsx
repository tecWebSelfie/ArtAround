// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ObjectCatalogPanel } from '@/features/object-models/components/ObjectCatalogPanel'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values: Record<string, string> = {}) =>
      key.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? ''),
  }),
}))
vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'en' }) }))
vi.mock('@pascal-app/editor', () => ({ activateCatalogItem() {}, useEditor: () => undefined }))
vi.mock('@mantine/modals', () => ({ useModals: () => ({}) }))
vi.mock('@/features/object-models/components/ObjectModelGeneration', () => ({
  ObjectModelGeneration: () => null,
}))
vi.mock('@/features/object-models/lib/model-generation-client', () => ({
  objectLibraryOptions: (search: string, page: number) => ({
    queryKey: [search, page],
    queryFn: () => ({ docs: [], totalPages: 1 }),
  }),
}))
vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
}))
afterEach(cleanup)

/**
 * Regression: a search with no match in the map editor's Objects panel said
 * that there was no object at all, and to create one.
 */
it('tells a search without matches from an empty catalog', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <ObjectCatalogPanel />
      </MantineProvider>
    </QueryClientProvider>,
  )
  await screen.findByText('No models ready to position. Create one above.')
  fireEvent.change(screen.getByLabelText('Search objects'), { target: { value: 'qzx' } })
  await screen.findByText('Nothing matches “qzx”.')
})
