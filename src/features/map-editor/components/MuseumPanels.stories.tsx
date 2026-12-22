import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import {
  type AnyNode,
  type AnyNodeId,
  BuildingNode,
  DoorNode,
  LevelNode,
  loadPlugin,
  nodeRegistry,
  useLiveNodeOverrides,
  useScene,
  WallNode,
} from '@pascal-app/core'
import { builtinPlugin } from '@pascal-app/nodes'
import { useViewer } from '@pascal-app/viewer'
import { type ComponentType, lazy, Suspense } from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { isDoorOpen } from '@/features/tour-navigation/lib/doors'
import { withMuseumPanels } from '../lib/museum-panels'

/** The panel the registry holds for the selected element, as Pascal's inspector mounts it. */
const RegisteredPanel = lazy(async () => {
  const panels = await Promise.all(
    ['door', 'wall'].map(async (kind) => {
      const load = nodeRegistry.get(kind)?.parametrics?.customPanel
      if (!load) throw new Error(`No panel registered for ${kind}`)
      const panel = (await load()).default as unknown as ComponentType<{ node: AnyNode }>
      return [kind, panel] as const
    }),
  )
  const byKind = Object.fromEntries(panels)
  return {
    default: function SelectedPanel() {
      const node = useScene((state) => {
        const id = useViewer.getState().selection.selectedIds[0]
        return id ? state.nodes[id as AnyNodeId] : undefined
      })
      const Panel = node && byKind[node.type]
      return Panel ? <Panel node={node} /> : null
    },
  }
})

function InspectorPanel() {
  return (
    <Suspense fallback={null}>
      <RegisteredPanel />
    </Suspense>
  )
}

/** One level with a 6 m wall and a door in it; `select` is the element inspected. */
function scene(
  select: 'door' | 'wall',
  {
    door: doorFields = {},
    wall: wallFields = {},
    hosted = true,
  }: {
    door?: Partial<DoorNode>
    wall?: Partial<WallNode>
    /** False leaves the wall bare, so it can be curved. */
    hosted?: boolean
  } = {},
) {
  return async () => {
    await loadPlugin(withMuseumPanels(builtinPlugin))
    const before = { scene: useScene.getState(), viewer: useViewer.getState() }
    const building = BuildingNode.parse({})
    const level = LevelNode.parse({ parentId: building.id })
    const wall = WallNode.parse({ parentId: level.id, start: [0, 0], end: [6, 0], ...wallFields })
    const door = DoorNode.parse({
      parentId: wall.id,
      wallId: wall.id,
      position: [3, 1.05, 0],
      ...doorFields,
    })
    building.children = [level.id]
    level.children = [wall.id]
    wall.children = hosted ? [door.id] : []
    const nodes: AnyNode[] = [building, level, wall, ...(hosted ? [door] : [])]
    useScene
      .getState()
      .setScene(Object.fromEntries(nodes.map((node) => [node.id, node])), [building.id])
    useScene.setState({ readOnly: false })
    useViewer.getState().setSelection({
      buildingId: building.id,
      levelId: level.id,
      selectedIds: [select === 'door' ? door.id : wall.id],
    })
    return () => {
      useScene.setState(before.scene)
      useViewer.setState(before.viewer)
    }
  }
}

const stored = <T extends AnyNode>() =>
  useScene.getState().nodes[useViewer.getState().selection.selectedIds[0] as AnyNodeId] as T

type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas']

/** Pascal remembers whether the panel is open: open it if this browser had it closed. */
async function openPanel(canvas: Canvas) {
  await canvas.findByRole('heading', undefined, { timeout: 15_000 })
  const expand = canvas.queryByRole('button', { name: 'Expand panel' })
  if (expand) await userEvent.click(expand)
}

/** Types a value in one of Pascal's sliders: its readout is a button until it is clicked. */
async function typeValue(canvas: Canvas, label: string, value: string) {
  await userEvent.click(canvas.getByRole('button', { name: `Edit ${label}` }))
  const input = canvas.getByRole('textbox', { name: label })
  await userEvent.clear(input)
  await userEvent.type(input, `${value}{Enter}`)
}

