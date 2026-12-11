import {
  audioTextHash,
  AUDIO_QUEUE,
  contentAudioText,
  contentAudioWhere,
} from '@/features/contents/lib/content-audio'
import { speechAvailable } from '@/features/ai/lib/ai-models'
import { parseJson } from '@/lib/parse-json'
import { VersionRequest } from '@/features/content-expansion/lib/expansion-request'
import { variantWhere } from '@/features/content-expansion/lib/expansion-variants'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { allowRequest } from '@/lib/rate-limit'
import { asViewer, getSession } from '@/features/auth/lib/session'
import { open, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import type { Payload, TypedLocale } from 'payload'
import type { z } from 'zod'

/**
 * Read-aloud audio of a content (`src/features/contents/lib/content-audio.ts`):
 *
 *   GET /api/content-audio/ID?locale=it          → the MP3 (Range supported)
 *   GET /api/content-audio/ID?locale=it&check=1  → { status } without the file
 *   Add version=<JSON version request> to read the matching saved personal text.
 *
 * Statuses: `ready`; `pending` (being generated: ask again in a few
 * seconds); `translating` (no translation in that language yet, the page's
 * own localized read is producing it); `locked` (the visitor can't read the
 * body: a paid content they don't own); `unavailable` (no speech API key).
 *
 * The body is read *as the visitor*, so whoever can't read a paid text can't
 * hear it either. The `contentAudio` collection itself is closed to visitors.
 */
export const runtime = 'nodejs'

/**
 * Contents whose audio was just queued here, so a visitor polling every few
 * seconds doesn't queue it again. Per server instance; a duplicate job would
 * only find the audio up to date.
 */
const queuedAt = new Map<string, { at: number; textHash: string }>()
const REQUEUE_AFTER_MS = 2 * 60_000

const json = (status: string, code: number) =>
  NextResponse.json({ status }, { status: code, headers: { 'Cache-Control': 'no-store' } })

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!allowRequest(request, 60)) return json('busy', 429)
  const { id } = await params
  const url = new URL(request.url)
  const locale = normalizeLocale(url.searchParams.get('locale') ?? 'en') ?? 'en'
  const versionParam = url.searchParams.get('version')
  const version = versionParam === null ? null : VersionRequest.safeParse(parseJson(versionParam))
  if (version && !version.success) return json('invalid-version', 400)
  const { payload } = await getSession()
  const viewer = await asViewer()

  // 1. Can the visitor read the text at all? (A locked paid body is absent.)
  const source = await payload
    .findByID({
      collection: 'contents',
      id,
      locale: 'en',
      depth: 0,
      select: { body: true },
      ...viewer,
    })
    .catch(() => null)
  if (!source) return json('not-found', 404)
  if (!source.body) return json('locked', 403)

  // 2. The saved version asked for (resolved by the same validated parameters
  //    as /api/expand), the text in the requested language and the audio.
  const [variant, content, { docs }] = await readTextAndAudio(
    payload,
    id,
    locale,
    version?.success ? version.data : null,
  )
  // While the version's text stream is saving, wait instead of accidentally
  // playing the base version; without the text in this language, wait too.
  if (!variant?.body && (version || !content.body)) return json('translating', 202)
  const textHash = audioTextHash(
    contentAudioText({ ...content, body: variant?.body ?? content.body }),
  )

  // 3. A current audio is served; a missing or stale one is generated.
  const audio = docs[0]
  if (audio?.filename && audio.textHash === textHash) {
    const staticDir = payload.collections.contentAudio.config.upload.staticDir || 'contentAudio'
    const filePath = path.resolve(staticDir, audio.filename)
    if (await isFile(filePath)) {
      if (url.searchParams.has('check')) return json('ready', 200)
      return storedAudio(request, filePath, textHash)
    }
    // The record outlived its MP3: a redeploy replaces the standalone folder
    // the files live in (`rsync --delete`, docs/standalone-deploy.md), while
    // the database keeps the records. The job skips an audio whose record is
    // up to date, so the orphan goes first and the audio is generated again
    // below, instead of answering `ready` and then failing to read the file.
    // If the record can't go, a queued job would skip it again: report the
    // failure, so the button stops instead of waiting for a file that never comes.
    const removed = await payload
      .delete({ collection: 'contentAudio', id: audio.id, overrideAccess: true })
      .then(
        () => true,
        (error: unknown) => {
          console.error(`Content audio ${id} (${locale}): orphan record not removed:`, error)
          return false
        },
      )
    if (!removed) return json('failed', 502)
  }
  if (!speechAvailable()) return json('unavailable', 503)
  const input = { contentId: id, locale, variantId: variant?.id, textHash }
  // A generation that just failed (every retry spent) is reported, not
  // re-queued: the button stops at "Audio not available" instead of waiting
  // out its polls, and the error reaches the server log and super admins.
  const failure = await recentFailure(payload, input)
  if (failure) {
    console.error(`Content audio ${id} (${locale}) failed:`, failure)
    const user = viewer.user
    const detail = user && 'isSuperAdmin' in user && user.isSuperAdmin ? failure : undefined
    return NextResponse.json(
      { status: 'failed', ...(detail ? { error: detail } : {}) },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  await queueAudio(payload, input)
  return json('pending', 202)
}

type AudioJobInput = {
  contentId: string
  locale: TypedLocale
  variantId?: string
  textHash: string
}

/**
 * The error of this audio's latest generation job, when it failed within the
 * requeue window; null otherwise (none, still running, succeeded, or failed
 * long enough ago to try again). Only a job for this text counts: a failure
 * on the text an editor has just fixed must not hold back the new one.
 */
async function recentFailure(payload: Payload, input: AudioJobInput) {
  const { docs } = await payload.find({
    collection: 'payload-jobs',
    where: {
      taskSlug: { equals: 'generateContentAudio' },
      'input.contentId': { equals: input.contentId },
      'input.locale': { equals: input.locale },
      // A base audio's job has no variant: never mistake a version's job for it.
      'input.variantId': input.variantId ? { equals: input.variantId } : { exists: false },
      'input.textHash': { equals: input.textHash },
    },
    sort: '-updatedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const job = docs[0]
  if (!job?.hasError || job.processing) return null
  if (Date.now() - new Date(job.updatedAt).getTime() > REQUEUE_AFTER_MS) return null
  const error = job.error as { message?: string } | string | null | undefined
  return (typeof error === 'string' ? error : error?.message) || JSON.stringify(job.error)
}

/**
 * Queues the audio's generation, once per window (`queuedAt`) unless the text
 * changed since: one entry per audio, so edits don't grow the map.
 */
async function queueAudio(payload: Payload, input: AudioJobInput) {
  const key = `${input.contentId}:${input.locale}:${input.variantId ?? 'base'}`
  const last = queuedAt.get(key)
  if (last?.textHash === input.textHash && Date.now() - last.at <= REQUEUE_AFTER_MS) return
  queuedAt.set(key, { at: Date.now(), textHash: input.textHash })
  await payload.jobs.queue({ task: 'generateContentAudio', input, queue: AUDIO_QUEUE })
}

/** Whether the stored MP3 is still on disk. */
const isFile = (filePath: string) =>
  stat(filePath).then(
    (stats) => stats.isFile(),
    () => false,
  )

/**
 * The current audio. The player revalidates by fingerprint (the text's hash
 * as ETag): an unchanged audio costs no read.
 */
function storedAudio(request: Request, filePath: string, textHash: string) {
  const etag = `"${textHash}"`
  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag } })
  }
  return audioResponse(filePath, request.headers.get('range'), etag)
}

