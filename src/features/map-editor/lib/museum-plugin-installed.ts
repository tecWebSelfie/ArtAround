/**
 * Pascal keeps, in each map, the list of plugins switched on for it, and
 * neither arms the tools nor draws the nodes of a plugin that isn't listed.
 * Our markers (services, entrances, exits) belong to every museum, so the
 * museum plugin is always on, whatever the stored list says: a museum created
 * from scratch starts from an empty one.
 */
import { useScene } from '@pascal-app/core'
import { MUSEUM_PLUGIN_ID, withMuseumPlugin } from '../museum-plugin/plugin-id'

/**
 * Keeps the plugin on while the editor is open. A stored map arrives with it
 * (`loadableMap`); this covers the scene Pascal starts for a museum without a
 * map. Not `explicit`: opening the editor alone must not count as an edit to
 * save. Returns the unsubscribe function.
 */
export function keepMuseumPluginInstalled(): () => void {
  return useScene.subscribe((scene) => {
    // Read-only while a scene loads; no nodes: nothing on screen yet.
    if (scene.readOnly || scene.rootNodeIds.length === 0) return
    if (scene.installedPlugins.includes(MUSEUM_PLUGIN_ID)) return
    scene.setInstalledPlugins(withMuseumPlugin(scene.installedPlugins), { explicit: false })
  })
}
