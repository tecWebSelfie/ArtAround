// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ParsedBuildJson } from '@pascal-app/core'
import { useEditedMuseum } from '@/features/map-editor/hooks/use-edited-museum'
import { mapSaver, saveSceneOnExit } from '@/features/map-editor/lib/save-scene'

const update = vi.hoisted(() => vi.fn(async (_options: { data: object }) => ({})))
vi.mock('@/payload-sdk', () => ({
  payloadSdk: { update, findByID: vi.fn(async () => ({ id: 'm1' })) },
}))
const { sceneMounted } = vi.hoisted(() => ({ sceneMounted: vi.fn(async () => true) }))
vi.mock('@/features/map/lib/utils', () => ({ sceneMounted }))
afterEach(cleanup)

const map = (name: string) =>
  ({ nodes: { [name]: {} }, rootNodeIds: [] }) as never as ParsedBuildJson

const FLOOR = {
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 0, 1]),
  indices: Uint32Array.from([0, 1, 2]),
}
const NOTHING = { positions: new Float32Array(), indices: new Uint32Array() }

/** The save of an open editor; `scene` false: it has no 3D scene to read. */
const saver = ({
  scene = (): boolean => true,
  isOpen = (): boolean => true,
  onGeometrySent = vi.fn(),
} = {}) =>
  mapSaver(
    {
      museumId: 'm1',
      isOpen,
      loaded: () => undefined,
      drawHiddenFrame: () => (scene() ? () => {} : null),
      geometry: () => (scene() ? FLOOR : NOTHING),
      storedKey: () => 'stored',
      onGeometrySent,
    },
    20,
  )

/** What reached the server, in order. */
const sent = () => update.mock.calls.map(([{ data }]) => data)
beforeEach(() => {
  update.mockClear()
  sceneMounted.mockReset().mockImplementation(async () => true)
})

it('sends the map with its walkable floors when the scene is built', async () => {
  const onGeometrySent = vi.fn()
  const save = saver({ onGeometrySent })
  await save(map('a'))
  await save(map('b'))
  expect(sent()).toEqual([{ map: map('a'), navGeometry: expect.anything() }, { map: map('b') }])
  expect(onGeometrySent).toHaveBeenCalledOnce()
})

/** A build that failed is queued again only by triangles sent anew. */
it('sends the same floors again once their build turned slow', async () => {
  const save = saver()
  await save(map('a'))
  save.resendGeometry()
  await save(map('b'))
  await save(map('c'))
  expect(sent()).toEqual([
    { map: map('a'), navGeometry: expect.anything() },
    { map: map('b'), navGeometry: expect.anything() },
    { map: map('c') },
  ])
})

/**
 * Regression: with the editor opened on the 2D plan there was no 3D scene to
 * read. Each save took a minute, then sent no floors at all, and the
 * visitors' routes were gone.
 */
it('saves the map at once without a 3D scene, and its floors only once it exists', async () => {
  let scene = false
  const mounted = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()]
  sceneMounted.mockReturnValueOnce(mounted[0]!.promise).mockReturnValueOnce(mounted[1]!.promise)
  await saver({ scene: () => scene })(map('a'))
  expect(sent()).toEqual([{ map: map('a') }])
  // A minute later, still nothing to read.
  mounted[0]!.resolve(false)
  await vi.waitFor(() => expect(sceneMounted).toHaveBeenCalledTimes(2))
  expect(sent()).toHaveLength(1)
  // The 3D view is opened.
  scene = true
  mounted[1]!.resolve(true)
  await vi.waitFor(() => expect(sent()).toHaveLength(2))
  expect(sent()[1]).toEqual({ navGeometry: expect.anything() })
})

it('reads no scene after the editor closed', async () => {
  let open = true
  const mounted = Promise.withResolvers<boolean>()
  sceneMounted.mockReturnValueOnce(mounted.promise)
  await saver({ isOpen: () => open })(map('a'))
  open = false
  mounted.resolve(true)
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(sent()).toEqual([{ map: map('a') }])
})

/**
 * Regression: a save still waiting for the 3D scene when the editor closed
 * was sent after the closing one, and put the older map back.
 */
it('drops a waiting save once the editor sent its last one', async () => {
  const scene = Promise.withResolvers<boolean>()
  sceneMounted.mockReturnValueOnce(scene.promise)
  const waiting = saver()(map('old'))
  await saveSceneOnExit('m1', map('new'))
  scene.resolve(true)
  await waiting
  expect(sent()).toEqual([{ map: map('new') }])
  // The next visit to the editor saves as usual.
  await saver()(map('newer'))
  expect(sent()).toHaveLength(2)
})

/**
 * Regression: the closing save overlapped the one still uploading, which could
 * finish last and put the older map back; one queued behind it did so for sure.
 */
it('leaves the closing map last when an older save is still uploading', async () => {
  const uploading = Promise.withResolvers<object>()
  update.mockReturnValueOnce(uploading.promise as Promise<object>)
  const save = saver()
  const saves = [save(map('uploading'))]
  await vi.waitFor(() => expect(sent()).toHaveLength(1))
  saves.push(save(map('queued')))
  await new Promise((resolve) => setTimeout(resolve, 5))
  const closing = saveSceneOnExit('m1', map('last'))
  // At once: the page may be closing.
  await vi.waitFor(() => expect(sent()[1]).toEqual({ map: map('last') }))
  uploading.resolve({})
  await Promise.all([...saves, closing])
  expect(sent().slice(1)).toEqual([{ map: map('last') }, { map: map('last') }])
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
