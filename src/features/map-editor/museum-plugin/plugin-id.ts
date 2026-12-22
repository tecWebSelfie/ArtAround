/**
 * Id of the museum plugin (`./index.ts`) in a map's `installedPlugins`. Apart
 * from the plugin itself, so the server's checks can read it without the
 * plugin's components.
 */
export const MUSEUM_PLUGIN_ID = 'artaround:museum-plugin'

/** A map's plugin list with the museum plugin in it. */
export function withMuseumPlugin(installed: readonly string[] = []): string[] {
  return installed.includes(MUSEUM_PLUGIN_ID) ? [...installed] : [...installed, MUSEUM_PLUGIN_ID]
}