/**
 * The MP3, whole or the byte range the player asks for: Safari plays media
 * only from servers that honour `Range`, and seeking needs it everywhere.
 * Only the requested bytes are read from disk.
 */
async function audioResponse(filePath: string, range: string | null, etag: string) {
  const { size } = await stat(filePath)
  const headers = {
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    // The URL stays the same when the text changes: revalidate by fingerprint.
    'Cache-Control': 'private, no-cache',
    ETag: etag,
  }
  const match = range?.match(/^bytes=(\d*)-(\d*)$/)
  if (!match || (!match[1] && !match[2])) {
    return new Response(new Uint8Array(await readFile(filePath)), {
      headers: { ...headers, 'Content-Length': String(size) },
    })
  }
  // `bytes=-N` asks for the last N bytes.
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  }
  const chunk = Buffer.alloc(end - start + 1)
  const file = await open(filePath)
  try {
    await file.read(chunk, 0, chunk.length, start)
  } finally {
    await file.close()
  }
  return new Response(new Uint8Array(chunk), {
    status: 206,
    headers: {
      ...headers,
      'Content-Length': String(chunk.length),
      'Content-Range': `bytes ${start}-${end}/${size}`,
    },
  })
}

/**
 * The saved version asked for, the content's text in `locale` (never the
 * English fallback) and its stored audio. Only the audio depends on the
 * version, so the content read runs alongside both.
 */
async function readTextAndAudio(
  payload: Payload,
  id: string,
  locale: TypedLocale,
  version: z.infer<typeof VersionRequest> | null,
) {
  const variantRead = version
    ? payload
        .find({
          collection: 'contentVariants',
          where: variantWhere('contents', id, version),
          locale,
          fallbackLocale: false,
          depth: 0,
          limit: 1,
          overrideAccess: true,
        })
        .then(({ docs }) => docs[0])
    : Promise.resolve(undefined)
  const [variant, content, audio] = await Promise.all([
    variantRead,
    payload.findByID({
      collection: 'contents',
      id,
      locale,
      fallbackLocale: false,
      depth: 0,
      select: { title: true, body: true },
      overrideAccess: true,
    }),
    variantRead.then((found) =>
      payload.find({
        collection: 'contentAudio',
        where: contentAudioWhere(id, locale, found?.id),
        depth: 0,
        limit: 1,
        overrideAccess: true,
      }),
    ),
  ])
  return [variant, content, audio] as const
}
