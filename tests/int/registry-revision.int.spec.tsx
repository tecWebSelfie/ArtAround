// @vitest-environment jsdom
import { sceneRegistry } from '@pascal-app/core'
import { act, renderHook } from '@testing-library/react'
import { BoxGeometry, Group, Mesh } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRegistryRevision } from '@/features/tour-navigation/hooks/use-registry-revision'

/**
 * The museum map resolves its route again once a late scene object
 * registers (`useRegistryRevision`). Regression: an entrance marker whose
 * renderer loaded after the scene was ready never became the route's start,
 * so the map kept asking "Where are you starting from?" for the entrance
 * already in the URL, mostly when it opened on the 2D plan.
 */
describe('useRegistryRevision', () => {
  afterEach(() => {
    sceneRegistry.nodes.delete('exitEntrance_late')
    vi.useRealTimers()
  })

  it('moves when an object registers while watching, and only then', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ watching }) => useRegistryRevision(watching), {
      initialProps: { watching: true },
    })
    const before = result.current
    // The entrance's renderer arrives after the map was ready.
    act(() => {
      sceneRegistry.nodes.set('exitEntrance_late', new Group())
      vi.advanceTimersByTime(300)
    })
    expect(result.current).not.toBe(before)
    // Not watching (the route has its ends): no more polling.
    rerender({ watching: false })
    const settled = result.current
    act(() => {
      sceneRegistry.nodes.delete('exitEntrance_late')
      vi.advanceTimersByTime(300)
    })
    expect(result.current).toBe(settled)
  })

  // Regression: under load a work registered first and got its mesh a frame
  // or more later. Nothing registered after that, so the map went on asking
  // "Where are you starting from?" with that work in the URL, for good.
  it('moves when a registered object gets its shape', () => {
    vi.useFakeTimers()
    const late = new Group()
    sceneRegistry.nodes.set('exitEntrance_late', late)
    const { result } = renderHook(() => useRegistryRevision(true))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    const empty = result.current
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(result.current).toBe(empty)
    act(() => {
      late.add(new Mesh(new BoxGeometry(1, 1, 1)))
      vi.advanceTimersByTime(300)
    })
    expect(result.current).not.toBe(empty)
  })
})
