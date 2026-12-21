import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { http, HttpResponse } from 'msw'
import { expect, spyOn, userEvent, waitFor } from 'storybook/test'
import { useState } from 'react'
import { useVoiceSlot } from '@/features/assistant/lib/voice-slot'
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

/** Switching the reader replaces a still-preparing recording rather than reusing its player. */
export const SwitchReaderWhilePreparing: Story = {
  render: (args) => {
    const [age, setAge] = useState(5)
    return (
      <>
        <button type="button" onClick={() => setAge(8)}>
          Read for age eight
        </button>
        <ContentAudioButton
          {...args}
          version={{ kind: 'version', difficulty: 'easy', seconds: 60, audience: 'children', age }}
        />
      </>
    )
  },
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/content-audio/:id', ({ request }) => {
          const { age } = JSON.parse(new URL(request.url).searchParams.get('version')!)
          return HttpResponse.json(
            { status: age === 5 ? 'pending' : 'unavailable' },
            { status: age === 5 ? 202 : 503 },
          )
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Listen$/ }))
    await expect(await canvas.findByRole('button', { name: 'Preparing the audio' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Read for age eight' }))
    await waitFor(() => expect(canvas.getByRole('button', { name: /^Listen$/ })).toBeEnabled())
    await userEvent.click(canvas.getByRole('button', { name: /^Listen$/ }))
    await expect(await canvas.findByRole('button', { name: 'Audio not available' })).toBeDisabled()
  },
}

/** A short silent WAV standing in for the stored recording (no real speech in stories). */
function silentWav(seconds = 30, rate = 8000) {
  const samples = seconds * rate
  const view = new DataView(new ArrayBuffer(44 + samples))
  // WAV chunk tags are plain ASCII: one byte per character.
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, rate, true)
  view.setUint32(28, rate, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true) // 8-bit: 128 is silence
  text(36, 'data')
  view.setUint32(40, samples, true)
  for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128)
  return view.buffer
}

/**
 * The audio is ready: "Listen" gives way to the audio-guide bar (back 10
 * seconds, play/pause, timeline, close); closing it brings "Listen" back.
 */
export const AudioGuideBar: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/content-audio/:id', ({ request }) =>
          new URL(request.url).searchParams.has('check')
            ? HttpResponse.json({ status: 'ready' })
            : HttpResponse.arrayBuffer(silentWav(), { headers: { 'Content-Type': 'audio/wav' } }),
        ),
      ],
    },
  },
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
  // The test browser refuses to play media: stand in for play/pause so the
  // bar's play state and events behave as in a visitor's browser.
  beforeEach: () => {
    const setPaused = (media: HTMLMediaElement, paused: boolean) => {
      Object.defineProperty(media, 'paused', { configurable: true, get: () => paused })
      media.dispatchEvent(new Event(paused ? 'pause' : 'play'))
    }
    // Storybook's spies keep the originals and put them back on restore.
    const play = spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      setPaused(this, false)
      return Promise.resolve()
    })
    const pause = spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      setPaused(this, true)
    })
    return () => {
      play.mockRestore()
      pause.mockRestore()
    }
  },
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
