import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import { http, HttpResponse } from 'msw'
import { ModelGenerationProviders } from '../../../../.storybook/model-generation-providers'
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
// Regression: Mint pausing a final model for credits showed its raw English
// ("Cannot approve an operation with status billing_required").
export const OutOfCredits: Story = {
  args: { object: objectWithoutModel },
  parameters: { msw: { handlers: modelGenerationHandlers('out-of-credits') } },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('alert')).resolves.toHaveTextContent(
      'Mint has run out of credits for 3D models. Ask an administrator to add some, then try again.',
    )
    await expect(canvas.getByRole('button', { name: 'Retry saving model' })).toBeVisible()
  },
}
// A painting Wikidata doesn't know, marked by its curator: built from its
// photo at once, no preview to review.
export const MarkedPainting: Story = {
  args: { object: { ...objectWithoutModel, flatWork: { surface: 'framed' } } },
  parameters: { msw: { handlers: modelGenerationHandlers('new', false, false, true) } },
  play: async ({ canvas }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Describe the object/ }),
      'A portrait of a lady.',
    )
    await userEvent.click(canvas.getByRole('button', { name: 'Create the model' }))
    await expect(canvas.findByRole('button', { name: 'Position' })).resolves.toBeVisible()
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

// The new object's title is looked up on Wikidata (`../actions` is mocked:
// "Mona Lisa" finds the painting and a film, the painting being the exact
// work): the painting is preselected, shown on a card to check, and saved
// on the object.
let createdWith: Record<string, unknown> | undefined
const createCapture = [
  http.post('*/api/objects/create-for-model', async ({ request }) => {
    createdWith = (await request.json()) as Record<string, unknown>
    return HttpResponse.json(objectWithoutModel, { status: 201 })
  }),
  ...modelGenerationHandlers(),
]
// A painting is built from its picture (src/features/object-models/lib/flat-artwork.ts): the
// button says so, and the model is ready at once, with no preview.
export const NewObjectWithWikidata: Story = {
  parameters: {
    msw: { handlers: [createCapture[0]!, ...modelGenerationHandlers('new', false, false, true)] },
  },
  play: async ({ canvas }) => {
    createdWith = undefined
    await userEvent.type(canvas.getByRole('textbox', { name: /Object title/ }), 'Mona Lisa')
    const field = canvas.getByRole('combobox', { name: 'Link a known work (optional)' })
    await waitFor(() => expect(field).toHaveValue('Mona Lisa · oil painting by Leonardo da Vinci'))
    await expect(
      canvas.findByText('Found on Wikidata: check that it is the right work.'),
    ).resolves.toBeVisible()
    await expect(canvas.findByRole('link', { name: 'View on Wikidata' })).resolves.toHaveAttribute(
      'href',
      'https://www.wikidata.org/wiki/Q12418',
    )
    await expect(
      canvas.findByText(
        'Its model is built from this picture, at its real size, to hang on a wall.',
      ),
    ).resolves.toBeVisible()
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Describe the object/ }),
      'The portrait of Lisa Gherardini.',
    )
    await userEvent.click(canvas.getByRole('button', { name: 'Create the model' }))
    await expect(canvas.findByRole('button', { name: 'Position' })).resolves.toBeVisible()
    await expect(
      canvas.queryByRole('img', { name: 'Generated object preview' }),
    ).not.toBeInTheDocument()
    await expect(createdWith).toMatchObject({ name: 'Mona Lisa', wikidataId: 'Q12418' })
  },
}
// The form for a painting, filled and left open: its size and photo fields.
export const PaintingFields: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Object title/ }),
      'Portrait of a lady',
    )
    await userEvent.click(canvas.getByRole('radio', { name: /A painting, drawing or print/ }))
    await userEvent.type(canvas.getByRole('textbox', { name: 'Height' }), '60')
    await expect(canvas.getByRole('textbox', { name: 'Height' })).toHaveValue('60 cm')
    await expect(canvas.getByRole('button', { name: 'Create the model' })).toBeVisible()
  },
}
// A painting Wikidata doesn't know, with no photo yet: the curator says
// what it is and its size, and can hang it at once (a blank canvas until a
// photo arrives). Nothing is sent to Mint.
export const NewPaintingWithoutPhoto: Story = {
  parameters: {
    msw: { handlers: [createCapture[0]!, ...modelGenerationHandlers('new', false, false, true)] },
  },
  play: async ({ canvas }) => {
    createdWith = undefined
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Object title/ }),
      'Portrait of a lady',
    )
    await expect(canvas.getByRole('radio', { name: /An object or a sculpture/ })).toBeChecked()
    await expect(canvas.queryByRole('textbox', { name: 'Height' })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole('radio', { name: /A painting, drawing or print/ }))
    await userEvent.type(canvas.getByRole('textbox', { name: 'Height' }), '60')
    // Its description is optional, and the images are its photo, not references.
    await userEvent.clear(canvas.getByRole('textbox', { name: 'Description (optional)' }))
    await expect(
      canvas.getByText(
        'Without a photo, a blank canvas hangs in its place; add a photo later and it becomes the work.',
      ),
    ).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Create the model' }))
    await expect(canvas.findByRole('button', { name: 'Position' })).resolves.toBeVisible()
    await expect(createdWith).toMatchObject({
      name: 'Portrait of a lady',
      flatWork: { surface: 'framed', height: 60 },
    })
    await expect(createdWith).not.toHaveProperty('thumbnail')
  },
}
// The curator turns the preselected work down: it is not chosen again.
export const DeclinePreselectedWork: Story = {
  parameters: { msw: { handlers: createCapture } },
  play: async ({ canvas }) => {
    createdWith = undefined
    await userEvent.type(canvas.getByRole('textbox', { name: /Object title/ }), 'Mona Lisa')
    const field = canvas.getByRole('combobox', { name: /Link a known work/ })
    await waitFor(() => expect(field).toHaveValue('Mona Lisa · oil painting by Leonardo da Vinci'))
    await userEvent.click(field)
    await userEvent.click(
      await within(document.body).findByRole('option', { name: "Don't use Wikidata" }),
    )
    await expect(field).toHaveValue("Don't use Wikidata")
    await expect(canvas.queryByRole('link', { name: 'View on Wikidata' })).not.toBeInTheDocument()
    await userEvent.type(canvas.getByRole('textbox', { name: /Describe the object/ }), ' A copy.')
    await userEvent.click(canvas.getByRole('button', { name: 'Generate preview' }))
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
    await expect(createdWith).not.toHaveProperty('wikidataId')
  },
}
// An ambiguous title preselects nothing; a Wikidata outage says so.
export const AmbiguousAndOffline: Story = {
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas }) => {
    const title = canvas.getByRole('textbox', { name: /Object title/ })
    await userEvent.type(title, 'Mona Lisa copy')
    await expect(
      canvas.findByText('Choose the work to link it, or keep “Don’t use Wikidata”.'),
    ).resolves.toBeVisible()
    const field = canvas.getByRole('combobox', { name: /Link a known work/ })
    await expect(field).toHaveValue("Don't use Wikidata")
    await userEvent.clear(title)
    await userEvent.type(title, 'Offline vase')
    await expect(
      canvas.findByText("Couldn't reach Wikidata. You can continue without it.", undefined, {
        timeout: 5000,
      }),
    ).resolves.toBeVisible()
  },
}
// Regression: a work chosen for one title stayed chosen (and was saved,
// with its author and movement) after the title changed.
export const RetitledAfterChoosingWork: Story = {
  parameters: { msw: { handlers: createCapture } },
  play: async ({ canvas }) => {
    createdWith = undefined
    const title = canvas.getByRole('textbox', { name: /Object title/ })
    await userEvent.type(title, 'Mona Lisa film')
    const field = canvas.getByRole('combobox', { name: /Link a known work/ })
    await userEvent.click(field)
    await userEvent.click(
      await within(document.body).findByRole('option', { name: /oil painting by Leonardo/ }),
    )
    await userEvent.clear(title)
    await userEvent.type(title, 'Attic amphora')
    await waitFor(() => expect(field).toHaveValue("Don't use Wikidata"))
    await userEvent.type(canvas.getByRole('textbox', { name: /Describe the object/ }), 'A vase.')
    await userEvent.click(canvas.getByRole('button', { name: 'Generate preview' }))
    await expect(
      canvas.findByRole('img', { name: 'Generated object preview' }),
    ).resolves.toBeVisible()
    await expect(createdWith).toMatchObject({ name: 'Attic amphora' })
    await expect(createdWith).not.toHaveProperty('wikidataId')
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
    // Regression: the current model came back beside the new preview, with
    // its own "Position" and "Regenerate model".
    await expect(canvas.queryByRole('button', { name: 'Position' })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Regenerate model' })).not.toBeInTheDocument()
    await expect(canvas.getByText('Current model')).toBeVisible()
    await expect(
      canvas.getByRole('button', { name: 'Approve and replace the model' }),
    ).toBeVisible()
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
