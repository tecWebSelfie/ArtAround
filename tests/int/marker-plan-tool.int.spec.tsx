// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import type { FloorplanToolContext } from '@pascal-app/editor'
import { emitter, type NodeDefinition, useScene } from '@pascal-app/core'
import { afterEach, expect, it, vi } from 'vitest'
import { ExitEntranceDefinition } from '@/features/map-editor/museum-plugin/exit-entrance-definition'
import { ServiceDefinition } from '@/features/map-editor/museum-plugin/service-definition'

// The editor's store, as far as placing a marker uses it: which tool is armed.
const editor = vi.hoisted(() => {
  const state = {
    tool: null as string | null,
    toolDefaults: {} as Record<string, unknown>,
    armToolMode: () => void (state.tool = null),
  }
  return state
})
vi.mock('@pascal-app/editor', () => ({ useEditor: { getState: () => editor } }))
vi.mock('@pascal-app/viewer', () => ({
  useViewer: { getState: () => ({ selection: { levelId: null } }) },
}))
afterEach(cleanup)

/** How the 2D plan finds a kind's tool (Pascal's FLOORPLAN_NODE_EXTENSION_KEY). */
async function planTool(definition: Pick<NodeDefinition<never>, 'extensions'>) {
  const extension = definition.extensions?.['pascal:editor/floorplan'] as
    { tool?: () => Promise<{ default: React.ComponentType<FloorplanToolContext> }> } | undefined
  expect(extension?.tool).toBeDefined()
  return (await extension!.tool!()).default
}

/**
 * Regression: with only the 2D plan on screen Pascal doesn't render the 3D
 * scene, the only place the markers' tool lived, so a click placed nothing.
 */
it.each([
  ['an exit', ExitEntranceDefinition, { direction: 'exit' }],
  ['toilets', ServiceDefinition, { service: 'bathrooms' }],
])('places %s from the 2D plan, once', async (_name, definition, defaults) => {
  const Tool = await planTool(definition as never)
  useScene.getState().unloadScene()
  useScene.getState().loadScene()
  editor.tool = definition.kind
  editor.toolDefaults = { [definition.kind]: defaults }
  const context = { selectNode: () => {} } as unknown as FloorplanToolContext
  // Twice: in the split view the 3D tool hears the same click.
  render(
    <>
      <Tool {...context} />
      <Tool {...context} />
    </>,
  )
  emitter.emit('grid:click', { position: [3, 0, 4], localPosition: [3, 0, 4] } as never)
  const placed = Object.values(
    useScene.getState().nodes as Record<string, { type: string }>,
  ).filter(({ type }) => type === definition.kind)
  expect(placed).toHaveLength(1)
  expect(placed[0]).toMatchObject({ ...defaults, position: [3, 0, 4], placed: true })
})
