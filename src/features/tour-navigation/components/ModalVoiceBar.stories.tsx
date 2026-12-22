import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { http, HttpResponse } from 'msw'
import { expect, fn, waitFor } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { ContentExpansion } from '@/features/content-expansion/components/ContentExpansion'
import { AskProvider } from '@/features/content-expansion/lib/ask-context'
import { readyAudioHandler, speechHandler, stubMediaPlayback } from '@/mocks/content-audio.mock'
import { ContentVoiceBar, VoiceBar } from './ModalVoiceBar'

/**
 * The voice bar at the foot of the map's modals, under the text whose answers
 * it asks for, as in `NavigationModal`. The guide is fixed by each story (no
 * LiveKit room) and the recording is a silent file.
 */
const guide = {
  phase: 'off' as const,
  micOn: false,
  agentState: null,
  heard: '',
  reply: '',
  toggleMic: fn(),
  end: fn(),
}
const meta = {
  title: 'Tour navigation/Voice bar',
  component: VoiceBar,
  args: { audioUrl: '/api/content-audio/c?locale=en', guide },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <AskProvider>
          <div style={{ maxWidth: 440 }}>
            <p>The text of the stop.</p>
            <ContentExpansion target="contents" id="c" />
            <Story />
          </div>
        </AskProvider>
      </ModelGenerationProviders>
    ),
  ],
  parameters: {
    nextjs: { navigation: { segments: [['lng', 'en']], query: {} } },
    msw: { handlers: [readyAudioHandler] },
  },
} satisfies Meta<typeof VoiceBar>
export default meta
type Story = StoryObj<typeof meta>

const LISTEN = 'Listen to the text'
const ASK = 'Ask a question'

/** Two named halves and nothing else: the ideas wait for the question. */
export const AtRest: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: LISTEN })).toBeVisible()
    await expect(canvas.getByRole('button', { name: ASK })).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'What does it mean?' })).toBeNull()
    await expect(canvas.queryByRole('textbox')).toBeNull()
  },
}

/** Listening opens the player; asking folds and pauses it, and it goes on from there. */
export const Listening: Story = {
  beforeEach: stubMediaPlayback,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: LISTEN }))
    await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
    await expect(canvas.getByRole('slider', { name: 'Position in the audio' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Back 10 seconds' })).toBeVisible()
    const file = document.querySelector('audio')
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(await canvas.findByRole('textbox', { name: 'Write a question' })).toBeVisible()
    await waitFor(() => expect(file?.paused).toBe(true))
    await userEvent.click(canvas.getByRole('button', { name: LISTEN }))
    await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
    // The same element, so the visitor's place in the recording is kept.
    await expect(document.querySelector('audio')).toBe(file)
  },
}

/** The reading over, the bar goes back to rest on its own. */
export const RestsWhenTheReadingEnds: Story = {
  beforeEach: stubMediaPlayback,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: LISTEN }))
    await canvas.findByRole('button', { name: 'Pause' })
    document.querySelector('audio')?.dispatchEvent(new Event('ended'))
    await expect(await canvas.findByRole('button', { name: LISTEN })).toBeVisible()
    await expect(canvas.getByRole('button', { name: ASK })).toHaveTextContent(ASK)
  },
}

/** "Tell me more" is open, and the visitor has the voice assistant on. */
const tellMeMore = {
  nextjs: { navigation: { segments: [['lng', 'en']], query: { more: 'more' } } },
  msw: {
    handlers: [
      readyAudioHandler,
      speechHandler,
      http.post(
        '*/api/expand',
        () =>
          new HttpResponse('Botticelli painted hundreds of different flowers in the grass.', {
            headers: { 'Content-Type': 'text/plain' },
          }),
      ),
    ],
  },
}
const assistantOn = () => {
  localStorage.setItem('aa-assistant', 'true')
  const restore = stubMediaPlayback()
  return () => {
    restore()
    localStorage.removeItem('aa-assistant')
  }
}

