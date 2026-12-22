import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { http, HttpResponse } from 'msw'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { PlanVisitPage } from './PlanVisitPage'

/** A restored family preview is the same public UI used after planning. */
const meta = {
  title: 'Navigator/PlanVisit',
  component: PlanVisitPage,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  args: {
    museums: [{ value: 'm', label: 'Pinacoteca, Bologna', name: 'Pinacoteca' }],
    lockedMuseum: null,
  },
  parameters: {
    nextjs: {
      navigation: {
        segments: [['lng', 'en']],
        pathname: '/en/tour/plan',
        query: { tour: 'planned' },
      },
    },
  },
  beforeEach: () => {
    sessionStorage.setItem(
      'aa-plan-visit',
      JSON.stringify({
        answers: {
          museumId: 'm',
          minutes: '30',
          returning: 'returning',
          adults: 2,
          childrenAges: [5, 8],
          interests: 'Renaissance details',
          wheelchair: true,
          reader: 'adult',
        },
        plan: {
          id: 'planned',
          museumId: 'm',
          title: 'Renaissance details',
          description: 'A visit through the galleries.',
          totalMinutes: 12,
          stops: [
            {
              id: 'c',
              title: 'Saint Cecilia',
              objectName: 'Saint Cecilia',
              room: 'Gallery 1',
              minutes: 10,
            },
          ],
        },
      }),
    )
    return () => sessionStorage.removeItem('aa-plan-visit')
  },
} satisfies Meta<typeof PlanVisitPage>
export default meta
type Story = StoryObj<typeof meta>

export const FamilyPreview: Story = {
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('heading', { name: 'Renaissance details' })).toBeVisible()
    // The page's main landmark, as on the form it replaces.
    await expect(canvas.getByRole('main')).toContainElement(
      canvas.getByRole('heading', { name: 'Renaissance details' }),
    )
    await userEvent.click(canvas.getByRole('combobox', { name: 'Reading for' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Child aged 8' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Start the visit' }))
    await waitFor(() =>
      expect(getRouter().push).toHaveBeenCalledWith(
        '/en/museum/m/navigation/tour/planned/0?mobility=wheelchair&age=8&audience=children',
      ),
    )
    await expect(canvas.getByRole('button', { name: 'Start with a group' })).toBeVisible()
  },
}

export const Form: Story = {
  parameters: { nextjs: { navigation: { query: {} } } },
  beforeEach: () => sessionStorage.removeItem('aa-plan-visit'),
  play: async ({ canvas }) => {
    const interests = await canvas.findByRole('textbox', { name: 'Interests' })
    const dictate = canvas.getByRole('button', { name: 'Dictate' })
    await expect(dictate).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(canvas.getByRole('button', { name: 'Caravaggio and the 17th century' }))
    await expect(interests).toHaveValue('Caravaggio and the 17th century')
    await expect(canvas.getByText('Usually takes a few seconds.')).toBeVisible()
  },
}

/** Incomplete ages stay in the form; an invalid family never reaches the API. */
export const MissingChildAge: Story = {
  parameters: { nextjs: { navigation: { query: {} } } },
  beforeEach: () =>
    sessionStorage.setItem(
      'aa-plan-visit',
      JSON.stringify({
        answers: {
          museumId: 'm',
          minutes: '30',
          adults: 2,
          childrenAges: ['', 8],
          returning: 'first',
          interests: '',
          wheelchair: false,
          reader: 'adult',
        },
        plan: null,
      }),
    ),
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /^Plan my visit$/ }))
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      "Enter each child's age, from 0 to 17.",
    )
    await expect(canvas.getByRole('textbox', { name: 'Age of child 1' })).toHaveFocus()
  },
}

/**
 * A refusal belongs to the answers it was given for: once one of them changes
 * (here the museum it asked for is chosen) it no longer stands by the submit.
 */
export const RefusalLeavesWithTheNextAnswer: Story = {
  parameters: {
    nextjs: { navigation: { query: {} } },
    msw: {
      handlers: [
        http.post('*/api/plan-tour', () => HttpResponse.json({ error: 'museum' }, { status: 422 })),
      ],
    },
  },
  beforeEach: () => sessionStorage.removeItem('aa-plan-visit'),
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /^Plan my visit$/ }))
    const refusal = 'Choose the museum, or name it in your interests.'
    await expect(await canvas.findByText(refusal)).toBeVisible()
    await userEvent.click(canvas.getByRole('combobox', { name: /^Museum/ }))
    await userEvent.click(await screen.findByRole('option', { name: 'Pinacoteca, Bologna' }))
    await waitFor(() => expect(canvas.queryByText(refusal)).toBeNull())
  },
}

/**
 * Regression: Mantine centers the bottom section on a fixed 1.75rem strip, so
 * the taller pill row overflowed it and the pill touched the field's bottom
 * border while the counter floated. The pill keeps at least the counter's
 * breathing room (~11px at rest) from the field's bottom edge.
 */
export const DictationPillKeepsItsBreathingRoom: Story = {
  parameters: { nextjs: { navigation: { query: {} } } },
  beforeEach: () => sessionStorage.removeItem('aa-plan-visit'),
  play: async ({ canvas }) => {
    const dictate = await canvas.findByRole('button', { name: 'Dictate' })
    const field = dictate.closest('.plan-visit-interest')
    if (!field) {
      throw new Error('the interests field did not render around the pill')
    }
    const pillGap = field.getBoundingClientRect().bottom - dictate.getBoundingClientRect().bottom
    await expect(pillGap).toBeGreaterThanOrEqual(8)
  },
}
