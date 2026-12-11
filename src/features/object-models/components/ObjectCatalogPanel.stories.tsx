import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, within, userEvent } from 'storybook/test'
import { ModelGenerationProviders } from '../../../../.storybook/model-generation-providers'
import { modelGenerationHandlers } from '@/mocks/model-generation.mock'
import { ObjectCatalogPanel } from './ObjectCatalogPanel'
import { http, HttpResponse } from 'msw'
import { objectWithoutModel } from '@/mocks/model-generation.mock'
import { EditorViewerContext } from '@/features/map-editor/lib/editor-viewer'

const meta = {
  title: 'Museum Map/Object Catalog',
  component: ObjectCatalogPanel,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div style={{ height: 700, width: 360 }}>
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
} satisfies Meta<typeof ObjectCatalogPanel>
export default meta
type Story = StoryObj<typeof meta>

export const NeedsModel: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas }) => {
    await expect(canvas.findByText(/Needs a model/)).resolves.toBeVisible()
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Generate model for Attic amphora' }),
    )
    await expect(await within(document.body).findByRole('dialog')).toBeVisible()
  },
}
export const Ready: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas }) => {
    // The tile is one button named by the object (its thumbnail is decorative).
    await expect(canvas.findByRole('button', { name: 'Attic amphora' })).resolves.toBeVisible()
    // Without a viewer who manages it, no regeneration.
    await expect(canvas.queryByRole('button', { name: /Regenerate model/ })).not.toBeInTheDocument()
  },
}
// Its managers can regenerate a placed object's model from its tile.
export const ReadyForItsManager: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  decorators: [
    (Story) => (
      <EditorViewerContext.Provider value={{ id: 'user-001', isSuperAdmin: true }}>
        <Story />
      </EditorViewerContext.Provider>
    ),
  ],
  play: async ({ canvas }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Regenerate model for Attic amphora' }),
    )
    // Straight to the form that replaces it, the current model shown aside.
    const dialog = await within(document.body).findByRole('dialog')
    await expect(
      within(dialog).findByRole('textbox', { name: /Describe the object/ }),
    ).resolves.toBeVisible()
    await expect(within(dialog).getByText('Current model')).toBeVisible()
    await expect(
      within(dialog).getByRole('button', { name: 'Keep the current model' }),
    ).toBeVisible()
  },
}
export const Empty: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers('new', true) } },
  play: async ({ canvas }) => {
    await expect(
      canvas.findByText('No models ready to position. Create one above.'),
    ).resolves.toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Create a new object' })).toBeEnabled()
  },
}
export const Unavailable: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers('new', false, true) } },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('alert')).resolves.toHaveTextContent('Could not load objects.')
  },
}

export const Paginated: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/objects', ({ request }) => {
          const page = Number(new URL(request.url).searchParams.get('page') ?? 1)
          return HttpResponse.json({
            docs: [{ ...objectWithoutModel, name: page === 1 ? 'Attic amphora' : 'Roman bust' }],
            totalDocs: 25,
            totalPages: 2,
            page,
            limit: 24,
            hasNextPage: page === 1,
            hasPrevPage: page === 2,
          })
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    // A model-less object is listed twice (the catalog tile and "Needs a
    // model"), so match all and check the first; the pagination is what's tested.
    const firstVisible = async (name: string) =>
      expect((await canvas.findAllByText(name))[0]).toBeVisible()
    await firstVisible('Attic amphora')
    await userEvent.click(canvas.getByRole('button', { name: 'Next' }))
    await firstVisible('Roman bust')
    await userEvent.click(canvas.getByRole('button', { name: 'Previous' }))
    await firstVisible('Attic amphora')
  },
}
