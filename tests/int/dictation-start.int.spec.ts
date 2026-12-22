// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDictation } from '@/hooks/use-dictation'

/**
 * Dictation where the browser has no speech recognition (Firefox): it records
 * once the visitor allows the microphone. Until they answer nothing shows on
 * the button, so it gets tapped again, or the page is left.
 */
function microphone() {
  const streams: { stop: ReturnType<typeof vi.fn> }[] = []
  const allow: (() => void)[] = []
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: () =>
        new Promise((resolve) =>
          allow.push(() => {
            const track = { stop: vi.fn() }
            streams.push(track)
            resolve({ getTracks: () => [track] })
          }),
        ),
    },
  })
  vi.stubGlobal(
    'MediaRecorder',
    class {
      mimeType = 'audio/webm'
      start() {}
      stop() {}
    },
  )
  return { streams, allow }
}

describe('starting to dictate', () => {
  afterEach(() => vi.unstubAllGlobals())

  // Regression: each tap opened its own recording, and the first one's
  // microphone was never released.
  it('opens the microphone once when tapped again before it is allowed', async () => {
    const { allow } = microphone()
    const { result } = renderHook(() => useDictation(() => {}, 'it'))
    await act(async () => {
      void result.current.toggle()
      void result.current.toggle()
    })
    expect(allow).toHaveLength(1)
    await act(async () => allow[0]!())
    expect(result.current.state).toBe('recording')
  })

  // Regression: the microphone stayed on after the page was gone.
  it('releases a microphone allowed after the page was left', async () => {
    const { allow, streams } = microphone()
    const { result, unmount } = renderHook(() => useDictation(() => {}, 'it'))
    await act(async () => void result.current.toggle())
    unmount()
    await act(async () => allow[0]!())
    expect(streams[0]!.stop).toHaveBeenCalled()
  })
})
