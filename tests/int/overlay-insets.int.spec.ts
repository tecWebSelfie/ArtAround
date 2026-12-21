import { describe, expect, it } from 'vitest'
import { overlayInsets } from '@/features/tour-navigation/lib/journey-view'

// The camera frames the journey in the part of the canvas the UI leaves
// free. The services column stands at the bottom left of the controls row:
// it covers only the left side, not a band across the whole canvas (which
// shrank every route and floor framing to a strip).
describe('overlayInsets', () => {
  const canvas = { top: 0, left: 0, right: 1280, bottom: 800 }
  const header = { top: 16, left: 256, right: 1024, bottom: 90 }
  // Measured in the app: the controls row holds the services column, which
  // rises 280 px from the row's bottom edge, just above the dock bar.
  const servicesColumn = { top: 362, left: 16, right: 74, bottom: 642 }
  const controlsRow = { top: 362, left: 16, right: 1264, bottom: 642 }

  it('keeps the column on the left and the journey above the row', () => {
    expect(
      overlayInsets(canvas, { top: header, bottom: controlsRow, left: servicesColumn }),
    ).toEqual({
      top: 90,
      bottom: 158,
      left: 74,
      right: 0,
    })
  })

  it('keeps the journey above an empty row too (the dock bar under it)', () => {
    const empty = { top: 642, left: 16, right: 1264, bottom: 642 }
    expect(overlayInsets(canvas, { bottom: empty }).bottom).toBe(158)
  })

  it('counts a docked panel on the right, and nothing for absent UI', () => {
    const panel = { top: 0, left: 880, right: 1280, bottom: 800 }
    expect(overlayInsets(canvas, { right: panel })).toEqual({
      top: 0,
      bottom: 0,
      left: 0,
      right: 400,
    })
  })
})
