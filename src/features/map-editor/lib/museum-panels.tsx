/**
 * Pascal's built-in plugin with the museum's own inspector panels: Pascal's
 * are made for designing a building (assemblies, hardware, trim, code checks),
 * so the map editor shows short ones, with what a museum map needs, for the
 * kinds museum maps are made of. Rooms aren't here: the editor opens its own
 * `RoomPanel` for them, whatever the registry says. Only `parametrics.customPanel` changes: every rule of the kind
 * (geometry, tools, deletion) and every stored field stay Pascal's.
 *
 * Applied by `MapEditor` before the plugin is loaded: the registry can't
 * change a kind afterwards.
 */
import { readStairShape } from '@/features/map-editor/lib/stair-shape'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'
import {
  type AnyNode,
  type AnyNodeDefinition,
  isDerivedNode,
  type Plugin,
  useScene,
} from '@pascal-app/core'
import { useInteractionScope } from '@pascal-app/editor'
import { type ComponentType, lazy } from 'react'

type Panel = ComponentType<{ node: AnyNode }>
type PanelLoader = () => Promise<{ default: Panel }>

function isInCurtainWall(node: AnyNode, nodes: Record<string, AnyNode>) {
  const host = node.parentId ? nodes[node.parentId] : undefined
  return host?.type === 'wall' && host.wallType === 'curtain'
}

const MUSEUM_PANELS: Record<
  string,
  {
    load: PanelLoader
    /** Elements outside the short panel's model keep Pascal's, so none is left without controls. */
    covers: (node: AnyNode, nodes: Record<string, AnyNode>) => boolean
  }
> = {
  door: {
    load: () =>
      import('@/features/map-editor/components/DoorPanel').then((module) => ({
        default: module.DoorPanel as Panel,
      })),
    // Not garage doors, doors built from a script, nor doors in a curtain
    // wall, whose size follows the wall's frame.
    covers: (node, nodes) =>
      node.type === 'door' &&
      !node.source &&
      !node.doorType.startsWith('garage-') &&
      !isInCurtainWall(node, nodes),
  },
  wall: {
    load: () =>
      import('@/features/map-editor/components/WallPanel').then((module) => ({
        default: module.WallPanel as Panel,
      })),
    // Curtain walls and railings have controls of their own.
    covers: (node) => node.type === 'wall' && (node.wallType ?? 'standard') === 'standard',
  },
  window: {
    load: () =>
      import('@/features/map-editor/components/WindowPanel').then((module) => ({
        default: module.WindowPanel as Panel,
      })),
    // As for doors; and the two halves of a corner window are edited together.
    covers: (node, nodes) =>
      node.type === 'window' && !node.source && !node.corner && !isInCurtainWall(node, nodes),
  },
  stair: {
    load: () =>
      import('@/features/map-editor/components/StairPanel').then((module) => ({
        default: module.StairPanel as Panel,
      })),
    // Not a stair to a mezzanine or a raised surface instead of a floor, nor a
    // chain of flights of another shape.
    covers: (node, nodes) =>
      node.type === 'stair' &&
      !node.deckSlabId &&
      !node.destinationSurfaceId &&
      readStairShape(node, nodes) !== null,
  },
  slab: {
    load: () =>
      import('@/features/map-editor/components/SlabPanel').then((module) => ({
        default: module.SlabPanel as Panel,
      })),
    // Not the plates Pascal builds from rooms, pools, slabs that follow the
    // terrain or a script, nor one with openings drawn by hand: they need
    // controls of their own.
    covers: (node) =>
      node.type === 'slab' &&
      !node.plateRole &&
      !node.recessed &&
      !node.fillToTerrain &&
      !node.surfaceScript &&
      node.holes.every((_, index) => (node.holeMetadata[index]?.source ?? 'manual') !== 'manual') &&
      !isDerivedNode(node),
  },
  elevator: {
    load: () =>
      import('@/features/map-editor/components/ElevatorPanel').then((module) => ({
        default: module.ElevatorPanel as Panel,
      })),
    covers: (node) => node.type === 'elevator',
  },
  item: {
    load: () =>
      import('@/features/map-editor/components/ObjectPanel').then((module) => ({
        default: module.ObjectPanel as Panel,
      })),
    // Pascal's own furniture and scripted items may have parameters to set.
    covers: (node) => museumObjectId(node) !== null,
  },
  block: {
    load: () =>
      import('@/features/map-editor/components/BlockPanel').then((module) => ({
        default: module.BlockPanel as Panel,
      })),
    covers: (node) => node.type === 'block',
  },
}

/** `plugin` (Pascal's `builtinPlugin`) with the museum panels in place of Pascal's. */
export function withMuseumPanels(plugin: Plugin): Plugin {
  return {
    ...plugin,
    nodes: plugin.nodes?.map((definition) => {
      const museum = MUSEUM_PANELS[definition.kind]
      const { parametrics } = definition
      if (!museum || !parametrics?.customPanel) return definition
      const MuseumPanel = lazy(museum.load)
      const PascalPanel = lazy(parametrics.customPanel as PanelLoader)
      function InspectorPanel({ node }: { node: AnyNode }) {
        // Shaping a block face by face: Pascal's panel lists the faces' colors.
        const isShaping = useInteractionScope((state) => state.scope.kind === 'mesh-editing')
        const covered = useScene((state) => museum?.covers(node, state.nodes)) && !isShaping
        // Keyed: another element of the same kind starts from its own values.
        return covered ? (
          <MuseumPanel key={node.id} node={node} />
        ) : (
          <PascalPanel key={node.id} node={node} />
        )
      }
      return {
        ...definition,
        parametrics: {
          ...parametrics,
          customPanel: () => Promise.resolve({ default: InspectorPanel }),
        },
        // The registry types a kind's node loosely (a plain record).
      } as AnyNodeDefinition
    }),
  }
}
