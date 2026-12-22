// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { useScene } from '@pascal-app/core'
import { loadableMap } from '@/features/map/lib/loadable-map'
import { keepMuseumPluginInstalled } from '@/features/map-editor/lib/museum-plugin-installed'
import { curatorForbiddenChanges } from '@/features/map-editor/lib/map-permissions'

const PLUGIN = 'artaround:museum-plugin'
const map = (installedPlugins?: string[]) => ({ nodes: {}, rootNodeIds: [], installedPlugins })

let stop = () => {}
afterEach(() => stop())

/**
 * Regression: a museum created from scratch was saved with an empty plugin
 * list, and Pascal switches off the tools and drawings of a plugin that isn't
 * listed: no entrance, exit or service could ever be placed on its map.
 */
it.each([[[]], [undefined], [['other']]])(
  'loads a map stored with plugins %j with the museum plugin on',
  (stored) => {
    expect(loadableMap(map(stored)).installedPlugins).toEqual([...(stored ?? []), PLUGIN])
  },
)

it('switches the museum plugin on in a scene Pascal starts empty', () => {
  stop = keepMuseumPluginInstalled()
  // What Pascal does when a museum has no map yet (applySceneGraphToEditor).
  useScene.getState().clearScene()
  useScene.getState().setInstalledPlugins([], { explicit: false })
  expect(useScene.getState().installedPlugins).toEqual([PLUGIN])
})

it('lets a curator save a map stored before the museum plugin was listed', () => {
  expect(curatorForbiddenChanges(map([]), map([PLUGIN]))).toEqual([])
  expect(curatorForbiddenChanges(map(), map([PLUGIN]))).toEqual([])
  expect(curatorForbiddenChanges(map([]), map(['other', PLUGIN]))).toEqual(['installedPlugins'])
})
