'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Room } from 'livekit-client'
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

  /** Stops the agent mid-reply; a missing agent or a closed room just means nothing to stop. */
  const interruptAgent = useCallback((current: Room) => {
    const agent = [...current.remoteParticipants.values()].find((p) => p.isAgent)
    if (!agent) return
    void current.localParticipant
      .performRpc({ destinationIdentity: agent.identity, method: 'interrupt', payload: '' })
      .catch(() => undefined)
  }, [])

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
  }, [interruptAgent])

  const connect = useCallback(async () => {
    const mine = ++generation.current
    setPhase('connecting')
    claimVoice(holder.current)
    try {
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
      const { Room, RoomEvent, Track } = await import('livekit-client')
      if (mine !== generation.current) return
      const next = new Room({
        publishDefaults: { stopMicTrackOnMute: true },
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      room.current = next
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
        setAgentState(
          state === 'listening' || state === 'thinking' || state === 'speaking' ? state : null,
        )
        touch()
      })
      next.on(RoomEvent.Disconnected, () => {
        if (room.current === next) end()
      })
      // Transcriptions: the visitor's words and the guide's replies, each
      // shown once its segment is complete.
      next.registerTextStreamHandler('lk.transcription', (reader, { identity }) => {
        void reader.readAll().then((text) => {
          if (!text.trim() || room.current !== next) return
          if (identity === next.localParticipant.identity) setHeard(text.trim())
          else setReply(text.trim())
          touch()
        })
      })
      await next.connect(server_url, participant_token)
      if (mine !== generation.current) {
        void next.disconnect()
        return
      }
      await next.startAudio()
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
  }, [contentId, lng, end, touch])

  const toggleMic = useCallback(() => {
    const current = room.current
    if (!current) return void connect()
    if (micOn) return mute()
    claimVoice(holder.current)
    interruptAgent(current)
    void current.localParticipant.setMicrophoneEnabled(true)
    setMicOn(true)
    touch()
  }, [connect, micOn, mute, interruptAgent, touch])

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
