// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { useScene } from '@pascal-app/core'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MuseumFloorplan } from '@/features/map-editor/components/MuseumFloorplan'

/**
 * The visitor's layer of the 2D plan (`MuseumFloorplan`'s `PlanLayer`: the
 * works' photos, the route ahead, the visitor), appended to Pascal's plan
 * SVG. Regression: switching the map 3D → 2D → 3D → 2D drew a bare plan,
 * with no visitor, route or works. With the map already loaded the plan and
 * its frame mounted in one commit, and the layer's layout effect ran before
 * the frame's ref was attached, so it never looked for the plan to join.
 */

// Pascal's plan, reduced to the SVG the layer joins.
vi.mock('@pascal-app/viewer/ui', () => ({
  FloorplanPreview: () =>
    createElement('svg', { 'data-floorplan-preview': '' }, createElement('g', { id: 'scene' })),
}))

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

afterEach(cleanup)

const plan = () => (
  <MantineProvider>
    <MuseumFloorplan position={[1, 0, 1]} path={null} catalog={[]} roots={['site']} />
  </MantineProvider>
)
const layerAttached = (container: HTMLElement) =>
  Boolean(container.querySelector('#scene > g > g[pointer-events="none"]'))

describe('the 2D plan’s visitor layer', () => {
  it('joins the plan each time the plan is shown, not only the first', async () => {
    // The map is loaded: the plan doesn't wait behind its loader.
    useScene.setState({ rootNodeIds: ['site'] } as never)
    const first = render(plan())
    await waitFor(() => expect(layerAttached(first.container)).toBe(true))
    first.unmount()
    // Back to 3D and to 2D again: Pascal's plan module is loaded by now.
    const again = render(plan())
    await waitFor(() => expect(layerAttached(again.container)).toBe(true))
  })
})
