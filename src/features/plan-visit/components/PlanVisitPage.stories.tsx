import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { http, HttpResponse } from 'msw'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import type { MuseumOption } from '@/features/museums/components/MuseumSwitch'
import { AppMantineProvider } from '@/features/shell/components/AppMantineProvider'
import { theme } from '@/theme'
import { PlanVisitPage } from './PlanVisitPage'

/** Replaces a browser API for one story; returns the undo. */
const stub = (key: 'geolocation' | 'permissions', value: unknown) => {
  Object.defineProperty(navigator, key, { configurable: true, value })
  return () => Reflect.deleteProperty(navigator, key)
}

/** Not granted yet: the form must wait for the tap, then finds the visitor in Bologna (or not at all). */
const locateAnswers = (answer: 'bologna' | 'refused') => {
  const undo = [
    stub('permissions', {
      query: async () => ({ state: 'prompt', addEventListener() {}, removeEventListener() {} }),
    }),
    stub('geolocation', {
      getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) =>
        answer === 'bologna'
          ? ok({
              coords: { latitude: 44.4949, longitude: 11.3426, accuracy: 20 },
            } as GeolocationPosition)
          : fail({ code: 1 } as GeolocationPositionError),
    }),
  ]
  return () => undo.forEach((restore) => restore())
}

/** By name, as the server lists them; Bologna is the nearest to the stubbed position. */
const ITALY: MuseumOption[] = [
  {
    id: 'borghese',
    name: 'Galleria Borghese',
    city: 'Roma',
    color: '#8a3b5c',
    point: [12.4922, 41.9142],
  },
  {
    id: 'mann',
    name: 'Museo Archeologico Nazionale di Napoli',
    city: 'Napoli',
    point: [14.2504, 40.8535],
  },
  {
    id: 'pinacoteca',
    name: 'Pinacoteca Nazionale di Bologna',
    city: 'Bologna',
    color: '#2b6e6a',
    point: [11.3536, 44.4988],
  },
]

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
    museums: [{ id: 'm', name: 'Pinacoteca', city: 'Bologna' }],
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

/**
 * Regression: in the desktop rail "30 min" broke in two and the other choices
 * sat over an empty line. Every duration is one line. In the app's own
 * provider: its wrapping segment labels, which Storybook's lacks, are the cause.
 */
export const DurationsOnOneLine: Story = {
  decorators: [
    (Story) => (
      <AppMantineProvider theme={theme}>
        <Story />
      </AppMantineProvider>
    ),
  ],
  parameters: { nextjs: { navigation: { query: {} } } },
  beforeEach: () => sessionStorage.removeItem('aa-plan-visit'),
  play: async ({ canvas }) => {
    const label = await canvas.findByText('30 min')
    const range = document.createRange()
    range.selectNodeContents(label)
    // One client rect per line of text.
    await expect(range.getClientRects()).toHaveLength(1)
  },
}

/**
 * "Find museums near me": asked only on the tap, it opens the list nearest
 * first with distances. With none picked, the planner gets the museums within
 * reach (not Rome or Naples), and never the position.
 */
export const MuseumsNearMe: Story = {
  args: { museums: ITALY },
  parameters: {
    nextjs: { navigation: { query: {} } },
    msw: {
      handlers: [
        http.post('*/api/plan-tour', async ({ request }) => {
          sent = await request.json()
          return HttpResponse.json({ error: 'empty' }, { status: 422 })
        }),
      ],
    },
  },
  beforeEach: () => {
    sent = null
    sessionStorage.removeItem('aa-plan-visit')
    return locateAnswers('bologna')
  },
  play: async ({ canvas }) => {
    const locate = await canvas.findByRole('button', { name: 'Find museums near me' })
    await userEvent.click(canvas.getByRole('combobox', { name: 'Museum' }))
    await expect((await screen.findAllByRole('option'))[0]).toHaveTextContent('Galleria Borghese')
    await userEvent.keyboard('{Escape}')

    await userEvent.click(locate)
    const options = await screen.findAllByRole('option')
    await expect(options[0]).toHaveTextContent(/Pinacoteca Nazionale di Bologna.*Bologna·1 km/)
    await expect(options[1]).toHaveTextContent(/Roma·30\d km/)
    await expect(canvas.queryByRole('button', { name: 'Find museums near me' })).toBeNull()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(canvas.getByRole('button', { name: /^Plan my visit$/ }))
    await waitFor(() => expect(sent).not.toBeNull())
    await expect(sent).toMatchObject({ museumId: null, nearMuseumIds: ['pinacoteca'] })
    await expect(JSON.stringify(sent)).not.toMatch(/latitude|44\.4/)
  },
}
/** The planner request the story's handler received. */
let sent: unknown = null

/** A refused position says so and leaves the list usable; asking again stays possible. */
export const LocationRefused: Story = {
  args: { museums: ITALY },
  parameters: { nextjs: { navigation: { query: {} } } },
  beforeEach: () => {
    sessionStorage.removeItem('aa-plan-visit')
    return locateAnswers('refused')
  },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Find museums near me' }))
    await expect(
      await canvas.findByText('Your location is not available. Pick a museum from the list.'),
    ).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Find museums near me' })).toBeEnabled()
    await userEvent.click(canvas.getByRole('combobox', { name: 'Museum' }))
    await userEvent.click(await screen.findByRole('option', { name: /Galleria Borghese/ }))
    await expect(canvas.getByRole('combobox', { name: 'Museum' })).toHaveValue(
      'Galleria Borghese, Roma',
    )
  },
}
