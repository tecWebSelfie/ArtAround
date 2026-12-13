/**
 * Collects the refs of UI laid over the map so the camera keeps the journey
 * clear of it. Used by `TourNavigation` (feature: Tour navigation).
 */
import { useMergedRef } from '@mantine/hooks'
import { useMemo, useRef } from 'react'
import { useMeasuredBars } from './use-tour-navigation'

/**
 * The UI laid over the map, which the camera keeps the journey clear of:
 * the header, the controls row, the overlay's top row and the docked panel.
 * `docked` finds the panel docked on the right, if any (it depends on the
 * layout, so the caller owns it). Refs go on the elements, `overlays` to the map; the header's ref is merged with the one that measures it, and the footer's measuring ref comes back too.
 */
export function useMapOverlays(docked: () => Element | null) {
  const { headerRef: measuredRef, footerRef } = useMeasuredBars()
  const header = useRef<HTMLElement>(null)
  const controlsRow = useRef<HTMLDivElement>(null)
  // The overlay's top row (map view, services rail) sits under the header:
  // when it shows anything, its bottom edge is how far the UI reaches down.
  const topRow = useRef<HTMLDivElement>(null)
  const overlays = useMemo(
    () => ({
      top: () => (topRow.current?.offsetHeight ? topRow.current : header.current),
      bottom: controlsRow,
      right: docked,
    }),
    [docked],
  )
  // The header's ref also measures its height (`useMeasuredBars`).
  const measuredHeaderRef = useMergedRef(measuredRef, header)
  return { footerRef, measuredHeaderRef, controlsRow, topRow, overlays }
}
