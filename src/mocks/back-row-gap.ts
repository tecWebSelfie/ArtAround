/**
 * Storybook play helper: asserts a detail page's back row is followed by
 * `BACK_ROW_GAP` (src/theme.ts) of space. Used by the museum and tour page stories.
 */

import { BACK_ROW_GAP } from '@/theme'
import { expect, within } from 'storybook/test'

/**
 * Story play helper: the space between a detail page's back row and the
 * block after it must be `BACK_ROW_GAP` (src/theme.ts), so the cover starts
 * at the same height on every detail page. It measures the rendered layout,
 * whatever produces the gap (a Stack's `gap`, a margin), and resolves the
 * token through a probe so Mantine's scale is honoured.
 */
export async function expectBackRowGap(canvasElement: HTMLElement) {
  const back = await within(canvasElement).findByRole('link', { name: 'Back' })
  // `withLanguage` wraps the button in a full-width row with the switcher.
  const row = back.closest<HTMLElement>('.self-stretch') ?? back
  // The next rendered block in document order: skips what draws no box
  // (Mantine's inline `<style>` for responsive props) and climbs out of
  // wrappers the row ends.
  const next = nextRenderedBlock(row)
  await expect(next, 'a block after the back row').toBeTruthy()

  const probe = document.createElement('div')
  probe.style.height = `var(--mantine-spacing-${BACK_ROW_GAP})`
  canvasElement.append(probe)
  const expected = probe.getBoundingClientRect().height
  probe.remove()

  const gap = next!.getBoundingClientRect().top - row.getBoundingClientRect().bottom
  await expect(Math.round(gap)).toBe(Math.round(expected))
}

function nextRenderedBlock(element: Element): Element | null {
  for (let from: Element | null = element; from; from = from.parentElement) {
    for (let next = from.nextElementSibling; next; next = next.nextElementSibling) {
      if (next.getBoundingClientRect().height > 0) return next
    }
  }
  return null
}
