// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { ContentEditForm } from '@/features/contents/components/ContentEditForm'
import { useEditedMuseum } from '@/features/map-editor/hooks/use-edited-museum'

/**
 * Regression: coming back to the tab after a minute re-read what an open
 * editor had started from. The map editor reloaded its scene (undo history and
 * unsaved edits gone), or gave way to an error page if the read failed; the
 * content form lost the typed text when signed out meanwhile, and took the
 * other tab's changes for the author's own, writing the old values back.
 */
const { loadContentSource, findByID } = vi.hoisted(() => ({
  loadContentSource: vi.fn(),
  findByID: vi.fn(),
}))
vi.mock('@/features/contents/actions', () => ({ loadContentSource }))
vi.mock('@/payload-sdk', () => ({ payloadSdk: { findByID, update: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
// The fields are a rich-text editor and pickers: only the loaded title matters here.
vi.mock('@/features/contents/components/ContentFields', () => ({
  contentFieldValidators: () => ({}),
  ContentFields: ({ form }: { form: { values: { title: string } } }) => (
    <p>title: {form.values.title}</p>
  ),
}))

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

function show(children: ReactNode) {
  // The app's own defaults (src/app/providers.tsx).
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
  render(
    <MantineProvider>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MantineProvider>,
  )
}

/** The tab left for over a minute, then opened again. */
async function comeBackLater() {
  const later = Date.now() + 61_000
  vi.useFakeTimers({ now: later, toFake: ['Date'] })
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

it('keeps the content form open on what it started from', async () => {
  loadContentSource.mockResolvedValueOnce({ title: 'Saint Cecilia', otherImages: [] })
  loadContentSource.mockResolvedValue(null)
  show(<ContentEditForm id="c1" author={{ name: 'Giulia' }} />)
  await screen.findByText('title: Saint Cecilia')
  await comeBackLater()
  expect(loadContentSource).toHaveBeenCalledOnce()
  expect(screen.queryByText('title: Saint Cecilia')).not.toBeNull()
})

it('keeps the scene of the open map editor', async () => {
  findByID.mockResolvedValue({ id: 'm1', navMeshSource: 'stored' })
  function Museum() {
    return <p>{useEditedMuseum('m1').data?.navMeshSource}</p>
  }
  show(<Museum />)
  await waitFor(() => screen.getByText('stored'))
  await comeBackLater()
  expect(findByID).toHaveBeenCalledOnce()
})
