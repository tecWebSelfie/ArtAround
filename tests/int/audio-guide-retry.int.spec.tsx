// @vitest-environment jsdom
// Regression: a guide room whose one-shot agent dispatch was lost (the local
// LiveKit server skipped a worker reporting high CPU load) left the visitor in
// a silent "Listening…" room. The hook must notice no agent joined and retry
// with a fresh room. LiveKit's client and the token route are the boundary.
import { act, cleanup, renderHook } from '@testing-library/react'
import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'

const rooms: FakeRoom[] = []
// Rooms created in order get an agent only if listed here.
let agentInRoom: boolean[] = []

class FakeRoom extends EventEmitter {
  remoteParticipants = new Map<
    string,
    { identity: string; isAgent: boolean; audioTrackPublications: Map<string, unknown> }
  >()
  localParticipant = {
    identity: 'visitor-1',
    setMicrophoneEnabled: vi.fn(async () => undefined),
    performRpc: vi.fn(async () => 'ok'),
  }
  disconnect = vi.fn(async () => undefined)
  startAudio = vi.fn(async () => undefined)
  registerTextStreamHandler = vi.fn()
  constructor() {
    super()
    rooms.push(this)
  }
  async connect() {
    if (agentInRoom[rooms.indexOf(this)])
      this.remoteParticipants.set('agent', {
        identity: 'agent',
        isAgent: true,
        audioTrackPublications: new Map(),
      })
  }
}

vi.mock('livekit-client', () => ({
  Room: FakeRoom,
  RoomEvent: {
    TrackSubscribed: 'trackSubscribed',
    TrackUnsubscribed: 'trackUnsubscribed',
    ParticipantAttributesChanged: 'participantAttributesChanged',
    ParticipantConnected: 'participantConnected',
    Disconnected: 'disconnected',
  },
  Track: { Kind: { Audio: 'audio' } },
}))

afterEach(() => {
  cleanup()
  rooms.length = 0
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function stubToken() {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify({ server_url: 'ws://lk', participant_token: 't' }), {
        status: 200,
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('audio guide room retry', () => {
  it('opens a new room when no agent joins the first one', async () => {
    vi.useFakeTimers()
    rooms.length = 0
    agentInRoom = [false, true]
    const fetchMock = stubToken()
    const { useAudioGuide } = await import('@/features/assistant/hooks/use-audio-guide')
    const { result } = renderHook(() => useAudioGuide('content-1', 'en'))

    act(() => result.current.toggleMic())
    // The client waits 10 s for the agent of each room before giving up on it.
    await vi.waitFor(() => expect(rooms).toHaveLength(1))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await vi.waitFor(() => expect(result.current.phase).toBe('live'))

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(rooms[0]?.disconnect).toHaveBeenCalled()
    expect(rooms[1]?.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(true)
    expect(result.current.phase).toBe('live')
  })

  it('reports the guide unavailable when no agent ever joins', async () => {
    vi.useFakeTimers()
    rooms.length = 0
    agentInRoom = [false, false]
    stubToken()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { useAudioGuide } = await import('@/features/assistant/hooks/use-audio-guide')
    const { result } = renderHook(() => useAudioGuide('content-1', 'en'))

    act(() => result.current.toggleMic())
    await vi.waitFor(() => expect(rooms).toHaveLength(1))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await vi.waitFor(() => expect(rooms).toHaveLength(2))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await vi.waitFor(() => expect(result.current.phase).toBe('error'))

    expect(rooms).toHaveLength(2)
    expect(
      rooms.every((room) => room.localParticipant.setMicrophoneEnabled.mock.calls.length === 0),
    ).toBe(true)
    expect(result.current.phase).toBe('error')
  })
})
