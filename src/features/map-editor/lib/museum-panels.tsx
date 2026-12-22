/**
 * Pascal's built-in plugin with the museum's own inspector panels: Pascal's
 * door, window, wall and stair panels are made for designing a building
 * (assemblies, hardware, trim, code checks), so the map editor shows short ones with what a museum map
 * needs. Only `parametrics.customPanel` changes: every rule of the kind
 * (geometry, tools, deletion) and every stored field stay Pascal's.
 *
 * Applied by `MapEditor` before the plugin is loaded: the registry can't
 * change a kind afterwards.
 */
import { readStairShape } from '@/features/map-editor/lib/stair-shape'
import { type AnyNode, type AnyNodeDefinition, type Plugin, useScene } from '@pascal-app/core'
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
        const covered = useScene((state) => museum?.covers(node, state.nodes))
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
