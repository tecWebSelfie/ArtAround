// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ParsedBuildJson } from '@pascal-app/core'
import { useEditedMuseum } from '@/features/map-editor/hooks/use-edited-museum'
import { saveSceneOnExit, untilClosed } from '@/features/map-editor/lib/save-scene'

vi.mock('@/payload-sdk', () => ({
  payloadSdk: { update: vi.fn(async () => ({})), findByID: vi.fn(async () => ({ id: 'm1' })) },
}))
vi.mock('@/features/map/lib/utils', () => ({ sceneMounted: vi.fn() }))
afterEach(cleanup)

const map = (name: string) =>
  ({ nodes: { [name]: {} }, rootNodeIds: [] }) as never as ParsedBuildJson

/**
 * Regression: a save still waiting for the 3D scene when the editor closed
 * was sent after the closing one, and put the older map back.
 */
it('drops a waiting save once the editor sent its last one', async () => {
  const scene = Promise.withResolvers<void>()
  const waiting = untilClosed(() => scene.promise)
  await saveSceneOnExit('m1', map('new'))
  scene.resolve()
  expect(await waiting).toBe(false)
  // The next visit to the editor saves as usual.
  expect(await untilClosed(async () => {})).toBe(true)
})

/**
 * Regression: back in the editor within a minute with the browser's
 * Back/Forward, it opened on the map of the first visit; the next save then
 * deleted what had been drawn since.
 */
it.each(['before', 'after'])('reopens on the map saved %s it closed', async (when) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
  client.setQueryData(['museum', 'm1'], { id: 'm1', name: 'Pinacoteca', map: map('old') })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const first = renderHook(() => useEditedMuseum('m1'), { wrapper })
  const { rememberMap } = first.result.current
  if (when === 'before') rememberMap(map('new'))
  // Not while open: a new map object would make Pascal reload the scene.
  expect(first.result.current.data?.map).toEqual(map('old'))
  first.unmount()
  if (when === 'after') rememberMap(map('new'))
  const second = renderHook(() => useEditedMuseum('m1'), { wrapper })
  expect(second.result.current.data).toEqual({ id: 'm1', name: 'Pinacoteca', map: map('new') })
})
