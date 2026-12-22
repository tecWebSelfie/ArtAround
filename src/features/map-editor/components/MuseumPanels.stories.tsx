import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import {
  type AnyNode,
  type AnyNodeId,
  BlockNode,
  BuildingNode,
  DoorNode,
  ItemNode,
  LevelNode,
  loadPlugin,
  nodeRegistry,
  SlabNode,
  useLiveNodeOverrides,
  useScene,
  WallNode,
  WindowNode,
} from '@pascal-app/core'
import { useInteractionScope } from '@pascal-app/editor'
import { builtinPlugin } from '@pascal-app/nodes'
import { useViewer } from '@pascal-app/viewer'
import { type ComponentType, lazy, Suspense } from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { isDoorOpen } from '@/features/tour-navigation/lib/doors'
import { withMuseumPanels } from '../lib/museum-panels'

/** The panel the registry holds for the selected element, as Pascal's inspector mounts it. */
const RegisteredPanel = lazy(async () => {
  const panels = await Promise.all(
    ['door', 'wall', 'window', 'slab', 'item', 'block'].map(async (kind) => {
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

/** Loads `nodes` as the whole map, with `selected` in the inspector; restores the stores after. */
async function openScene(nodes: AnyNode[], building: BuildingNode, selected: AnyNode) {
  await loadPlugin(withMuseumPanels(builtinPlugin))
  const before = { scene: useScene.getState(), viewer: useViewer.getState() }
  useScene
    .getState()
    .setScene(Object.fromEntries(nodes.map((node) => [node.id, node])), [building.id])
  useScene.setState({ readOnly: false })
  useScene.temporal.getState().clear()
  useViewer.getState().setSelection({
    buildingId: building.id,
    levelId: building.children[0] as LevelNode['id'],
    selectedIds: [selected.id],
  })
  return () => {
    useScene.setState(before.scene)
    useViewer.setState(before.viewer)
  }
}

/** One level with a 6 m wall and a door or a window in it; `select` is the element inspected. */
function scene(
  select: 'door' | 'wall' | 'window',
  {
    door: doorFields = {},
    wall: wallFields = {},
    window: windowFields = {},
    hosted = true,
  }: {
    door?: Partial<DoorNode>
    wall?: Partial<WallNode>
    window?: Partial<WindowNode>
    /** False leaves the wall bare, so it can be curved. */
    hosted?: boolean
  } = {},
) {
  return () => {
    const building = BuildingNode.parse({})
    const level = LevelNode.parse({ parentId: building.id })
    const wall = WallNode.parse({ parentId: level.id, start: [0, 0], end: [6, 0], ...wallFields })
    const host = { parentId: wall.id, wallId: wall.id }
    const opening =
      select === 'window'
        ? WindowNode.parse({ ...host, position: [3, 1.5, 0], ...windowFields })
        : DoorNode.parse({ ...host, position: [3, 1.05, 0], ...doorFields })
    building.children = [level.id]
    level.children = [wall.id]
    wall.children = hosted ? [opening.id] : []
    return openScene(
      [building, level, wall, ...(hosted ? [opening] : [])],
      building,
      select === 'wall' ? wall : opening,
    )
  }
}

/** `node` alone on the ground floor: a slab, a placed object or a block. */
function lone(node: SlabNode | ItemNode | BlockNode) {
  return () => {
    const building = BuildingNode.parse({})
    const level = LevelNode.parse({ parentId: building.id })
    building.children = [level.id]
    level.children = [node.id]
    const placed = { ...node, parentId: level.id }
    return openScene([building, level, placed], building, placed)
  }
}

/** A catalog object as the editor places it (`placeableObjectAsset`). */
const placedObject = (attachTo?: 'wall-side') =>
  ItemNode.parse({
    name: 'Venus',
    scale: [1, 1, 1],
    asset: {
      id: 'object-1',
      category: 'museum-objects',
      name: 'Venus',
      thumbnail: '/icons/item.webp',
      src: '/venus.glb',
      dimensions: [0.6, 1.8, 0.5],
      ...(attachTo && { attachTo }),
    },
  })

const square = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
]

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

/** A window: type and size, and none of Pascal's panes, sill or shutters. */
export const Window: Story = {
  beforeEach: scene('window'),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByText('Sill')).not.toBeInTheDocument()
    await expect(canvas.queryByText('Shutters')).not.toBeInTheDocument()

    await typeValue(canvas, 'Width', '2.4')
    await typeValue(canvas, 'Height', '1.1')
    // It grows around its centre, where it hangs.
    await expect(stored<WindowNode>()).toMatchObject({
      width: 2.4,
      height: 1.1,
      position: [3, 1.5, 0],
    })

    const type = canvas.getByRole('combobox', { name: 'Window type' })
    await userEvent.selectOptions(type, 'casement')
    await expect(stored<WindowNode>().windowType).toBe('casement')
    // A hole keeps the window it had, for when it comes back.
    await userEvent.selectOptions(type, 'opening')
    await expect(stored<WindowNode>().openingKind).toBe('opening')
    await expect(canvas.queryByRole('button', { name: 'Flip side' })).not.toBeInTheDocument()
    await userEvent.selectOptions(type, 'casement')
    await expect(stored<WindowNode>()).toMatchObject({
      openingKind: 'window',
      windowType: 'casement',
      width: 2.4,
    })
  },
}

/** The arch of a shaped window never gets taller than the window. */
export const ArchedWindow: Story = {
  beforeEach: scene('window', { window: { openingShape: 'arch', archHeight: 0.8 } }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await typeValue(canvas, 'Height', '0.5')
    await expect(stored<WindowNode>()).toMatchObject({ height: 0.5, archHeight: 0.5 })
  },
}

/** A window in a curtain wall follows the wall's frame: Pascal's own panel opens instead. */
export const CurtainWallWindowKeepsPascalPanel: Story = {
  beforeEach: scene('window', { wall: { wallType: 'curtain' } }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByRole('combobox', { name: 'Window type' })).not.toBeInTheDocument()
    await expect(canvas.getByText('Window type')).toBeVisible()
  },
}

/** A slab: how high visitors walk and how thick it is, each on its own. */
export const Slab: Story = {
  beforeEach: lone(SlabNode.parse({ polygon: square, elevation: 0.05, thickness: 0.05 })),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByText('Foundation')).not.toBeInTheDocument()
    await typeValue(canvas, 'Thickness', '0.2')
    // Thicker downwards: the floor stays where visitors walk.
    await expect(stored<SlabNode>()).toMatchObject({ thickness: 0.2, elevation: 0.05 })
    await typeValue(canvas, 'Walking height', '-0.45')
    await expect(stored<SlabNode>()).toMatchObject({ thickness: 0.2, elevation: -0.45 })
    await expect(stored<SlabNode>().recessed).toBe(false)
  },
}

