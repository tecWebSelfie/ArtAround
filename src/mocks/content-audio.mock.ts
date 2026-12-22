/**
 * Storybook fixtures for a content's recording (`/api/content-audio/[id]`): a
 * silent one that is ready at once, and a browser that lets media "play".
 */

import { http, HttpResponse } from 'msw'
import { spyOn } from 'storybook/test'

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

/** The recording is ready: its check says so, and its file is the silent WAV. */
export const readyAudioHandler = http.get('*/api/content-audio/:id', ({ request }) =>
  new URL(request.url).searchParams.has('check')
    ? HttpResponse.json({ status: 'ready' })
    : HttpResponse.arrayBuffer(silentWav(), { headers: { 'Content-Type': 'audio/wav' } }),
)

/** `/api/speech` answers any text with the silent WAV. */
export const speechHandler = http.post('*/api/speech', () =>
  HttpResponse.arrayBuffer(silentWav(), { headers: { 'Content-Type': 'audio/wav' } }),
)

/**
 * The test browser refuses to play media: stand in for play/pause so a
 * player's state and events behave as in a visitor's browser. For
 * `beforeEach`; returns the restore.
 */
export function stubMediaPlayback() {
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
}
