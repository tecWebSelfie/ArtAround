import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { Button } from '@mantine/core'
import { useState } from 'react'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import type { DirectionStep } from '@/features/tour-navigation/lib/tour-directions'
import { DirectionsBar } from './DirectionsBar'

// The steps `buildDirections` produces for foyer → archaeology on the
// realistic fixture museum (see tests/int/tour-guidance.int.spec.ts).
const steps: DirectionStep[] = [
  { kind: 'start', room: 'Foyer e biglietteria', metres: 3, from: 0 },
  {
    kind: 'enter',
    room: 'Galleria di distribuzione',
    door: 'Accesso alle collezioni',
    turn: 'right',
    metres: 11,
    from: 3,
  },
  {
    kind: 'enter',
    room: 'Archeologia',
    door: 'Ingresso archeologia',
    turn: 'left',
    metres: 3,
    from: 14,
  },
  { kind: 'arrive', side: 'left', from: 15 },
]

const meta = {
  title: 'Tour Navigation/Directions Bar',
  component: DirectionsBar,
  // Supplies the i18next instance (interpolated English fallbacks).
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  args: {
    steps,
    current: 0,
    onCurrentChange: fn(),
    destination: 'Attic amphora',
    status: null,
  },
  // Stateful wrapper so the arrows really move between steps.
  render: function Render(args) {
    const [current, setCurrent] = useState(args.current)
    return (
      <div style={{ width: 320 }}>
        <DirectionsBar
          {...args}
          current={current}
          onCurrentChange={(index) => {
            setCurrent(index)
            args.onCurrentChange(index)
          }}
        />
      </div>
    )
  },
} satisfies Meta<typeof DirectionsBar>
export default meta
type Story = StoryObj<typeof meta>

export const FirstStep: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Start in Foyer e biglietteria')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Previous step' })).toBeDisabled()
  },
}

export const NextStepWithArrow: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Next step' }))
    await expect(args.onCurrentChange).toHaveBeenCalledWith(1)
    await expect(
      canvas.getByText('Turn right through Accesso alle collezioni into Galleria di distribuzione'),
    ).toBeVisible()
    await expect(canvas.getByText(/Step 2 of 4/)).toBeVisible()
  },
}

export const Arrival: Story = {
  args: { current: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Attic amphora is on your left')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Next step' })).toBeDisabled()
  },
}

export const AllStepsModal: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Show all directions' }))
    const body = within(canvasElement.ownerDocument.body)
    const dialog = await body.findByRole('dialog', { name: 'Directions to Attic amphora' })
    await expect(
      within(dialog).getByText('Turn left through Ingresso archeologia into Archeologia'),
    ).toBeVisible()
    // Choosing a step in the list jumps the bar to it and closes the modal.
    await userEvent.click(within(dialog).getByText('Attic amphora is on your left'))
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
    await expect(canvas.getByText('Attic amphora is on your left')).toBeVisible()
  },
}

export const TourCompleted: Story = {
  args: { status: 'complete', steps: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Tour completed')
  },
}

