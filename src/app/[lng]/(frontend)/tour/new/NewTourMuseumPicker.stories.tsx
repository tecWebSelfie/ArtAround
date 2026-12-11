import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { http, HttpResponse } from 'msw'
import { useParams } from 'next/navigation'
import { expect, mocked, userEvent, within } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { NewTourMuseumPicker } from './NewTourMuseumPicker'

/**
 * The new-tour page's first question, when no museum is in the URL and none
 * is locked: which museum the tour runs in. Picking one is a navigation
 * (`?museum=<id>`), so the story asserts the mocked router rather than a
 * form value.
 */

// The museums endpoint answers like Payload's REST `find`, filtered by the
// search the picker sends (name contains).
const museums = [
  { id: 'm1', name: 'Pinacoteca di Brera' },
  { id: 'm2', name: 'Museo Civico' },
]
const museumsHandler = http.get('*/api/museums', ({ request }) => {
  const search = decodeURIComponent(new URL(request.url).search)
  const typed = search.match(/\[contains\]=([^&]+)/)?.[1]?.toLowerCase() ?? ''
  const docs = museums.filter((museum) => museum.name.toLowerCase().includes(typed))
  return HttpResponse.json({ docs, totalDocs: docs.length, page: 1, totalPages: 1, limit: 20 })
})

const meta = {
  title: 'Editing/New Tour Museum Picker',
  component: NewTourMuseumPicker,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div style={{ width: 360 }}>
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
  // The page's own language, which the picker builds its URL from.
  beforeEach: () => {
    mocked(useParams).mockReturnValue({ lng: 'en' })
  },
  parameters: {
    // Mounts the app-router context the next/navigation hooks read.
    nextjs: { appDirectory: true },
    msw: { handlers: [museumsHandler] },
  },
} satisfies Meta<typeof NewTourMuseumPicker>
export default meta
type Story = StoryObj<typeof meta>

export const ChoosesTheMuseum: Story = {
  name: 'Picking a museum re-renders the page on it',
  play: async ({ canvas }) => {
    const input = canvas.getByRole('combobox', { name: 'Museum' })
    await userEvent.type(input, 'pina')
    const option = await within(document.body).findByRole('option', {
      name: 'Pinacoteca di Brera',
    })
    await userEvent.click(option)
    // The choice is the URL, so the editor's server reads start from it.
    await expect(getRouter().replace).toHaveBeenCalledWith('/en/tour/new?museum=m1')
  },
}