const meta = {
  title: 'Museum Map/Inspector Panels',
  component: InspectorPanel,
  decorators: [
    (Story) => (
      <div style={{ height: 700, position: 'relative' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof InspectorPanel>
export default meta
type Story = StoryObj<typeof meta>

/** A single door: size, hinges, direction and how far it is open, and none of Pascal's hardware. */
export const Door: Story = {
  beforeEach: scene('door'),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByText('Hardware')).not.toBeInTheDocument()
    await expect(canvas.queryByText('Segments')).not.toBeInTheDocument()

    await typeValue(canvas, 'Width', '1.2')
    await expect(stored<DoorNode>().width).toBeCloseTo(1.2)
    // A taller door still stands on the floor.
    await typeValue(canvas, 'Height', '2.4')
    await expect(stored<DoorNode>()).toMatchObject({ height: 2.4, position: [3, 1.2, 0] })

    await userEvent.click(canvas.getByRole('button', { name: 'Right' }))
    await expect(stored<DoorNode>()).toMatchObject({ hingesSide: 'right', handleSide: 'left' })
    await userEvent.click(canvas.getByRole('button', { name: 'Outward' }))
    await expect(stored<DoorNode>().swingDirection).toBe('outward')

    // What visitors' routes read (`isDoorOpen`).
    await expect(isDoorOpen(stored<DoorNode>())).toBe(false)
    await typeValue(canvas, 'How far open', '90')
    await expect(isDoorOpen(stored<DoorNode>())).toBe(true)
  },
}

/** A passage has no leaf, so nothing to open; giving it a door back keeps its size. */
export const Passage: Story = {
  beforeEach: scene('door', { door: { openingKind: 'opening', width: 4 } }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(
      canvas.queryByRole('button', { name: 'Edit How far open' }),
    ).not.toBeInTheDocument()
    const type = canvas.getByRole('combobox', { name: 'Door type' })
    await expect(type).toHaveValue('opening')
    await userEvent.selectOptions(type, 'hinged')
    await expect(stored<DoorNode>()).toMatchObject({ openingKind: 'door', width: 4 })
  },
}

/** Sliding doors open by a share, not an angle, to one side. */
export const SlidingDoor: Story = {
  beforeEach: scene('door'),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Door type' }), 'sliding')
    await expect(canvas.getByRole('group', { name: 'Slides to' })).toBeVisible()
    await expect(canvas.queryByRole('group', { name: 'Hinges' })).not.toBeInTheDocument()
    await typeValue(canvas, 'How far open', '100')
    await expect(stored<DoorNode>().operationState).toBe(1)
    await expect(isDoorOpen(stored<DoorNode>())).toBe(true)
  },
}

/** Deleting from the panel removes the door and closes the panel. */
export const DeletedDoor: Story = {
  beforeEach: scene('door'),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    const { id } = stored<DoorNode>()
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }))
    await expect(useScene.getState().nodes[id]).toBeUndefined()
    await expect(useViewer.getState().selection.selectedIds).toEqual([])
  },
}

/** A garage door is outside the short panel: Pascal's own opens instead. */
export const GarageDoorKeepsPascalPanel: Story = {
  beforeEach: scene('door', { door: { doorCategory: 'garage', doorType: 'garage-rollup' } }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByRole('combobox', { name: 'Door type' })).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Roll-up' })).toBeVisible()
  },
}

/** A bare wall: length, thickness, curve, and a height of its own or the floor's. */
export const Wall: Story = {
  beforeEach: scene('wall', { hosted: false }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByText('Assembly')).not.toBeInTheDocument()
    await expect(canvas.queryByText('Skirting')).not.toBeInTheDocument()

    await typeValue(canvas, 'Length', '4.5')
    await expect(stored<WallNode>()).toMatchObject({ start: [0, 0], end: [4.5, 0] })
    await typeValue(canvas, 'Thickness', '0.3')
    await expect(stored<WallNode>().thickness).toBeCloseTo(0.3)
    await typeValue(canvas, 'Curve', '0.5')
    await expect(stored<WallNode>().curveOffset).toBeCloseTo(0.5)

    // Custom starts from the drawn height; back to the floor's stores none.
    await userEvent.click(canvas.getByRole('button', { name: 'Custom' }))
    await expect(stored<WallNode>().height).toBeGreaterThan(1)
    await typeValue(canvas, 'Custom height', '3.2')
    await expect(stored<WallNode>().height).toBeCloseTo(3.2)
    await userEvent.click(canvas.getByRole('button', { name: 'Same as the floor' }))
    await expect(stored<WallNode>().height).toBeUndefined()
  },
}

/** Escape drops what was being typed: the map and the stored wall stay as they were. */
export const WallEditCancelled: Story = {
  beforeEach: scene('wall'),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    // A wall with a door in it can't be curved.
    await expect(canvas.queryByRole('button', { name: 'Edit Curve' })).not.toBeInTheDocument()
    const { id } = stored<WallNode>()
    await userEvent.click(canvas.getByRole('button', { name: 'Edit Length' }))
    const input = canvas.getByRole('textbox', { name: 'Length' })
    await userEvent.clear(input)
    await userEvent.type(input, '9')
    await expect(useLiveNodeOverrides.getState().get(id)).toMatchObject({ end: [9, 0] })
    await userEvent.type(input, '{Escape}')
    await waitFor(() => expect(useLiveNodeOverrides.getState().get(id)?.end).toBeUndefined())
    await expect(stored<WallNode>().end).toEqual([6, 0])
  },
}
