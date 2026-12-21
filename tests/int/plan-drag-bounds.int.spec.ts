// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keepPlanInView } from '@/features/map-editor/lib/plan-in-view'

/**
 * The floor plan stays on the map while dragged (`keepPlanInView`).
 * Regression: Pascal's plan pans with no limit, so on desktop a mouse drag
 * could carry the whole plan past the edge of the screen.
 */
describe('keepPlanInView', () => {
  const rect = (left: number, top: number, width: number, height: number) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect

  // A 400 × 300 map with the plan, 100 × 100, in its middle; Pascal's
  // handler stands for the plan's own (it listens below the frame).
  const setUp = () => {
    document.body.innerHTML = `<div id="frame"><svg data-floorplan-preview><g pointer-events="none"></g></svg></div>`
    const frame = document.getElementById('frame')!
    const svg = frame.querySelector('svg')!
    frame.getBoundingClientRect = () => rect(0, 0, 400, 300)
    frame.querySelector('g')!.getBoundingClientRect = () => rect(150, 100, 100, 100)
    const pascal = vi.fn()
    svg.addEventListener('pointermove', pascal)
    const stop = keepPlanInView(frame)
    // A MouseEvent carrying the pointer's id: `MouseEventInit` has no
    // `pointerId` (a type error, and dropped at runtime), and jsdom may lack
    // PointerEvent, so the id is set on the event itself.
    const fire = (type: string, clientX: number, clientY: number, pointerId = 1) => {
      const event = new MouseEvent(type, { bubbles: true, clientX, clientY })
      Object.defineProperty(event, 'pointerId', { value: pointerId })
      return svg.dispatchEvent(event)
    }
    return { pascal, stop, fire }
  }
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('lets a drag move the plan while its centre stays on the map', () => {
    const { pascal, fire } = setUp()
    fire('pointerdown', 200, 150)
    fire('pointermove', 350, 280)
    expect(pascal).toHaveBeenCalledTimes(1)
  })

  it('stops a drag that would carry the plan off the map', () => {
    const { pascal, fire, stop } = setUp()
    fire('pointerdown', 200, 150)
    // The centre would land at x 450, past the map's right edge (400).
    fire('pointermove', 450, 150)
    expect(pascal).not.toHaveBeenCalled()
    // Back over the map, the drag goes on.
    fire('pointermove', 300, 150)
    expect(pascal).toHaveBeenCalledTimes(1)
    stop()
    fire('pointermove', 900, 150)
    expect(pascal).toHaveBeenCalledTimes(2)
  })
})
