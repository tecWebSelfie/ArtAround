'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Room } from 'livekit-client'
import { useVoiceSlot } from '../lib/voice-slot'

/**
 * The conversational audio guide of a content modal (docs/tour-navigation.md
 * → Audio guide): a personal LiveKit room with the voice agent (`my-agent/`),
 * driven by one mute toggle, like a live voice chat.
 *
 * - The first unmute asks `POST /api/guide/token` for a room, loads
 *   `livekit-client` (only then: most visitors never open the guide) and
 *   publishes the microphone.
 * - Muting stops the microphone track (`stopMicTrackOnMute`), so the phone
 *   leaves call mode and the Listen recording plays at full quality; while
 *   muted, nothing the visitor or a bystander says reaches the guide.
 * - Unmuting cuts a reply in progress (the agent's `interrupt` RPC) and takes
 *   the voice slot, which pauses the recording. The guide keeps the slot while
 *   muted, as it may still be answering: pressing Listen takes it back, cuts
 *   the reply and mutes the guide (or, while it connects, makes it open muted).
 *   Muting is otherwise only ever manual.
 * - The session ends when the modal closes (unmount), the page is hidden or
 *   nothing happens for `IDLE_MS`; the next unmute opens a new one.
 */

type GuidePhase = 'off' | 'connecting' | 'live' | 'error'
/** What the agent is doing, from its `lk.agent.state` attribute. */
type GuideAgentState = 'listening' | 'thinking' | 'speaking' | null

export type AudioGuide = {
  phase: GuidePhase
  micOn: boolean
  agentState: GuideAgentState
  /** The visitor's last words, as the guide heard them. */
  heard: string
  /** The guide's last reply, whole (Same-Voice Rule: no word-by-word text). */
  reply: string
  toggleMic: () => void
  end: () => void
}

/** A session nobody talks in for this long closes on its own. */
const IDLE_MS = 5 * 60_000
/**
 * How long to wait for the agent to join a new room. A room's dispatch is
 * attempted once, when it is created: if no worker took it (all busy, or a
 * local one restarting) the room stays empty, so the guide asks for a fresh
 * room once before giving up.
 */
const AGENT_JOIN_MS = 10_000
const ROOM_ATTEMPTS = 2

const findAgent = (room: Room) => [...room.remoteParticipants.values()].find((p) => p.isAgent)

/** Stops the agent mid-reply; a missing agent or a closed room just means nothing to stop. */
function interruptAgent(current: Room) {
  const agent = findAgent(current)
  if (!agent) return
  void current.localParticipant
    .performRpc({ destinationIdentity: agent.identity, method: 'interrupt', payload: '' })
    .catch(() => undefined)
}

type GuideListeners = {
  agentState: (state: GuideAgentState) => void
  heard: (text: string) => void
  reply: (text: string) => void
  disconnected: () => void
}

/**
 * Asks for a new guide room and joins it (microphone still off), with the
 * listeners `listen` makes for it (guide state and transcriptions). Resolves
 * once an agent is in the room (`agentJoined`) or after `AGENT_JOIN_MS`.
 */
async function joinGuideRoom(
  contentId: string,
  lng: string,
  listen: (room: Room) => GuideListeners,
) {
  // `livekit-client` is loaded on the first tap only (most visitors never
  // open the guide), alongside the token request.
  const [response, { Room, RoomEvent, Track }] = await Promise.all([
    fetch('/api/guide/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_id: contentId, lng }),
    }),
    import('livekit-client'),
  ])
  if (!response.ok) throw new Error(`guide token: ${response.status}`)
  const { server_url, participant_token } = (await response.json()) as {
    server_url: string
    participant_token: string
  }
  const next = new Room({
    publishDefaults: { stopMicTrackOnMute: true },
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const on = listen(next)
  // The guide's voice: one hidden element per audio track, removed with it.
  next.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) return
    const element = track.attach()
    element.hidden = true
    document.body.append(element)
  })
  next.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()))
  next.on(RoomEvent.ParticipantAttributesChanged, (_changed, participant) => {
    if (!participant.isAgent) return
    const state = participant.attributes['lk.agent.state']
    on.agentState(
      state === 'listening' || state === 'thinking' || state === 'speaking' ? state : null,
    )
  })
  next.on(RoomEvent.Disconnected, on.disconnected)
  // Transcriptions: the visitor's words and the guide's replies, each shown
  // once its segment is complete.
  next.registerTextStreamHandler('lk.transcription', (reader, { identity }) => {
    void reader.readAll().then((text) => {
      if (!text.trim()) return
      if (identity === next.localParticipant.identity) on.heard(text.trim())
      else on.reply(text.trim())
    })
  })
  await next.connect(server_url, participant_token)
  if (findAgent(next)) return { room: next, agentJoined: true }
  const agentJoined = await new Promise<boolean>((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer)
      next.off(RoomEvent.ParticipantConnected, onJoin)
      resolve(value)
    }
    const onJoin = () => {
      if (findAgent(next)) done(true)
    }
    const timer = setTimeout(() => done(false), AGENT_JOIN_MS)
    next.on(RoomEvent.ParticipantConnected, onJoin)
  })
  return { room: next, agentJoined }
}

