// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useVoiceAssistant } from '@/features/assistant/hooks/use-voice-assistant'

/**
 * Regression: on a weak connection the voice model didn't download and the
 * assistant said "Allow the microphone", which the visitor already had.
 */

const start = vi.hoisted(() => vi.fn())
const loadVadModule = vi.hoisted(() => vi.fn())
vi.mock('@/features/assistant/lib/vad-module', () => ({ loadVadModule, prewarmVad: () => {} }))

beforeEach(() => {
  vi.stubGlobal('navigator', { mediaDevices: {} })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  loadVadModule.mockResolvedValue({
    MicVAD: { new: async () => ({ start, pause: async () => {}, destroy: async () => {} }) },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** What the visitor is told when the first tap fails. */
async function failedTap() {
  const onError = vi.fn()
  const { result } = renderHook(() =>
    useVoiceAssistant({
      commands: [],
      context: '',
      language: 'en',
      speech: { speaking: false, stop: vi.fn(), speak: vi.fn(), level: { current: 0 } } as never,
      onTurn: vi.fn(),
      onError,
    }),
  )
  await act(() => result.current.press())
  expect(result.current.state).toBe('ready')
  return onError.mock.calls
}

it('does not blame the microphone when the voice model fails to download', async () => {
  loadVadModule.mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'))
  expect(await failedTap()).toEqual([['request']])
})

it('asks for the microphone when it was refused', async () => {
  start.mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'))
  expect(await failedTap()).toEqual([['mic']])
})
