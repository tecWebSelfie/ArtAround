'use client'

import { SegmentedControl } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { useEffect } from 'react'

/** The two desktop compositions on trial (navigation-desktop.module.css). */
export type DesktopLayout = 'cards' | 'panel'

/**
 * TEMPORARY (2026-12 design trial): lets the maintainer compare the two
 * desktop compositions of map navigation on the real map, the tour and
 * directions as floating cards ("cards") or as one column at the top left
 * ("panel"). The choice is kept per device and set on `<html>` as
 * `data-nav-layout`, where the desktop stylesheet (and the docked panel,
 * portalled out of the page) reads it. Remove this file, its use in
 * `NavigationControls` and the losing variant's rules once one is chosen;
 * its words are not translated for that reason.
 */
export function useDesktopLayout() {
  const [layout, setLayout] = useLocalStorage<DesktopLayout>({
    key: 'aa-nav-desktop-layout',
    defaultValue: 'cards',
  })
  useEffect(() => {
    document.documentElement.dataset.navLayout = layout
    return () => {
      delete document.documentElement.dataset.navLayout
    }
  }, [layout])
  return [layout, setLayout] as const
}

/** The trial's picker, on the map's top row from md only. */
export function DesktopLayoutSwitch() {
  const [layout, setLayout] = useDesktopLayout()
  return (
    <SegmentedControl
      visibleFrom="md"
      aria-label="Desktop layout (trial)"
      value={layout}
      onChange={(value) => setLayout(value as DesktopLayout)}
      data={[
        { value: 'cards', label: 'Cards' },
        { value: 'panel', label: 'Side panel' },
      ]}
      radius="xl"
      size="xs"
      color="grape.8"
      className="pointer-events-auto ms-auto shrink-0 shadow-(--mantine-shadow-md)"
    />
  )
}
