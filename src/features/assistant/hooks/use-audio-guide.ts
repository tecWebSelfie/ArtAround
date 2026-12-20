'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Room, RoomEvent } from 'livekit-client'
import { claimVoice, releaseVoice, type VoiceHolder } from '../lib/voice-slot'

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
 *   the voice slot, which pauses the recording. Pressing Listen takes it back
 *   and mutes the guide. Muting is only ever manual.
 * - The session ends when the modal closes (unmount), the page is hidden or
 *   nothing happens for `IDLE_MS`; the next unmute opens a new one.
 */

export type GuidePhase = 'off' | 'connecting' | 'live' | 'error'
/** What the agent is doing, from its `lk.agent.state` attribute. */
export type GuideAgentState = 'listening' | 'thinking' | 'speaking' | null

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

/** Resolves true once an agent is in the room, false after `ms`. */
function waitForAgent(room: Room, ms: number, joined: RoomEvent.ParticipantConnected) {
  const present = () => [...room.remoteParticipants.values()].some((p) => p.isAgent)
  if (present()) return Promise.resolve(true)
  return new Promise<boolean>((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer)
      room.off(joined, onJoin)
      resolve(value)
    }
    const onJoin = () => {
      if (present()) done(true)
    }
    const timer = setTimeout(() => done(false), ms)
    room.on(joined, onJoin)
  })
}

/** Stops the agent mid-reply; a missing agent or a closed room just means nothing to stop. */
function interruptAgent(current: Room) {
  const agent = [...current.remoteParticipants.values()].find((p) => p.isAgent)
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
 * Asks for a new guide room and joins it (microphone still off), with
 * listeners for the guide's voice, state and transcriptions.
 */
async function joinGuideRoom(contentId: string, lng: string, on: GuideListeners) {
  const response = await fetch('/api/guide/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content_id: contentId, lng }),
  })
  if (!response.ok) throw new Error(`guide token: ${response.status}`)
  const { server_url, participant_token } = (await response.json()) as {
    server_url: string
    participant_token: string
  }
  // Loaded on the first tap only: most visitors never open the guide.
  const { Room, RoomEvent, Track } = await import('livekit-client')
  const next = new Room({
    publishDefaults: { stopMicTrackOnMute: true },
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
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
  const agentJoined = await waitForAgent(next, AGENT_JOIN_MS, RoomEvent.ParticipantConnected)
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
  const holder = useRef<VoiceHolder>({ stop: () => undefined })

  const end = useCallback(() => {
    generation.current++
    clearTimeout(idle.current)
    releaseVoice(holder.current)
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
  }, [])

  const touch = useCallback(() => {
    clearTimeout(idle.current)
    idle.current = setTimeout(end, IDLE_MS)
  }, [end])

  const mute = useCallback(() => {
    const current = room.current
    if (!current) return
    void current.localParticipant.setMicrophoneEnabled(false)
    setMicOn(false)
    releaseVoice(holder.current)
    touch()
  }, [touch])

  // Losing the voice slot (Listen pressed) mutes and silences the guide.
  // Set after render, where refs may be written.
  useEffect(() => {
    holder.current.stop = () => {
      const current = room.current
      if (!current) return
      interruptAgent(current)
      void current.localParticipant.setMicrophoneEnabled(false)
      setMicOn(false)
    }
  }, [])

  /** Listeners that act only while `current()` is the guide's room. */
  const listeners = useCallback(
    (current: () => { room: Room } | undefined): GuideListeners => {
      const live = () => current() !== undefined && room.current === current()?.room
      return {
        agentState: (state) => {
          if (!live()) return
          setAgentState(state)
          touch()
        },
        heard: (text) => {
          if (!live()) return
          setHeard(text)
          touch()
        },
        reply: (text) => {
          if (!live()) return
          setReply(text)
          touch()
        },
        disconnected: () => {
          if (live()) end()
        },
      }
    },
    [end, touch],
  )

  const connect = useCallback(async () => {
    const mine = ++generation.current
    setPhase('connecting')
    claimVoice(holder.current)
    try {
      let next: Room | null = null
      for (let attempt = 1; attempt <= ROOM_ATTEMPTS && !next; attempt++) {
        const candidate = await joinGuideRoom(
          contentId,
          lng,
          listeners(() => candidate),
        )
        if (mine !== generation.current) {
          void candidate.room.disconnect()
          return
        }
        if (candidate.agentJoined) next = candidate.room
        else {
          console.warn(`Audio guide: no agent joined (attempt ${attempt})`)
          void candidate.room.disconnect()
        }
      }
      if (!next) throw new Error('no agent joined the guide room')
      room.current = next
      // Allowed once the page had a tap; a browser that still blocks it plays
      // the guide's voice at the next tap instead.
      await next.startAudio().catch(() => undefined)
      await next.localParticipant.setMicrophoneEnabled(true)
      setMicOn(true)
      setPhase('live')
      touch()
    } catch (error) {
      if (mine !== generation.current) return
      console.error('Audio guide unavailable', error)
      end()
      setPhase('error')
    }
  }, [contentId, lng, listeners, end, touch])

  const toggleMic = useCallback(() => {
    const current = room.current
    if (!current) return void connect()
    if (micOn) return mute()
    claimVoice(holder.current)
    interruptAgent(current)
    void current.localParticipant.setMicrophoneEnabled(true)
    setMicOn(true)
    touch()
  }, [connect, micOn, mute, touch])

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
