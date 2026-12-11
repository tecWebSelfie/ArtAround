/**
 * Loads the Pascal plugins the museum map needs (the built-in node kinds, then
 * our service and exit markers) exactly once per page.
 *
 * Pascal's node registry is a module singleton and, outside its dev mode,
 * `loadPlugin` throws "duplicate node kind" for a plugin loaded twice. The
 * map viewer reloads its scene whenever it gets a new `map` object (every
 * server refresh of the navigation layout hands it one) and the map editor
 * shares the same registry, so each of them calling `loadPlugin` on its own
 * blanked the map in production builds after the first refresh. Every map
 * surface awaits one shared promise instead.
 *
 * The built-in kinds come in two flavors (Pascal: "load exactly one built-in
 * plugin"): `renderPlugin` draws them, `builtinPlugin` adds the editor's
 * tools and panels, which pull in `@pascal-app/editor`. Visitors only need the
 * first: it keeps ~1 MB gzip of editor code out of the navigation page. The
 * editor passes `builtinPlugin` in itself, so this module never imports it.
 */
import { loadPlugin, type Plugin } from '@pascal-app/core'
import { renderPlugin } from '@pascal-app/nodes/render'
import { museumPlugin } from '../museum-plugin'

type Flavor = 'render' | 'editor'
let loaded: { flavor: Flavor; promise: Promise<void> } | undefined

function load(flavor: Flavor, builtin: Plugin): Promise<void> {
  // The editor's flavor is a superset: a viewer after the editor reuses it.
  if (loaded && (loaded.flavor === flavor || loaded.flavor === 'editor')) return loaded.promise
  if (loaded) {
    // The viewer loaded the render flavor and the visitor then reached the
    // editor without a page load (a client-side navigation). The registry
    // can't swap a kind's definition in production, so start the page over:
    // the fresh document loads the editor's flavor first.
    window.location.reload()
    return new Promise(() => {})
  }
  // Sequential: the museum plugin's kinds build on the built-in ones. A failed
  // load stays rejected (the registry may be half filled): the map surfaces
  // ask the visitor to reload the page.
  loaded = { flavor, promise: loadPlugin(builtin).then(() => loadPlugin(museumPlugin)) }
  return loaded.promise
}

/** For map surfaces that only draw the museum (the visitor's map). */
export function loadMuseumViewerPlugins(): Promise<void> {
  return load('render', renderPlugin)
}

/** For the map editor, with `builtinPlugin` from `@pascal-app/nodes`. */
export function loadMuseumEditorPlugins(builtinPlugin: Plugin): Promise<void> {
  return load('editor', builtinPlugin)
}
