// @vitest-environment jsdom
// "Tell me more" read by the voice bar's player (`useContentAudio`), on its
// own with the assistant on or after the recording: which chunk plays, in
// which voice, and what happens when the text on screen changes.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerExpansion } from '@/features/content-expansion/lib/read-aloud'
import { useContentAudio } from '@/features/contents/hooks/use-content-audio'

vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'it' }) }))

const spoken: { text: string; language?: string }[] = []
const removals: (() => void)[] = []

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/speech') {
        spoken.push(JSON.parse(String(init?.body)))
        return new Response('mp3')
      }
      return Response.json({ status: 'ready' })
    }),
  )
  URL.createObjectURL = () => `blob:${spoken.length}`
  URL.revokeObjectURL = () => undefined
})
afterEach(() => {
  cleanup()
  for (const remove of removals.splice(0)) remove()
  spoken.length = 0
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

/** A step on screen, below the ones already there. */
function open(text: string, done = true) {
  const id = Symbol(text)
  const element = document.body.appendChild(document.createElement('div'))
  const remove = registerExpansion(id, { element, paragraphs: text ? [text] : [], done })
  removals.push(remove)
  return { id, element, remove }
}

const bar = () => {
  const onDone = vi.fn()
  return { ...renderHook(() => useContentAudio('/audio?locale=it', onDone)), onDone }
}

describe('"Tell me more" in the voice bar', () => {
  it('reads a step after the recording with the voice of the page language', async () => {
    open('Primo passo.')
    const { result } = bar()
    await act(() => result.current.prepare())
    await act(() => result.current.playNext())
    expect(spoken).toEqual([{ text: 'Primo passo.', language: 'it' }])
  })

  it('starts from the step that opened, then rests without the recording', async () => {
    open('Primo passo.')
    const second = open('Secondo passo.')
    const { result, onDone } = bar()
    await act(async () => void result.current.readFrom(second.id))
    await vi.waitFor(() => expect(result.current.playing).toBe(true))
    expect(spoken.map((s) => s.text)).toEqual(['Secondo passo.'])
    await act(() => result.current.playNext())
    expect(result.current).toMatchObject({ state: 'idle', track: null, playing: false })
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('leaves a reading under way alone: it gets to the new step by itself', async () => {
    const { result } = bar()
    await act(() => result.current.prepare())
    const step = open('Nuovo passo.')
    let started = true
    act(() => void (started = result.current.readFrom(step.id)))
    expect(started).toBe(false)
    expect(result.current.track?.src).toBe('/audio?locale=it')
  })

  it('moves to another angle opened in place of the one being read', async () => {
    const more = open('Dimmi di più.')
    const { result } = bar()
    await act(async () => void result.current.readFrom(more.id))
    await vi.waitFor(() => expect(result.current.playing).toBe(true))
    // One commit: the old text leaves, the new one asks to be read.
    await act(async () => {
      more.remove()
      result.current.stopReading()
      result.current.readFrom(open('Curiosità.').id)
    })
    await vi.waitFor(() => expect(result.current.playing).toBe(true))
    expect(spoken.map((s) => s.text)).toEqual(['Dimmi di più.', 'Curiosità.'])
  })

  it('waits for an earlier step still being written, so none is skipped', async () => {
    const first = open('', false)
    open('Secondo passo.')
    const { result } = bar()
    await act(async () => void result.current.readFrom(first.id))
    expect(spoken).toEqual([])
    removals.push(
      registerExpansion(first.id, {
        element: first.element,
        paragraphs: ['Primo passo.'],
        done: true,
      }),
    )
    await vi.waitFor(() => expect(result.current.playing).toBe(true), 2_000)
    expect(spoken.map((s) => s.text)).toEqual(['Primo passo.'])
  })
})
