import 'server-only'

import { speechVoice } from '@/features/ai/lib/speech-voices'
import { livekitConfig, roomService } from '@/lib/livekit'
import { AccessToken, RoomAgentDispatch, TrackSource } from 'livekit-server-sdk'
import { randomBytes } from 'node:crypto'

/**
 * Server side of the conversational audio guide (docs/tour-navigation.md →
 * Audio guide): every visitor who opens the guide on a step gets their own
 * 1:1 LiveKit room with the voice agent (`my-agent/`), also inside a group
 * tour, where each participant has a personal guide.
 *
 * The room is created here, with the agent dispatch and the content it talks
 * about, before the token is returned: the content text travels in the
 * dispatch metadata, server to server, so it never grows the visitor's token
 * (which the browser sends in a URL).
 */

/** What the agent receives as its job metadata: `my-agent/src/guide.ts` parses the same shape. */
export type GuideMetadata = {
  contentId: string
  /** The visitor's UI language: the guide answers in it. */
  lng: string
  title: string
  /** Title and body as plain text, in `lng` when translated, else English. */
  text: string
  /**
   * The Fish Audio voice for `lng` (`speechVoice`): Fish Audio takes the
   * accent from the voice, so a native one per language. Chosen here, so the
   * map of voices lives only in the app and also serves `/api/speech`.
   */
  voice: string
}

/** The agent's dispatch name: the single deployment on LiveKit Cloud, or `pnpm dev` in `my-agent/`. */
const agentName = () => process.env.LIVEKIT_GUIDE_AGENT || 'my-agent'

/** Long enough for any authored text; a runaway body must not fill the model's context. */
const MAX_TEXT_CHARS = 12_000

/**
 * A fresh room for one guide session and the visitor's token for it. The
 * room closes a minute after the visitor leaves (closing the step), so a
 * forgotten session doesn't keep the agent running.
 */
export async function guideSession(request: Omit<GuideMetadata, 'voice'>) {
  const metadata: GuideMetadata = {
    ...request,
    text: request.text.slice(0, MAX_TEXT_CHARS),
    voice: speechVoice(request.lng),
  }
  const { url, key, secret } = livekitConfig()
  const room = `guide-${randomBytes(9).toString('base64url')}`
  const identity = `visitor-${randomBytes(9).toString('base64url')}`
  await roomService().createRoom({
    name: room,
    emptyTimeout: 60,
    departureTimeout: 10,
    agents: [
      new RoomAgentDispatch({
        agentName: agentName(),
        metadata: JSON.stringify(metadata),
      }),
    ],
  })
  const token = new AccessToken(key, secret, { identity, ttl: '1h' })
  // The visitor publishes only their microphone; data is for the agent's
  // RPC (`interrupt`) and transcription streams.
  token.addGrant({
    room,
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: true,
  })
  return { serverUrl: url, token: await token.toJwt() }
}
