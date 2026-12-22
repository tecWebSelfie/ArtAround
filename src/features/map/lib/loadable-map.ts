import {
  nestMarkersInLevel,
  type MapLike,
} from '@/features/map-editor/museum-plugin/marker-hierarchy'
import { withMuseumPlugin } from '@/features/map-editor/museum-plugin/plugin-id'
import { rebaseAssetUrls } from '@/features/object-models/lib/object-assets'

/**
 * A stored museum map repaired for loading in the browser, by the viewer and
 * the editor alike: legacy root markers nested under the ground level (Pascal
 * drops them otherwise) and asset URLs saved with the fallback origin pointed
 * at the site's public origin (the one new assets get, `absolute()` in
 * object-assets.ts), else this page's. The museum plugin is always switched on:
 * maps of museums created from scratch were stored without it, and Pascal then
 * neither draws the markers nor arms their tools. Never mutates the stored map.
 */
export function loadableMap<T extends MapLike & { installedPlugins?: string[] }>(
  map: T,
): T & { installedPlugins: string[] } {
  const origin = process.env.NEXT_PUBLIC_PAYLOAD_URL || window.location.origin
  return {
    ...rebaseAssetUrls(nestMarkersInLevel(map), new URL(origin).origin),
    installedPlugins: withMuseumPlugin(map.installedPlugins),
  }
}