/** The assistant reads the new text by itself: the bar opens for it, then rests again. */
export const ReadsTellMeMore: Story = {
  beforeEach: assistantOn,
  parameters: tellMeMore,
  play: async ({ canvas }) => {
    await expect(await canvas.findByText(/hundreds of different flowers/)).toBeVisible()
    await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Back 10 seconds' })).toBeVisible()
    await expect(canvas.getByText('Tell me more: part 1 of 1')).toBeVisible()
    // Only the new text: the recording of the stop was not asked for.
    await expect(document.querySelector('audio')?.src).toMatch(/^blob:/)
  },
}

/** Its reading over, the bar rests, and "Listen" still starts from the stop's own text. */
export const RestsAfterTellMeMore: Story = {
  beforeEach: assistantOn,
  parameters: { ...tellMeMore, visual: { disable: true } },
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('button', { name: 'Pause' })
    document.querySelector('audio')?.dispatchEvent(new Event('ended'))
    const listen = await canvas.findByRole('button', { name: LISTEN })
    await expect(canvas.getByRole('button', { name: ASK })).toHaveTextContent(ASK)
    await userEvent.click(listen)
    await canvas.findByRole('button', { name: 'Pause' })
    await expect(document.querySelector('audio')?.src).toContain('/api/content-audio/')
  },
}

/** During a conversation nothing starts reading over the guide. */
export const NeverReadsOverTheGuide: Story = {
  args: { guide: { ...guide, phase: 'live', micOn: true, agentState: 'listening' } },
  beforeEach: assistantOn,
  parameters: { ...tellMeMore, visual: { disable: true } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText(/hundreds of different flowers/)).toBeVisible()
    await expect(canvas.getByRole('button', { name: LISTEN })).toBeEnabled()
    await expect(document.querySelector('audio')).toBeNull()
  },
}

/** No speech on the server: the half says so, turns off, and leaves the room to the question. */
export const NoAudio: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/content-audio/:id', () =>
          HttpResponse.json({ status: 'unavailable' }, { status: 503 }),
        ),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: LISTEN }))
    await expect(await canvas.findByRole('button', { name: 'Audio not available' })).toBeDisabled()
    await expect(canvas.getByRole('button', { name: ASK })).toHaveTextContent(ASK)
  },
}

/** An empty question left behind folds; one with words in it stays. */
export const FoldsWhenLeftEmpty: Story = {
  play: async ({ canvas, userEvent }) => {
    const field = () => canvas.queryByRole('textbox', { name: 'Write a question' })
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(field()).toBeVisible()
    await userEvent.click(canvas.getByText('The text of the stop.'))
    await expect(field()).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    field()?.focus()
    await userEvent.keyboard('{Escape}')
    await expect(field()).toBeNull()
    await expect(canvas.getByRole('button', { name: ASK })).toHaveFocus()
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await userEvent.type(field()!, 'Who')
    await userEvent.click(canvas.getByText('The text of the stop.'))
    await expect(field()).toHaveValue('Who')
  },
}

/** The request bodies sent, newest last. */
let asked: { kind: string; question?: string; earlier?: unknown[] }[] = []

/**
 * A written question is answered in the text, under the question as a small
 * line; a follow-up sends the earlier answer as context, and an asked idea
 * leaves the row.
 */
