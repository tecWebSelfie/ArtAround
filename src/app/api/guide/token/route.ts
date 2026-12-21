/**
 * `POST /api/guide/token`: a personal room with the voice agent for one
 * content, the conversational audio guide of tour navigation. Feature: Voice
 * assistant (docs/tour-navigation.md → Audio guide), called by
 * `useAudioGuide` the first time the visitor unmutes.
 */

import { contentAudioText } from '@/features/contents/lib/content-audio'
import { guideSession } from '@/features/assistant/lib/guide-room'
import { getSession } from '@/features/auth/lib/session'
import { normalizeLocale, resolveLocalized } from '@/features/translation/lib/localized'
import { allowRequest } from '@/lib/rate-limit'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const Body = z.object({ content_id: z.string().min(1).max(64), lng: z.string().max(16) })

/** Every answer is per visitor and per session: never cached. */
const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const error = (code: string, status: number) => reply({ error: code }, status)

/**
 * Answers in LiveKit's endpoint format (`server_url`, `participant_token`),
 * like `/api/rooms/token`. The content is read *as the visitor*: whoever
 * can't read a paid text gets 403, so the guide can't retell it either.
 * A missing translation is no reason to wait: the guide gets the English
 * text and answers in the visitor's language anyway.
 */
export async function POST(request: Request) {
  // Each call starts an agent session, which is what the free plan counts.
  if (!allowRequest(request, 20)) return error('busy', 429)
  // Neither needs the other: read the body and the session together.
  const [raw, { payload, user }] = await Promise.all([
    request.json().catch(() => null),
    getSession(),
  ])
  const body = Body.safeParse(raw)
  if (!body.success) return error('invalid', 400)
  const lng = normalizeLocale(body.data.lng) ?? 'en'
  const state = await resolveLocalized(payload, {
    collection: 'contents',
    id: body.data.content_id,
    locale: lng,
    user,
  })
  if (state.kind === 'not-found') return error('not-found', 404)
  // A paid body the visitor hasn't unlocked comes back empty.
  if (!state.doc.body) return error('locked', 403)
  try {
    const { serverUrl, token } = await guideSession({
      contentId: String(state.doc.id),
      lng,
      title: state.doc.title ?? '',
      text: contentAudioText(state.doc),
    })
    return reply({ server_url: serverUrl, participant_token: token })
  } catch (cause) {
    console.error('Could not start an audio guide session', cause)
    return error('unavailable', 503)
  }
}
