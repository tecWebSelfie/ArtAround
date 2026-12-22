// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useSpeech } from '@/features/assistant/hooks/use-speech'

const played: FakeAudio[] = []
class FakeAudio {
  onended?: () => void
  onpause?: () => void
  play = async () => void played.push(this)
  pause = () => this.onpause?.()
}
/** Settled by the visitor's first tap: until then the browser blocks audio. */
let tap: PromiseWithResolvers<void>
class FakeAudioContext {
  destination = {}
  createAnalyser = () => ({ connect() {}, getByteTimeDomainData() {} })
  createMediaElementSource = () => ({ connect() {} })
  resume = () => tap.promise
}
vi.stubGlobal('Audio', FakeAudio)
vi.stubGlobal('AudioContext', FakeAudioContext)
vi.stubGlobal('requestAnimationFrame', () => 0)
vi.stubGlobal('fetch', async () => new Response('sound'))
URL.createObjectURL = () => 'blob:sound'
URL.revokeObjectURL = vi.fn()
afterEach(() => {
  cleanup()
  played.length = 0
})

/**
 * Regression: directions spoken before the visitor's first tap wait for the
 * browser to allow audio; at the tap every one of them played at once, also
 * those already replaced or stopped.
 */
it('plays only the last sentence once the browser allows audio', async () => {
  tap = Promise.withResolvers<void>()
  const { result } = renderHook(() => useSpeech())
  await act(async () => {
    void result.current.speak('Turn left').catch(() => {})
    await new Promise((resolve) => setTimeout(resolve, 20))
    void result.current.speak('Turn right').catch(() => {})
    await new Promise((resolve) => setTimeout(resolve, 20))
    tap.resolve()
  })
  await waitFor(() => expect(played).toHaveLength(1))
})

it('stays silent when stopped before the browser allows audio', async () => {
  tap = Promise.withResolvers<void>()
  const { result } = renderHook(() => useSpeech())
  await act(async () => {
    void result.current.speak('Turn left').catch(() => {})
    await new Promise((resolve) => setTimeout(resolve, 20))
    result.current.stop()
    tap.resolve()
  })
  expect(played).toHaveLength(0)
  expect(result.current.speaking).toBe(false)
})
