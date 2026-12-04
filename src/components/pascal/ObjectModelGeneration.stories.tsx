import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import { http, HttpResponse } from 'msw'
import { ModelGenerationProviders } from '../../../.storybook/model-generation-providers'
import {
  modelGenerationHandlers,
  objectWithoutModel,
  objectWithModel,
} from '@/mocks/model-generation.mock'
import { ObjectModelGeneration } from './ObjectModelGeneration'

const meta = {
  title: 'Museum Map/Object Generation',
  component: ObjectModelGeneration,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div style={{ maxWidth: 640, padding: 24 }}>
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
  // Default viewer may steer generation (super admin); see `NonOwner` for the restricted flow.
  args: { onPosition: fn(), viewer: { id: 'user-001', isSuperAdmin: true } },
} satisfies Meta<typeof ObjectModelGeneration>
export default meta
type Story = StoryObj<typeof meta>

export const NewObject: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas, args }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: /Object title/ }), 'Attic amphora')
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Describe the object/ }),
      'A terracotta amphora with two handles.',
    )
    await userEvent.click(canvas.getByRole('button', { name: 'Generate preview' }))
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Approve and create model' }))
    const position = await canvas.findByRole('button', { name: 'Position' })
    await userEvent.click(position)
    await expect(args.onPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'catalog-object',
        // The mock placeholder model (src/mocks/model-generation.mock.ts).
        src: expect.stringMatching(/\/models\/exitEntrance\.glb$/),
      }),
    )
  },
}
export const Preview: Story = {
  args: { object: objectWithoutModel },
  parameters: { msw: { handlers: modelGenerationHandlers('preview') } },
  play: async ({ canvas }) => {
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
    const revise = canvas.getByRole('button', { name: 'Revise preview' })
    await expect(revise).toBeDisabled()
    await userEvent.type(
      canvas.getByLabelText('What would you like to change?'),
      'Make the handles smaller.',
    )
    await expect(revise).toBeEnabled()
    await userEvent.click(revise)
    await waitFor(() =>
      expect(canvas.getByRole('button', { name: 'Approve and create model' })).toBeEnabled(),
    )
  },
}
// Someone who doesn't own the object: generation from the object's data only,
// no description, reference images or revision feedback.
export const NonOwner: Story = {
  args: { object: objectWithoutModel, viewer: { id: 'someone-else', isSuperAdmin: false } },
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('button', { name: 'Generate preview' })).resolves.toBeVisible()
    await expect(
      canvas.queryByRole('textbox', { name: /Describe the object/ }),
    ).not.toBeInTheDocument()
    await expect(canvas.getByText(/Only the object's owner/)).toBeVisible()
  },
}
export const NonOwnerPreview: Story = {
  args: { object: objectWithoutModel, viewer: { id: 'someone-else', isSuperAdmin: false } },
  parameters: { msw: { handlers: modelGenerationHandlers('preview') } },
  play: async ({ canvas }) => {
    await expect(
      canvas.findByRole('button', { name: 'Approve and create model' }),
    ).resolves.toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Revise preview' })).not.toBeInTheDocument()
  },
}
export const Finalizing: Story = {
  args: { object: objectWithoutModel },
  parameters: { msw: { handlers: modelGenerationHandlers('finalizing') } },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('Creating and saving your model…')).resolves.toBeVisible()
    await expect(
      canvas.queryByRole('button', { name: 'Approve and create model' }),
    ).not.toBeInTheDocument()
  },
}
export const Failed: Story = {
  args: { object: objectWithoutModel },
  parameters: { msw: { handlers: modelGenerationHandlers('failed') } },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('alert')).resolves.toHaveTextContent(
      'Mint could not prepare this preview.',
    )
  },
}
export const SavedModel: Story = {
  args: { object: objectWithModel },
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas, args }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Position' }))
    await expect(args.onPosition).toHaveBeenCalled()
  },
}

// The new object's title is looked up on Wikidata (`./actions` is mocked:
// "Mona Lisa" finds the painting and a film); nothing is chosen until the
// curator picks the work, which is then saved on the object.
let createdWith: Record<string, unknown> | undefined
export const NewObjectWithWikidata: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post('*/api/objects/create-for-model', async ({ request }) => {
          createdWith = (await request.json()) as Record<string, unknown>
          return HttpResponse.json(objectWithoutModel, { status: 201 })
        }),
        ...modelGenerationHandlers(),
      ],
    },
  },
  play: async ({ canvas }) => {
    createdWith = undefined
    await userEvent.type(canvas.getByRole('textbox', { name: /Object title/ }), 'Mona Lisa')
    const field = canvas.getByRole('combobox', { name: 'Work on Wikidata (optional)' })
    await expect(field).toHaveValue("Don't use Wikidata")
    await expect(
      canvas.findByText('Choose the work to use its description and picture for the model.'),
    ).resolves.toBeVisible()
    await userEvent.click(field)
    await userEvent.click(
      await within(document.body).findByRole('option', {
        name: 'Mona Lisa · oil painting by Leonardo da Vinci',
      }),
    )
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Describe the object/ }),
      'The portrait of Lisa Gherardini.',
    )
    await userEvent.click(canvas.getByRole('button', { name: 'Generate preview' }))
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
    await expect(createdWith).toMatchObject({ name: 'Mona Lisa', wikidataId: 'Q12418' })
  },
}
// Its owner replaces a generated model: a new preview to review, or back
// to the current model.
export const RegenerateSavedModel: Story = {
  args: { object: objectWithModel },
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Regenerate model' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Keep the current model' }))
    await userEvent.click(await canvas.findByRole('button', { name: 'Regenerate model' }))
    await expect(canvas.getByRole('textbox', { name: /Describe the object/ })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Generate preview' }))
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
  },
}
// Anyone else sees the model, never "Regenerate model".
export const SavedModelNonOwner: Story = {
  args: { object: objectWithModel, viewer: { id: 'someone-else', isSuperAdmin: false } },
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('button', { name: 'Position' })).resolves.toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Regenerate model' })).not.toBeInTheDocument()
  },
}
// Outside the map editor (the object page): nothing to position.
export const SavedModelOutsideEditor: Story = {
  args: { object: objectWithModel, onPosition: undefined },
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('This object has its 3D model.')).resolves.toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Position' })).not.toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'Regenerate model' })).toBeVisible()
  },
}
