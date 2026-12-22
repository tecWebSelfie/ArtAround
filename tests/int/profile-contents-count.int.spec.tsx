import { MantineProvider } from '@mantine/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { ContentsCarousel } from '@/features/navigator/components/ContentsCarousel'

/**
 * Regression: the profile's "Contents" heading counted the cards it had
 * loaded (10 at most), so an author of 13 contents had "Contents 10" next to
 * a "See all" that listed 13.
 */
vi.mock('@/i18n.server', () => ({ getT: async () => ({ t: (key: string) => key, lng: 'en' }) }))
vi.mock('@/components/mantine/LocalizedCarousel', () => ({ Carousel: () => null }))

const contents = Array.from({ length: 10 }, (_, id) => ({ id: `c${id}`, title: `Text ${id}` }))
const heading = async (total?: number) =>
  renderToStaticMarkup(
    <MantineProvider>
      {await ContentsCarousel({ contents: contents as never, total })}
    </MantineProvider>,
  ).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, '')

it('counts all the contents, not only the loaded ones', async () => {
  expect(await heading(13)).toContain('Contents 13')
  expect(await heading()).toContain('Contents 10')
})