export function useAudioGuide(contentId: string, lng: string): AudioGuide {
  const [phase, setPhase] = useState<GuidePhase>('off')
  const [micOn, setMicOn] = useState(false)
  const [agentState, setAgentState] = useState<GuideAgentState>(null)
  const [heard, setHeard] = useState('')
  const [reply, setReply] = useState('')
  const room = useRef<Room | null>(null)
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Bumped by every end, so a connection still opening when the visitor
  // leaves doesn't come back to life afterwards.
  const generation = useRef(0)
  // Whether a connection still opening should open the microphone: Listen
  // pressed meanwhile says no.
  const micWanted = useRef(false)
  // Losing the voice slot (Listen pressed) mutes and silences the guide.
  const slot = useVoiceSlot(() => {
    micWanted.current = false
    const current = room.current
    if (!current) return
    interruptAgent(current)
    void current.localParticipant.setMicrophoneEnabled(false)
    setMicOn(false)
  })

  const end = useCallback(() => {
    generation.current++
    clearTimeout(idle.current)
    slot.release()
    const current = room.current
    room.current = null
    // Remove the guide's audio elements even if no unsubscribe event comes.
    current?.remoteParticipants.forEach((participant) =>
      participant.audioTrackPublications.forEach((publication) =>
        publication.track?.detach().forEach((element) => element.remove()),
      ),
    )
    void current?.disconnect()
    setPhase((phase) => (phase === 'error' ? phase : 'off'))
    setMicOn(false)
    setAgentState(null)
  }, [slot])

  const touch = useCallback(() => {
    clearTimeout(idle.current)
    idle.current = setTimeout(end, IDLE_MS)
  }, [end])

  const mute = useCallback(() => {
    const current = room.current
    if (!current) return
    // The slot stays taken: a muted guide may still be speaking its reply,
    // which Listen must be able to cut.
    void current.localParticipant.setMicrophoneEnabled(false)
    setMicOn(false)
    touch()
  }, [touch])

  /** Listeners that act only while `next` is the guide's room. */
  const listen = useCallback(
    (next: Room): GuideListeners => {
      const when =
        <T>(set: (value: T) => void) =>
        (value: T) => {
          if (room.current !== next) return
          set(value)
          touch()
        }
      return {
        agentState: when(setAgentState),
        heard: when(setHeard),
        reply: when(setReply),
        disconnected: () => {
          if (room.current === next) end()
        },
      }
    },
    [end, touch],
  )

  const connect = useCallback(async () => {
    const mine = ++generation.current
    setPhase('connecting')
    micWanted.current = true
    slot.claim()
    try {
      let next: Room | null = null
      for (let attempt = 1; attempt <= ROOM_ATTEMPTS; attempt++) {
        const candidate = await joinGuideRoom(contentId, lng, listen)
        if (mine !== generation.current) {
          void candidate.room.disconnect()
          return
        }
        if (candidate.agentJoined) {
          next = candidate.room
          break
        }
        console.warn(`Audio guide: no agent joined (attempt ${attempt})`)
        void candidate.room.disconnect()
      }
      if (!next) throw new Error('no agent joined the guide room')
      room.current = next
      // Allowed once the page had a tap; a browser that still blocks it plays
      // the guide's voice at the next tap instead.
      await next.startAudio().catch(() => undefined)
      // Ended meanwhile (modal closed, page hidden): stay ended.
      if (mine !== generation.current) return
      if (micWanted.current) {
        await next.localParticipant.setMicrophoneEnabled(true)
        if (mine !== generation.current) {
          // The track opened after the room closed: let the microphone go.
          void next.localParticipant.setMicrophoneEnabled(false)
          return
        }
        // Listen may have been pressed while the microphone opened.
        if (!micWanted.current) void next.localParticipant.setMicrophoneEnabled(false)
        setMicOn(micWanted.current)
      }
      setPhase('live')
      touch()
    } catch (error) {
      if (mine !== generation.current) return
      console.error('Audio guide unavailable', error)
      end()
      setPhase('error')
    }
  }, [contentId, lng, slot, listen, end, touch])

  const toggleMic = useCallback(() => {
    const current = room.current
    if (!current) return void connect()
    if (micOn) return mute()
    slot.claim()
    interruptAgent(current)
    void current.localParticipant.setMicrophoneEnabled(true)
    setMicOn(true)
    touch()
  }, [connect, micOn, mute, slot, touch])

  // Closing the modal or changing step ends the session; so does hiding the page.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') end()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      end()
    }
  }, [end])

  return { phase, micOn, agentState, heard, reply, toggleMic, end }
}
