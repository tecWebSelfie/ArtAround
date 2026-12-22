/**
 * Pascal's built-in plugin with the museum's own inspector panels: Pascal's
 * door and wall panels are made for designing a building (assemblies,
 * hardware, trim), so the map editor shows short ones with what a museum map
 * needs. Only `parametrics.customPanel` changes: every rule of the kind
 * (geometry, tools, deletion) and every stored field stay Pascal's.
 *
 * Applied by `MapEditor` before the plugin is loaded: the registry can't
 * change a kind afterwards.
 */
import { type AnyNode, type AnyNodeDefinition, type Plugin, useScene } from '@pascal-app/core'
import { type ComponentType, lazy } from 'react'

type Panel = ComponentType<{ node: AnyNode }>
type PanelLoader = () => Promise<{ default: Panel }>

const MUSEUM_PANELS: Record<
  string,
  {
    load: PanelLoader
    /** Elements outside the short panel's model keep Pascal's, so none is left without controls. */
    covers: (node: AnyNode, host: AnyNode | undefined) => boolean
  }
> = {
  door: {
    load: () =>
      import('@/features/map-editor/components/DoorPanel').then((module) => ({
        default: module.DoorPanel as Panel,
      })),
    // Not garage doors, doors built from a script, nor doors in a curtain
    // wall, whose size follows the wall's frame.
    covers: (node, host) =>
      node.type === 'door' &&
      !node.source &&
      !node.doorType.startsWith('garage-') &&
      !(host?.type === 'wall' && host.wallType === 'curtain'),
  },
  wall: {
    load: () =>
      import('@/features/map-editor/components/WallPanel').then((module) => ({
        default: module.WallPanel as Panel,
      })),
    // Curtain walls and railings have controls of their own.
    covers: (node) => node.type === 'wall' && (node.wallType ?? 'standard') === 'standard',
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
        const host = useScene((state) =>
          node.parentId ? state.nodes[node.parentId as AnyNode['id']] : undefined,
        )
        // Keyed: another element of the same kind starts from its own values.
        return museum?.covers(node, host) ? (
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
