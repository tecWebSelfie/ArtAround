import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * Regression: Pascal's 2D floor plan asks for its pointer at `/cursor.svg`, a
 * file its own app serves and ours didn't: a 404 at every opening of the map
 * editor, and the browser's plain arrow instead. A library upgrade that moves
 * the pointer shows up here too.
 */
it('serves the pointer the floor plan editor asks for', () => {
  const source = readFileSync(
    'node_modules/@pascal-app/editor/src/components/editor/floorplan-panel.tsx',
    'utf8',
  )
  const pointer = source.match(/EDITOR_CURSOR = "url\('([^']+)'\)/)?.[1]
  expect(pointer).toBeDefined()
  expect(existsSync(join('public', pointer!))).toBe(true)
})