export const AskAQuestion: Story = {
  beforeEach: () => {
    asked = []
  },
  parameters: {
    msw: {
      handlers: [
        http.post('*/api/expand', async ({ request }) => {
          const body = (await request.json()) as { request: (typeof asked)[number] }
          asked.push(body.request)
          return new HttpResponse(`Answer ${asked.length}: from the museum's text.`, {
            headers: { 'Content-Type': 'text/plain' },
          })
        }),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    const field = canvas.getByRole('textbox', { name: 'Write a question' })
    // Nothing written: the way in is talking. With words, it is sending them.
    await expect(canvas.getByRole('button', { name: 'Talk to the guide' })).toBeVisible()
    await userEvent.type(field, 'Who made it?')
    await userEvent.click(canvas.getByRole('button', { name: 'Ask' }))
    await expect(await canvas.findByText("Answer 1: from the museum's text.")).toBeVisible()
    await expect(canvas.getByRole('region', { name: 'Who made it?' })).toBeVisible()
    await expect(field).toHaveValue('')
    await waitFor(() =>
      expect(canvas.getByRole('button', { name: 'What does it mean?' })).toBeEnabled(),
    )
    await userEvent.click(canvas.getByRole('button', { name: 'What does it mean?' }))
    await expect(await canvas.findByText("Answer 2: from the museum's text.")).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'What does it mean?' })).toBeNull()
    await expect(asked[1]?.earlier).toEqual([
      { question: 'Who made it?', answer: "Answer 1: from the museum's text." },
    ])
  },
}

/** In conversation: whose turn it is, the last exchange in writing, and the way out. */
export const Talking: Story = {
  args: {
    guide: {
      ...guide,
      phase: 'live',
      micOn: true,
      agentState: 'speaking',
      heard: 'Why is the woman on the right covered in flowers?',
      reply: 'That is Flora, the goddess of spring: the flowers bloom on her dress.',
    },
  },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(canvas.getByText('The guide is answering…')).toBeVisible()
    await expect(canvas.getByText(/goddess of spring/)).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Mute' }))
    await expect(args.guide?.toggleMic).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Finish' }))
    await expect(args.guide?.end).toHaveBeenCalled()
    await expect(canvas.getByRole('button', { name: ASK })).toHaveFocus()
  },
}

/** Muted: the conversation stays open, says so, and a tap opens the microphone again. */
export const Muted: Story = {
  args: { guide: { ...guide, phase: 'live', agentState: 'listening' } },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(canvas.getByText('Microphone off')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Finish' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Unmute' }))
    await expect(args.guide?.toggleMic).toHaveBeenCalled()
    // Muted is not left behind: only "Finish" closes a conversation.
    await userEvent.click(canvas.getByText('The text of the stop.'))
    await expect(canvas.getByRole('button', { name: 'Finish' })).toBeVisible()
  },
}

export const GuideUnavailable: Story = {
  args: { guide: { ...guide, phase: 'error' } },
  parameters: { visual: { disable: true } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(canvas.getByRole('status')).toHaveTextContent("The guide isn't available")
    // Writing still works.
    await expect(canvas.getByRole('textbox', { name: 'Write a question' })).toBeVisible()
  },
}

/** A work has no text to hear and no guide: only written questions. */
export const Work: Story = {
  args: { audioUrl: undefined, guide: undefined },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole('button', { name: LISTEN })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: ASK }))
    await expect(canvas.queryByRole('button', { name: 'Talk to the guide' })).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Ask' })).toBeDisabled()
  },
}

let audioVersion: unknown
/** The recording is the version on screen, exact age included. */
export const HearsTheVersionOnScreen: Story = {
  render: () => <ContentVoiceBar content={{ id: 'c', difficulty: 'hard', durationSeconds: 2 }} />,
  parameters: {
    visual: { disable: true },
    nextjs: {
      navigation: { segments: [['lng', 'en']], query: { audience: 'children', age: '5' } },
    },
    msw: {
      handlers: [
        http.get('*/api/content-audio/:id', ({ request }) => {
          audioVersion = JSON.parse(new URL(request.url).searchParams.get('version') ?? 'null')
          return HttpResponse.json({ status: 'unavailable' }, { status: 503 })
        }),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: LISTEN }))
    await canvas.findByRole('button', { name: 'Audio not available' })
    await expect(audioVersion).toEqual({
      kind: 'version',
      difficulty: 'easy',
      seconds: 3,
      audience: 'children',
      age: 5,
    })
  },
}
