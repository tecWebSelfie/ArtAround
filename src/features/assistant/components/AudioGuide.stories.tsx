import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { Group } from '@mantine/core'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { expect, fn, userEvent } from 'storybook/test'
import { AudioGuideControls } from './AudioGuide'

/**
 * The conversational audio guide's controls beside "Listen", without a LiveKit
 * room: each story fixes what the guide is doing. Rendered in a wrapping
 * `Group`, as in the content modal, so the panel takes its own line.
 */
const meta = {
  title: 'Assistant/AudioGuide',
  component: AudioGuideControls,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Group gap="xs" maw={520}>
          <Story />
        </Group>
      </ModelGenerationProviders>
    ),
  ],
  args: {
    guide: {
      phase: 'off',
      micOn: false,
      agentState: null,
      heard: '',
      reply: '',
      toggleMic: fn(),
      end: fn(),
    },
  },
} satisfies Meta<typeof AudioGuideControls>
export default meta
type Story = StoryObj<typeof meta>

/** Before the first unmute: one calm pill, nothing else. */
export const Off: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Talk to the guide' }))
    await expect(args.guide.toggleMic).toHaveBeenCalled()
    await expect(canvas.queryByRole('status')).toBeNull()
  },
}

export const Connecting: Story = {
  args: { guide: { ...meta.args.guide, phase: 'connecting' } },
  parameters: { visual: { disable: true } },
}

/** Unmuted and waiting for the visitor's question. */
export const Listening: Story = {
  args: { guide: { ...meta.args.guide, phase: 'live', micOn: true, agentState: 'listening' } },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Listening…')
    await userEvent.click(canvas.getByRole('button', { name: 'Mute' }))
    await expect(args.guide.toggleMic).toHaveBeenCalled()
  },
}

/** Muted after a question: the reply stays on screen, nothing more is heard. */
export const MutedWithReply: Story = {
  args: {
    guide: {
      ...meta.args.guide,
      phase: 'live',
      agentState: 'speaking',
      heard: 'Why is the woman on the right covered in flowers?',
      reply:
        'That is Flora, the goddess of spring. Botticelli shows her a moment after Zephyr touches the nymph Chloris, who turns into Flora: the flowers spill from her mouth and bloom on her dress.',
    },
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Microphone off')
    await userEvent.click(canvas.getByRole('button', { name: 'End the conversation' }))
    await expect(args.guide.end).toHaveBeenCalled()
  },
}

export const Unavailable: Story = {
  args: { guide: { ...meta.args.guide, phase: 'error' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent("The guide isn't available")
  },
}
