// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { useScene } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { afterEach, expect, it, vi } from 'vitest'
import { useOnShownFloor } from '@/features/map-editor/museum-plugin/use-on-shown-floor'

// Pascal's viewer package only loads in a bundler: its store's two fields that count here.
vi.mock('@pascal-app/viewer', async () => {
  const { create } = await import('zustand')
  return {
    useViewer: create(() => ({
      hideLevelsAboveSelection: false,
      selection: { levelId: null as string | null },
    })),
  }
})

/**
 * Regression: on the visitors' 3D map the icons of the ground floor's info
 * point, shop and entrance floated over the first floor, where there are none.
 */
const nodes = {
  building: { id: 'building', type: 'building', parentId: null, children: ['ground', 'first'] },
  ground: { id: 'ground', type: 'level', parentId: 'building', level: 0, children: ['shop'] },
  first: { id: 'first', type: 'level', parentId: 'building', level: 1, children: [] },
  shop: { id: 'shop', type: 'museum:service', parentId: 'ground' },
}

const show = (levelId: string | null, hideLevelsAboveSelection: boolean) =>
  act(() => {
    useViewer.setState({ hideLevelsAboveSelection, selection: { levelId } as never })
  })

afterEach(() => show(null, false))

it("draws a marker's icon only while the map shows its floor", () => {
  act(() => useScene.setState({ nodes: nodes as never }))
  const { result } = renderHook(() => useOnShownFloor('shop'))
  expect(result.current).toBe(true)
  show('first', true)
  expect(result.current).toBe(false)
  show('ground', true)
  expect(result.current).toBe(true)
  // The editor selects a level without hiding the others: every icon stays.
  show('first', false)
  expect(result.current).toBe(true)
})