/** A tour with a quiz offers it right in the "Tour completed" state (hidden for group guests). */
export const TourCompletedWithQuiz: Story = {
  args: {
    status: 'complete',
    steps: [],
    action: (
      <Button size="compact-sm" onClick={fn()}>
        Take the quiz
      </Button>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Tour completed')
    await expect(canvas.getByRole('button', { name: 'Take the quiz' })).toBeVisible()
  },
}

export const NoRoute: Story = {
  args: { status: 'unavailable', steps: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No route available between these objects')).toBeVisible()
  },
}

/** Stairs on the only way there, with the wheelchair route on. */
export const NoStepFreeRoute: Story = {
  args: { status: 'no-step-free-route', steps: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No step-free route to this destination')).toBeVisible()
  },
}

export const NeedsPosition: Story = {
  args: {
    status: 'no-position',
    steps: [],
    onSearch: fn(),
  },
  play: async ({ canvas, args }) => {
    const cta = canvas.getByRole('button', { name: 'Where are you starting from?' })
    await userEvent.click(cta)
    await expect(args.onSearch).toHaveBeenCalled()
  },
}

/** Once the position is set, a free visit with no destination asks for one next. */
export const NeedsDestination: Story = {
  args: {
    status: 'no-destination',
    steps: [],
    onSearch: fn(),
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Choose where to go from search' }))
    await expect(args.onSearch).toHaveBeenCalled()
  },
}

/**
 * "Where are you?" opened (`PositionPrompt`): the `no-position` state when
 * the page passes `positionPrompt`. Stateful, so "Hide" really folds it into
 * the one-line call and a tap on that line opens it again.
 */
const promptRender: Story['render'] = function Render(args) {
  const [opened, setOpened] = useState(true)
  const prompt = args.positionPrompt
  return (
    <div style={{ width: 360 }}>
      <DirectionsBar
        {...args}
        positionPrompt={prompt && { ...prompt, opened, onOpenedChange: setOpened }}
      />
    </div>
  )
}

const promptArgs = (entrances: { id: string; name: string }[]) => ({
  status: 'no-position' as const,
  steps: [],
  onSearch: fn(),
  positionPrompt: {
    opened: true,
    onOpenedChange: fn(),
    entrances,
    onEntrance: fn(),
    onScan: fn(),
  },
})

/** One entrance: a single "Start from …" confirms it as the position. */
export const WhereAreYou: Story = {
  args: promptArgs([{ id: 'entrance-main', name: 'Main entrance' }]),
  render: promptRender,
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('region', { name: 'Where are you starting from?' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Start from Main entrance' }))
    await expect(args.positionPrompt?.onEntrance).toHaveBeenCalledWith('entrance-main')
    await userEvent.click(canvas.getByRole('button', { name: 'Scan the QR code by a work' }))
    await expect(args.positionPrompt?.onScan).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Pick the work in front of you' }))
    await expect(args.onSearch).toHaveBeenCalled()
  },
}

/**
 * On a phone held sideways the answers share one row instead of stacking:
 * stacked, the question left ~40px of the map it asks about.
 */
export const WhereAreYouSideways: Story = {
  args: {
    ...promptArgs([{ id: 'entrance-main', name: 'Main entrance' }]),
  },
  parameters: {
    viewport: {
      options: {
        sideways: { name: 'Phone held sideways', styles: { width: '740px', height: '340px' } },
      },
    },
  },
  globals: { viewport: { value: 'sideways' } },
  render: (args) => <DirectionsBar {...args} />,
  play: async ({ canvas }) => {
    const rows = ['Start from Main entrance', 'Pick the work in front of you'].map(
      (name) => canvas.getByRole('button', { name }).getBoundingClientRect().top,
    )
    await expect(rows[1]).toBe(rows[0])
  },
}

/** Several entrances: one button per entrance, so the visitor says which one. */
export const WhereAreYouSeveralEntrances: Story = {
  args: promptArgs([
    { id: 'entrance-main', name: 'Via delle Belle Arti' },
    { id: 'entrance-garden', name: 'Garden entrance' },
  ]),
  render: promptRender,
  play: async ({ canvas, args }) => {
    const entrances = canvas.getByRole('group', { name: 'Entrances' })
    await expect(within(entrances).getAllByRole('button')).toHaveLength(2)
    await userEvent.click(
      within(entrances).getByRole('button', { name: 'Start from Garden entrance' }),
    )
    await expect(args.positionPrompt?.onEntrance).toHaveBeenCalledWith('entrance-garden')
  },
}

/** "Hide" folds it into the one-line call, whose tap opens it again. */
export const WhereAreYouFolded: Story = {
  args: promptArgs([]),
  render: promptRender,
  play: async ({ canvas }) => {
    // A map with no entrance marker offers the QR code and search only.
    await expect(canvas.queryByRole('group', { name: 'Entrances' })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Hide' }))
    await expect(canvas.queryByRole('region', { name: 'Where are you starting from?' })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Where are you starting from?' }))
    await expect(canvas.getByRole('region', { name: 'Where are you starting from?' })).toBeVisible()
  },
}
