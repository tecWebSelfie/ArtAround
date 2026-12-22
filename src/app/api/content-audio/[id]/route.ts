/**
 * `GET /api/content-audio/:id`: streams (or reports the status of) the read-aloud
 * MP3 of a content. Feature: Contents, called by `ContentAudioButton`. It is the
 * only way to reach the `contentAudio` collection, so paid texts stay locked.
 */

import { audioTextHash, contentAudioText } from '@/features/contents/lib/content-audio'
import {
  dropOrphanAudio,
  failedResponse,
  json,
  queueAudio,
  readAudioQuery,
  readTextAndAudio,
  recentFailure,
  storedAudioResponse,
  unreadableBodyResponse,
} from '@/features/contents/lib/content-audio-serving'
import { speechAvailable } from '@/features/ai/lib/ai-models'
import { requestTranslations } from '@/features/translation/lib/localized'
import { allowRequest } from '@/lib/rate-limit'
import { asViewer, getSession } from '@/features/auth/lib/session'

/**
 * Read-aloud audio of a content (`src/features/contents/lib/content-audio.ts`):
 *
 *   GET /api/content-audio/ID?locale=it          → the MP3 (Range supported)
 *   GET /api/content-audio/ID?locale=it&check=1  → { status } without the file
 *   Add version=<JSON version request> to read the matching saved personal text.
 *
 * Statuses: `ready`; `pending` (being generated: ask again in a few
 * seconds); `translating` (no translation in that language yet, it is being
 * written); `locked` (the visitor can't read the
 * body: a paid content they don't own); `unavailable` (no speech API key,
 * or no translation can be made).
 *
 * The body is read *as the visitor*, so whoever can't read a paid text can't
 * hear it either. The `contentAudio` collection itself is closed to visitors.
 */
export const runtime = 'nodejs'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!allowRequest(request, 60)) return json('busy', 429)
  const { id } = await params
  const query = readAudioQuery(request)
  if (!query) return json('invalid-version', 400)
  const { locale, version } = query
  const { payload } = await getSession()
  const viewer = await asViewer()

  // 1. Can the visitor read the text at all? (A locked paid body is absent.)
  const unreadable = await unreadableBodyResponse(payload, id, viewer)
  if (unreadable) return unreadable

  // 2. The saved version asked for (resolved by the same validated parameters
  //    as /api/expand), the text in the requested language and the audio.
  const [variant, content, { docs }] = await readTextAndAudio(payload, id, locale, version)
  // While the version's text stream is saving, wait instead of accidentally
  // playing the base version.
  if (version && !variant?.body) return json('translating', 202)
  // Without the text in this language, wait for it only if it is on its way:
  // asked for here again (once per window), as an earlier attempt may have
  // failed. Where nothing can translate it, say so instead of a long wait.
  if (!variant?.body && !content.body) {
    const coming = await requestTranslations(payload, 'contents', [id], locale, { urgent: true })
    return coming ? json('translating', 202) : json('unavailable', 503)
  }
  const textHash = audioTextHash(
    contentAudioText({ ...content, body: variant?.body ?? content.body }),
    locale,
  )

  // 3. A current audio is served; a missing or stale one is generated.
  const audio = docs[0]
  if (audio?.filename && audio.textHash === textHash) {
    const served = await storedAudioResponse(payload, request, audio.filename, textHash)
    if (served) return served
    // The record outlived its MP3: see `dropOrphanAudio`.
    if (!(await dropOrphanAudio(payload, audio.id, `${id} (${locale})`))) return json('failed', 502)
  }
  if (!speechAvailable()) return json('unavailable', 503)
  const input = { contentId: id, locale, variantId: variant?.id, textHash }
  // A generation that just failed (every retry spent) is reported, not
  // re-queued: the button stops at "Audio not available" instead of waiting
  // out its polls, and the error reaches the server log and super admins.
  const failure = await recentFailure(payload, input)
  if (failure) return failedResponse(failure, `${id} (${locale})`, viewer.user)
  await queueAudio(payload, input)
  return json('pending', 202)
}
