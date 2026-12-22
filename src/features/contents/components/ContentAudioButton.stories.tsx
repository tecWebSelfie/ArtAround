import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { http, HttpResponse } from 'msw'
import { expect, userEvent } from 'storybook/test'
import { useState } from 'react'
import { useVoiceSlot } from '@/features/assistant/lib/voice-slot'
import { readyAudioHandler, stubMediaPlayback } from '@/mocks/content-audio.mock'
import { ContentAudioButton } from './ContentAudioButton'

/**
 * "Listen" next to a content's text (`/api/content-audio/[id]`). The route
 * is mocked: these stories only check what the button shows while the audio
 * is unavailable, never play real speech.
 */
const meta = {
  title: 'Mantine/ContentAudioButton',
  component: ContentAudioButton,
  args: { contentId: 'content-1' },
} satisfies Meta<typeof ContentAudioButton>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('button', { name: 'Listen' })).resolves.toBeTruthy()
  },
}

/** No speech API key on the server: the button says so and turns off. */
export const Unavailable: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/content-audio/:id', () =>
          HttpResponse.json({ status: 'unavailable' }, { status: 503 }),
        ),
      ],
    },
  },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Listen' }))
    const button = await canvas.findByRole('button', { name: 'Audio not available' })
    await expect(button).toBeDisabled()
  },
}

/**
 * The audio is ready: "Listen" gives way to the audio-guide bar (back 10
 * seconds, play/pause, timeline, close); closing it brings "Listen" back.
 */
export const AudioGuideBar: Story = {
  parameters: { msw: { handlers: [readyAudioHandler] } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Listen' }))
    const bar = await canvas.findByRole('group', { name: 'Audio guide' })
    await expect(bar).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Back 10 seconds' })).toBeVisible()
    await expect(canvas.getByRole('slider', { name: 'Position in the audio' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: /^(Play|Pause)$/ })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Close the player' }))
    await expect(await canvas.findByRole('button', { name: 'Listen' })).toBeEnabled()
    await expect(canvas.queryByRole('group', { name: 'Audio guide' })).toBeNull()
  },
}

/** Stands in for the conversational guide (`useAudioGuide`): it holds the voice while unmuted. */
function FakeGuide() {
  const [unmuted, setUnmuted] = useState(false)
  const slot = useVoiceSlot(() => setUnmuted(false))
  return (
    <button
      type="button"
      onClick={() => {
        slot.claim()
        setUnmuted(true)
      }}
    >
      {unmuted ? 'Guide unmuted' : 'Unmute the guide'}
    </button>
  )
}

/**
 * One voice at a time with the conversational guide (voice-slot.ts): unmuting
 * the guide pauses the bar where it is, and playing the bar mutes the guide.
 */
export const OneVoiceWithTheGuide: Story = {
  render: (args) => (
    <>
      <FakeGuide />
      <ContentAudioButton {...args} />
    </>
  ),
  parameters: AudioGuideBar.parameters,
  beforeEach: stubMediaPlayback,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Unmute the guide' }))
    // Pressing Listen takes the voice at once: the guide is muted.
    await userEvent.click(await canvas.findByRole('button', { name: 'Listen' }))
    await expect(await canvas.findByRole('button', { name: 'Unmute the guide' })).toBeVisible()
    await canvas.findByRole('group', { name: 'Audio guide' })
    await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
    // Unmuting the guide pauses the bar, which stays open.
    await userEvent.click(canvas.getByRole('button', { name: 'Unmute the guide' }))
    await expect(await canvas.findByRole('button', { name: 'Play' })).toBeVisible()
    await expect(canvas.getByRole('group', { name: 'Audio guide' })).toBeVisible()
    // Playing again mutes the guide.
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Unmute the guide' })).toBeVisible()
  },
}
