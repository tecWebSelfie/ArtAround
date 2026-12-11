/**
 * The visitor's map loads Pascal's render-only built-in plugin and the map
 * editor the full one (src/features/map-editor/lib/plugins.ts). Pascal's registry takes
 * each node kind once in production, so the two flavors must never both be
 * loaded in one page: the editor after the viewer starts the page over, the
 * viewer after the editor reuses the editor's superset.
 */
import type { Plugin } from '@pascal-app/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadPlugin = vi.fn(async (_plugin: { id: string }) => {})
vi.mock('@pascal-app/core', () => ({ loadPlugin }))
vi.mock('@pascal-app/nodes/render', () => ({ renderPlugin: { id: 'render' } }))
vi.mock('@/features/map-editor/museum-plugin', () => ({ museumPlugin: { id: 'museum' } }))

const builtinPlugin: Plugin = { id: 'builtin', apiVersion: 1 }
const reload = vi.fn()

/** A fresh copy of the loader: its once-per-page state lives in the module. */
async function freshLoader() {
  vi.resetModules()
  return import('@/features/map-editor/lib/plugins')
}

describe('museum plugin flavors', () => {
  beforeEach(() => vi.stubGlobal('window', { location: { reload } }))
  afterEach(() => {
    vi.unstubAllGlobals()
    loadPlugin.mockClear()
    reload.mockClear()
  })

  it('loads the render flavor for the viewer once, however often it asks', async () => {
    const { loadMuseumViewerPlugins } = await freshLoader()
    await loadMuseumViewerPlugins()
    await loadMuseumViewerPlugins()
    expect(loadPlugin.mock.calls.map(([plugin]) => plugin.id)).toEqual(['render', 'museum'])
  })

  it('reuses the editor flavor when the viewer comes after the editor', async () => {
    const { loadMuseumEditorPlugins, loadMuseumViewerPlugins } = await freshLoader()
    await loadMuseumEditorPlugins(builtinPlugin)
    await loadMuseumViewerPlugins()
    expect(loadPlugin.mock.calls.map(([plugin]) => plugin.id)).toEqual(['builtin', 'museum'])
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads the page instead of loading a second built-in plugin for the editor', async () => {
    const { loadMuseumEditorPlugins, loadMuseumViewerPlugins } = await freshLoader()
    await loadMuseumViewerPlugins()
    void loadMuseumEditorPlugins(builtinPlugin)
    expect(reload).toHaveBeenCalledOnce()
    expect(loadPlugin.mock.calls.map(([plugin]) => plugin.id)).toEqual(['render', 'museum'])
  })
})
