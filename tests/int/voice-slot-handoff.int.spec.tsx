// @vitest-environment jsdom
// Regressions from the PR #62 review: "one voice at a time" between the audio
// guide (`useAudioGuide`) and the Listen recording (`ContentAudioButton`),
// through the shared voice slot (`voice-slot.ts`).
//  - A muted guide can still be speaking its reply: Listen must cut it.
//  - Listen pressed while the guide is connecting: the guide opens muted.
//  - The guide unmuted while Listen waits for its audio: the recording must
//    not start over the guide once ready (the audio-guide bar opens paused).
//  - The session ended while its last steps run: it must stay ended.
// LiveKit's client, the token and audio routes and `Audio` are the boundary.
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'en' }) }))

const rooms: FakeRoom[] = []
// Each room's `connect` and `startAudio` wait on these when set.
let connectGate: Promise<void> | null = null
let startAudioGate: Promise<void> | null = null

class FakeRoom extends EventEmitter {
  remoteParticipants = new Map<
    string,
    { identity: string; isAgent: boolean; audioTrackPublications: Map<string, unknown> }
  >()
  localParticipant = {
    identity: 'visitor-1',
    setMicrophoneEnabled: vi.fn(async (_on: boolean) => undefined),
    performRpc: vi.fn(async (_request: { method: string }) => 'ok'),
  }
  disconnect = vi.fn(async () => undefined)
  startAudio = vi.fn(async () => {
    await startAudioGate
  })
  registerTextStreamHandler = vi.fn()
  constructor() {
    super()
    rooms.push(this)
  }
  async connect() {
    await connectGate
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

function deferred() {
  let resolve = () => undefined as void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

/** The guide token route, and the Listen audio check answering `audioStatus()`. */
function stubRoutes(audioStatus: () => Promise<string> = async () => 'ready') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.startsWith('/api/guide/token')
        ? json({ server_url: 'ws://lk', participant_token: 't' })
        : json({ status: await audioStatus() }),
    ),
  )
}

const plays: string[] = []
class FakeAudio extends EventTarget {
  paused = true
  ended = false
  currentTime = 0
  constructor(public src: string) {
    super()
  }
  async play() {
    plays.push(this.src)
    this.paused = false
  }
  pause() {
    this.paused = true
  }
}

afterEach(() => {
  cleanup()
  rooms.length = 0
  plays.length = 0
  connectGate = null
  startAudioGate = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const interrupts = (room: FakeRoom | undefined) =>
  room?.localParticipant.performRpc.mock.calls.filter(([r]) => r.method === 'interrupt') ?? []

async function liveGuide() {
  const { useAudioGuide } = await import('@/features/assistant/hooks/use-audio-guide')
  const guide = renderHook(() => useAudioGuide('content-1', 'en'))
  act(() => guide.result.current.toggleMic())
  return guide
}

describe('voice slot handoff between the guide and Listen', () => {
  it('Listen cuts the reply of a muted guide', async () => {
    stubRoutes()
    const { useVoiceSlot } = await import('@/features/assistant/lib/voice-slot')
    const guide = await liveGuide()
    await vi.waitFor(() => expect(guide.result.current.phase).toBe('live'))
    // Muted to hear the answer; the agent goes on speaking.
    act(() => guide.result.current.toggleMic())
    expect(guide.result.current.micOn).toBe(false)

    const listen = renderHook(() => useVoiceSlot(() => undefined))
    act(() => listen.result.current.claim())

    expect(interrupts(rooms[0])).toHaveLength(1)
  })

  it('opens the guide muted when Listen is pressed while it connects', async () => {
    stubRoutes()
    const gate = deferred()
    connectGate = gate.promise
    const { useVoiceSlot } = await import('@/features/assistant/lib/voice-slot')
    const guide = await liveGuide()
    await vi.waitFor(() => expect(rooms).toHaveLength(1))
    expect(guide.result.current.phase).toBe('connecting')

    const listen = renderHook(() => useVoiceSlot(() => undefined))
    act(() => listen.result.current.claim())
    await act(async () => gate.resolve())
    await vi.waitFor(() => expect(guide.result.current.phase).toBe('live'))

    expect(rooms[0]?.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalledWith(true)
    expect(guide.result.current.micOn).toBe(false)
  })

  it('does not start the recording once ready if the guide took the voice meanwhile', async () => {
    vi.stubGlobal('Audio', FakeAudio)
    // The audio-guide bar (PR #61) plays through its own <audio> element.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      plays.push(this.src)
      return Promise.resolve()
    })
    const audioReady = deferred()
    stubRoutes(async () => {
      await audioReady.promise
      return 'ready'
    })
    const { ContentAudioButton } = await import('@/features/contents/components/ContentAudioButton')
    const { MantineProvider } = await import('@mantine/core')
    render(
      <MantineProvider>
        <ContentAudioButton contentId="content-1" />
      </MantineProvider>,
    )
    fireEvent.click(screen.getByRole('button'))

    const guide = await liveGuide()
    await vi.waitFor(() => expect(guide.result.current.phase).toBe('live'))
    await act(async () => audioReady.resolve())
    // Ready: the bar opens, paused, since the guide holds the voice.
    await vi.waitFor(() => expect(screen.getByRole('group')).toBeTruthy())
    // Neither started by hand nor left to the browser's autoplay.
    expect(document.querySelector('audio')?.autoplay).toBe(false)

    expect(plays).toEqual([])
    expect(guide.result.current.micOn).toBe(true)
  })

  it('stays ended when the session ends while the microphone opens', async () => {
    stubRoutes()
    const gate = deferred()
    startAudioGate = gate.promise
    const guide = await liveGuide()
    await vi.waitFor(() => expect(rooms[0]?.startAudio).toHaveBeenCalled())

    act(() => guide.result.current.end())
    await act(async () => gate.resolve())

    expect(rooms[0]?.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalledWith(true)
    expect(guide.result.current.phase).toBe('off')
    expect(guide.result.current.micOn).toBe(false)
  })
})