/** An opening drawn by hand has controls only in Pascal's panel. */
export const SlabWithOpeningKeepsPascalPanel: Story = {
  beforeEach: lone(
    SlabNode.parse({
      polygon: square,
      holes: [
        [
          [1, 1],
          [2, 1],
          [2, 2],
        ],
      ],
      holeMetadata: [{ source: 'manual' }],
    }),
  ),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByRole('button', { name: 'Edit Walking height' })).toBeNull()
    await expect(canvas.getByText('Holes')).toBeVisible()
  },
}

/** A placed object: its size, keeping its proportions, and which way it faces. */
export const PlacedObject: Story = {
  beforeEach: lone({ ...placedObject(), scale: [1, 2, 1] }),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.getByRole('heading', { name: 'Venus' })).toBeVisible()
    await typeValue(canvas, 'Size', '50')
    await expect(stored<ItemNode>().scale).toEqual([0.5, 1, 0.5])
    await expect(canvas.getByText(/0.3 × 1.8 × 0.25 m/)).toBeVisible()
    await typeValue(canvas, 'Rotation', '170')
    await userEvent.click(canvas.getByRole('button', { name: 'Rotate 45°' }))
    await expect((stored<ItemNode>().rotation[1] * 180) / Math.PI).toBeCloseTo(-145)
  },
}

/** A work hung on a wall faces away from it: there is nothing to turn. */
export const HungObject: Story = {
  beforeEach: lone(placedObject('wall-side')),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.getByRole('button', { name: 'Edit Size' })).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Edit Rotation' })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Rotate 45°' })).not.toBeInTheDocument()
  },
}

/** A block (counter, step, plinth): its height, and Pascal's panel while its faces are edited. */
export const Block: Story = {
  beforeEach: lone(BlockNode.parse({ name: 'Ticket desk', position: [1, 0, 2] })),
  play: async ({ canvas }) => {
    await openPanel(canvas)
    await expect(canvas.queryByText('Slots')).not.toBeInTheDocument()
    await typeValue(canvas, 'Height from the floor', '0.4')
    await expect(stored<BlockNode>().position).toEqual([1, 0.4, 2])

    const scope = useInteractionScope.getState()
    scope.begin({ kind: 'mesh-editing', nodeId: stored<BlockNode>().id } as never)
    await expect(await canvas.findByText('Slots')).toBeVisible()
    scope.endIf(() => true)
    await waitFor(() => expect(canvas.queryByText('Slots')).not.toBeInTheDocument())
  },
}
