import { MantineProvider } from '@mantine/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { SearchHeading } from '@/features/search/components/SearchHeading'

/**
 * Regression: while Typesense was unreachable the search pages said "0
 * results" above "Search is not reachable right now": nothing was counted, so
 * no number may be claimed (nor "Clear all filters" offered as the way out).
 */
vi.mock('@/i18n.server', () => ({
  getT: async () => ({
    t: (key: string, values?: { count?: number }) => key.replace('{{count}}', `${values?.count}`),
    lng: 'en',
  }),
}))
vi.mock('@/features/shell/components/BackButton', () => ({ BackButton: () => null }))
vi.mock('@/components/mantine/LinkButton', () => ({
  LinkButton: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('@/features/search/components/SearchScopeChips', () => ({ SearchScopeChips: () => null }))

const heading = async (total: number | null) =>
  renderToStaticMarkup(
    <MantineProvider>
      {await SearchHeading({
        title: 'Search visits',
        total,
        scopes: [],
        filtered: true,
        basePath: '/en/search/tours',
        searchParams: {},
      })}
    </MantineProvider>,
  )

it('counts nothing when the search did not answer', async () => {
  const html = await heading(null)
  expect(html).toContain('Search visits')
  expect(html).not.toContain('results')
  expect(html).not.toContain('Clear all filters')
})

it('still says that nothing matches', async () => {
  const html = await heading(0)
  expect(html).toContain('0 results')
  expect(html).toContain('Clear all filters')
})
