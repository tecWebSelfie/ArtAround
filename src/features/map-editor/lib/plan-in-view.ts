/**
 * Keeps the floor plan on screen while the visitor drags it
 * (`MuseumFloorplan`). Pascal's `FloorplanPreview` pans with no limit, so a
 * mouse drag could throw the whole plan past the edge of the map, leaving an
 * empty grid and no way back but to find it again. It has no prop for
 * bounds, so this watches the drag from its frame instead: a one-pointer
 * drag moves the plan with the pointer, so where its centre would land is
 * known before Pascal moves it, and a move that would carry the centre out
 * of the frame is stopped before Pascal sees it (the plan stays at the edge
 * until the pointer comes back). Pinches (two pointers) zoom about their
 * midpoint and are left alone.
 */

/** The plan's drawn content: Pascal's scene group, the one SVG group that doesn't take pointers. */
const CONTENT = 'svg[data-floorplan-preview] > g[pointer-events="none"]'

type Point = { x: number; y: number }

const centre = (rect: DOMRect): Point => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
})

const inside = (point: Point, rect: DOMRect) =>
  point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom

/** Starts watching `frame`'s drags; returns the cleanup. */
export function keepPlanInView(frame: HTMLElement) {
  const pointers = new Set<number>()
  // The one-pointer drag under way: where it started and the plan's centre then.
  let drag: { pointerId: number; start: Point; centre: Point } | null = null

  const down = (event: PointerEvent) => {
    pointers.add(event.pointerId)
    const content = frame.querySelector(CONTENT)
    drag =
      pointers.size === 1 && content
        ? {
            pointerId: event.pointerId,
            start: { x: event.clientX, y: event.clientY },
            centre: centre(content.getBoundingClientRect()),
          }
        : null
  }
  const move = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId || pointers.size !== 1) return
    const bounds = frame.getBoundingClientRect()
    // A plan already off-centre when the drag began (zoomed in far) is let move.
    if (!inside(drag.centre, bounds)) return
    const next = {
      x: drag.centre.x + event.clientX - drag.start.x,
      y: drag.centre.y + event.clientY - drag.start.y,
    }
    // Capture phase on the frame: Pascal's handler, below it, never sees the move.
    if (!inside(next, bounds)) event.stopPropagation()
  }
  const up = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    // The finger left on the plan after a pinch pans on from where it is.
    drag = null
  }

  frame.addEventListener('pointerdown', down, true)
  frame.addEventListener('pointermove', move, true)
  frame.addEventListener('pointerup', up, true)
  frame.addEventListener('pointercancel', up, true)
  return () => {
    frame.removeEventListener('pointerdown', down, true)
    frame.removeEventListener('pointermove', move, true)
    frame.removeEventListener('pointerup', up, true)
    frame.removeEventListener('pointercancel', up, true)
  }
}
