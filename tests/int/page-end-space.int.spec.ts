import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The air under a page's last block (DESIGN.md → The End-Space Rule). The
 * tour page's last stop sat 16px above the phone footer's actions, while its
 * stops are ~36px apart, so it read as attached to the bar; the search, object
 * and profile pages ended 4-16px above the screen's edge. Pages now end on the
 * shared `--page-end` token (globals.css), which scales with the screen's
 * height in svh (so it does not move when the URL bar collapses, see
 * viewport-heights-stability.int.spec.ts).
 *
 * Static, like that spec: no runner renders these server pages with data, and
 * the measured gaps live in the session's screenshots.
 */
const ROOT = path.resolve(__dirname, '../../src')
const ROUTES = 'app/[lng]/(frontend)/'
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8')

const PAGES = [
  'features/tours/components/TourPage.tsx',
  ROUTES + 'content/[id]/(overview)/page.tsx',
  ROUTES + 'object/[id]/page.tsx',
  'features/museums/components/MuseumPage.tsx',
  'features/profile/components/UserPage.tsx',
  'features/subjects/components/SubjectLayout.tsx',
  ROUTES + 'my-museums/page.tsx',
  ROUTES + 'search/tours/page.tsx',
  ROUTES + 'search/objects/page.tsx',
  ROUTES + 'search/contents/page.tsx',
]

describe('page end space', () => {
  it('is one svh-scaled token, at least lg and at most 3rem', () => {
    expect(read(ROUTES + 'globals.css')).toContain(
      '--page-end: clamp(var(--mantine-spacing-lg), 5svh, 3rem);',
    )
  })

  it.each(PAGES)('%s ends on --page-end', (file) => {
    const source = read(file)
    expect(source).toContain('pb-(--page-end)')
    // A `py`/`pb` style prop is an inline style and would override the class.
    expect(source).not.toMatch(/<(Container|Stack)[^>]*component="main"[^>]*\spy="/)
  })
})
