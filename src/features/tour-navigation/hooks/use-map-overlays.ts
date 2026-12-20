/**
 * Collects the refs of UI laid over the map so the camera keeps the journey
 * clear of it. Used by `TourNavigation` (feature: Tour navigation).
 */
import { useMergedRef } from '@mantine/hooks'
import { useMemo, useRef } from 'react'
import { useMeasuredBars } from './use-tour-navigation'

/** Of two elements, the one whose bottom edge is lower on screen (an empty one counts as absent). */
function lowest(a: HTMLElement | null, b: HTMLElement | null) {
  const bottom = (element: HTMLElement | null) =>
    element?.offsetHeight ? element.getBoundingClientRect().bottom : -Infinity
  return bottom(a) >= bottom(b) ? a : b
}

/**
 * The UI laid over the map, which the camera keeps the journey clear of:
 * the header, the controls row and its services column, the overlay's top
 * row and the docked panel.
 * `docked` finds the panel docked on the right, if any (it depends on the
 * layout, so the caller owns it). Refs go on the elements, `overlays` to the map; the header's ref is merged with the one that measures it, and the footer's measuring ref comes back too.
 */
export function useMapOverlays(docked: () => Element | null) {
  const { headerRef: measuredRef, footerRef } = useMeasuredBars()
  const header = useRef<HTMLElement>(null)
  const controlsRow = useRef<HTMLDivElement>(null)
  // The services column in that row: it covers the left side only.
  const servicesColumn = useRef<HTMLDivElement>(null)
  // The overlay's top row (map view, services rail) sits under the header:
  // when it shows anything, its bottom edge is how far the UI reaches down.
  const topRow = useRef<HTMLDivElement>(null)
  const overlays = useMemo(
    () => ({
      // Whichever reaches lower: the top row under the header (phones), or
      // the header beside a top row risen into its corner (wide desktop).
      top: () => lowest(topRow.current, header.current),
      bottom: controlsRow,
      left: () => servicesColumn.current,
      right: docked,
    }),
    [docked],
  )
  // The header's ref also measures its height (`useMeasuredBars`).
  const measuredHeaderRef = useMergedRef(measuredRef, header)
  return { footerRef, measuredHeaderRef, controlsRow, servicesColumn, topRow, overlays }
}
