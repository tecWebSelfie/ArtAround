/**
 * Tours: server reads for the tour editor and picker (candidate contents of a
 * museum, unavailable stops, placed entrances, existing visit copy). Server-only;
 * used by `tour/new`, `tour/[id]/edit`, the contents picker and `search/lib/picker-reads.ts`.
 */

import 'server-only'

import { notFound } from 'next/navigation'
import { NotFound } from 'payload'

import type { TourCandidate } from '@/features/tours/components/TourForm'
import type { KeptQuestion, QuizDraft } from '@/features/quiz/components/QuizEditor'
import { tourQuizQuestionIds } from '@/features/quiz/lib/quiz-ownership'
import { relationshipIds } from '@/lib/relationship-ids'
import { asId } from '@/access/museumRoles'
import { mapPlacedEntrances } from '@/features/map-editor/museum-plugin/markers-in-map'
import { isPopulated } from '@/lib/is-populated'
import { PICTURE_SELECT, pictureSrc } from '@/lib/picture'
import { withContentObjects } from '@/features/tour-navigation/lib/stop-objects'
import { stopPicture } from '@/features/tours/lib/tour-summary'
import { isLocked } from '@/features/checkout/lib/price'
import { copyableStops } from '@/features/tours/lib/tour-copy'
import { asViewer, getSession } from '@/features/auth/lib/session'
import type { Content, Museum, Tour } from '@/payload-types'
import type { Payload, TypedLocale } from 'payload'

/**
 * The visitor's existing visit copy (`tours.visitCopyOf`) for "Edit" on
 * `source`: `source` itself when it is their copy, else their latest copy of
 * it; null means make one.
 */
export async function existingVisitCopy(
  source: Pick<Tour, 'id' | 'author' | 'visitCopyOf'>,
): Promise<string | null> {
  const { payload, user } = await getSession()
  if (!user) return null
  if (source.visitCopyOf && asId(source.author) === String(user.id)) return source.id
  const { docs } = await payload.find({
    collection: 'tours',
    where: { visitCopyOf: { equals: source.id }, author: { equals: user.id } },
    sort: '-updatedAt',
    limit: 1,
    // One query: no total count to compute.
    pagination: false,
    depth: 0,
    select: {},
    ...(await asViewer()),
  })
  return docs[0]?.id ?? null
}

/**
 * The museum's placed entrances, the editor's start entrance item: a choice
 * among them with two or more, the one name with one.
 */
function startEntranceChoices(map: Museum['map']) {
  return mapPlacedEntrances(map).map(({ id, name }) => ({
    id,
    name: name ?? null,
  }))
}

/**
 * Data for the tour editor: the contents a tour of this museum can include,
 * i.e. the contents of the objects its map exhibits (`museums.objects`).
 * Read as the visitor, so `locked` reflects what they can actually read.
 * `stopIds` (the tour being edited or copied) adds its stops that are no
 * longer candidates, flagged (see `getUnavailableStops`).
 *
 * An unknown or malformed museum id makes Payload throw `NotFound`: that is a
 * 404 for every caller (picker, new tour, editor), not a 500; other errors
 * still throw.
 */
export async function getTourEditorData(museumId: string, stopIds: string[] = []) {
  const { payload } = await getSession()
  const viewer = await asViewer()
  const museum: Pick<Museum, 'id' | 'name' | 'objects' | 'map'> = await payload
    .findByID({
      collection: 'museums',
      id: museumId,
      depth: 0,
      // The map for its entrances: the tour's start entrance is one of them.
      select: { name: true, objects: true, map: true },
      ...viewer,
    })
    .catch((error: unknown) => {
      if (error instanceof NotFound) notFound()
      throw error
    })
  const objectIds = (museum.objects ?? []).map((object) =>
    typeof object === 'string' ? object : object.id,
  )
  const objects = objectIds.length
    ? await payload.find({
        collection: 'objects',
        where: { id: { in: objectIds } },
        depth: 1,
        pagination: false,
        select: { name: true, contents: true },
        // `difficulty` and `durationSeconds` feed the picker's option rows;
        // `body` still decides `locked` (a paid content the viewer can read
        // is not locked, `isLocked`).
        populate: {
          contents: {
            title: true,
            price: true,
            body: true,
            difficulty: true,
            durationSeconds: true,
          },
        },
        ...viewer,
      })
    : { docs: [] }

  const candidates: TourCandidate[] = objects.docs.flatMap((object) =>
    (object.contents ?? []).flatMap((content) =>
      typeof content === 'object'
        ? [
            {
              id: content.id,
              title: content.title,
              objectName: object.name,
              price: content.price ?? 0,
              locked: isLocked(content),
              difficulty: content.difficulty,
              durationSeconds: content.durationSeconds ?? null,
              imageUrl: null,
            },
          ]
        : [],
    ),
  )
  const unavailable = await getUnavailableStops(stopIds, candidates, payload, viewer)
  return {
    museum: {
      id: String(museum.id),
      name: museum.name,
      // The start entrance's choices: only ids and names leave the server.
      entrances: startEntranceChoices(museum.map),
    },
    candidates: await withCandidatePictures(payload, [...candidates, ...unavailable], viewer),
  }
}

/**
 * Each stop candidate's picture at card size — the content's own image, else
 * its work's thumbnail — under the same rule as every stop row in the app
 * (`stopPicture`), so the picker's option rows and the timeline show what
 * visiting the stop looks like instead of a bare title. Two reads over all
 * candidates at once (their images, then their works' photos through
 * `withContentObjects`), as the viewer, so a private picture never leaks.
 */
async function withCandidatePictures(
  payload: Payload,
  candidates: TourCandidate[],
  viewer: Awaited<ReturnType<typeof asViewer>>,
): Promise<TourCandidate[]> {
  if (candidates.length === 0) return candidates
  // The editor writes in the source locale (`SOURCE_LOCALE`), like the rest
  // of its reads here.
  const locale = 'en' as TypedLocale
  const { docs } = await payload.find({
    collection: 'contents',
    where: { id: { in: candidates.map((candidate) => candidate.id) } },
    select: { images: true, objects: true },
    populate: { contentImages: PICTURE_SELECT },
    depth: 1,
    limit: candidates.length,
    pagination: false,
    locale,
    ...viewer,
  })
  // The works come back from the join as ids: fill in their photos.
  const filled = await withContentObjects(payload, docs as Content[], locale, viewer)
  const pictureOf = new Map(filled.map((content) => [content.id, stopPicture(content)]))
  return candidates.map((candidate) => ({
    ...candidate,
    imageUrl: pictureSrc(pictureOf.get(candidate.id) ?? null, 'card'),
  }))
}

/**
 * The tour's own stops that are not candidates any more: their object left
 * the museum map, or the content is gone. The editor keeps them, flagged,
 * instead of silently dropping them on save; the author decides. Deleted
 * contents come back with no title (the form names them generically).
 */
async function getUnavailableStops(
  contentIds: string[],
  candidates: TourCandidate[],
  payload: Payload,
  viewer: Awaited<ReturnType<typeof asViewer>>,
): Promise<TourCandidate[]> {
  const known = new Set(candidates.map((candidate) => candidate.id))
  const missing = contentIds.filter((id) => !known.has(id))
  if (missing.length === 0) return []
  const found = await payload.find({
    collection: 'contents',
    where: { id: { in: missing } },
    depth: 1,
    pagination: false,
    select: {
      title: true,
      price: true,
      body: true,
      difficulty: true,
      durationSeconds: true,
      objects: true,
    },
    populate: { objects: { name: true } },
    ...viewer,
  })
  const byId = new Map(found.docs.map((content) => [String(content.id), content]))
  return missing.map((id) => {
    const content = byId.get(id)
    const object = content?.objects?.docs?.[0]
    return {
      id,
      title: content?.title ?? '',
      objectName: typeof object === 'object' && object ? object.name : '',
      price: content?.price ?? 0,
      locked: content ? isLocked(content) : false,
      difficulty: content?.difficulty ?? 'easy',
      durationSeconds: content?.durationSeconds ?? null,
      // The picture is filled with every other candidate's, one read for
      // all (`withCandidatePictures`), so the timeline rows look alike.
      imageUrl: null,
      unavailable: true,
    }
  })
}

/**
 * Editor data for a NEW tour (`/tour/new`), blank or a COPY of another one
 * (`?from=<id>`, whose stops are `sourceStopIds`): the museum's
 * candidates plus the original's stops the visitor can keep and visit, in
 * order (`copyableStops`). Unlike the editor of an existing tour, nothing is
 * flagged: the author fixes their own tour's unavailable stops there, a copy
 * just starts without them. A stop is unavailable exactly when it is not a
 * candidate (`getUnavailableStops`' own definition), so no stop ids are
 * passed to `getTourEditorData`, which skips that lookup.
 */
export async function getNewTourEditorData(museumId: string, sourceStopIds: string[] = []) {
  const { payload, user } = await getSession()
  const data = await getTourEditorData(museumId)
  const candidateIds = new Set(data.candidates.map((candidate) => candidate.id))
  const ofCandidates = sourceStopIds.filter((id) => candidateIds.has(id))
  // The visibility and author of the stops: read as the visitor, so contents
  // they can't read are absent and drop out with the private ones of others.
  const { docs } = ofCandidates.length
    ? await payload.find({
        collection: 'contents',
        where: { id: { in: ofCandidates } },
        depth: 0,
        pagination: false,
        select: { visibility: true, author: true },
        ...(await asViewer()),
      })
    : { docs: [] }
  const stops = copyableStops({
    stopIds: sourceStopIds,
    candidateIds,
    contents: docs.map((doc) => ({
      id: String(doc.id),
      visibility: doc.visibility,
      author: asId(doc.author) ?? '',
    })),
    viewerId: String(user?.id ?? ''),
  })
  return { ...data, stops }
}

/**
 * The tour's quiz for its editor: the questions that belong to the tour (no
 * related contents) as editable drafts, in quiz order, and the ids of the
 * questions linked to contents, which the editor keeps as they are. Read as
 * the visitor: the tour's author wrote its own questions.
 */
export async function getTourQuizDrafts(
  tour: Pick<Tour, 'quiz'>,
): Promise<{ drafts: QuizDraft[]; keptQuestions: KeptQuestion[] }> {
  const ids = tourQuizQuestionIds(tour).map(String)
  if (ids.length === 0) return { drafts: [], keptQuestions: [] }
  const { payload } = await getSession()
  const { docs } = await payload.find({
    collection: 'quizQuestions',
    where: { id: { in: ids } },
    depth: 0,
    pagination: false,
    locale: 'en',
    ...(await asViewer()),
  })
  const byId = new Map(docs.map((doc) => [String(doc.id), doc]))
  const drafts: QuizDraft[] = []
  const keptQuestions: KeptQuestion[] = []
  for (const [index, id] of ids.entries()) {
    const question = byId.get(id)
    if (question && !question.relatedTo?.length) {
      const [a = '', b = '', c = ''] = (question.wrongAnswers ?? []).map((row) => row.text)
      drafts.push({
        id,
        prompt: question.prompt,
        correctAnswer: question.correctAnswer,
        wrongAnswers: [a, b, c],
        explanation: question.explanation ?? '',
      })
    } else {
      // Linked to contents, or unreadable here: kept in its place untouched.
      keptQuestions.push({
        id,
        after: ids.slice(0, index).reverse(),
        contents: question ? relationshipIds(question.relatedTo) : null,
      })
    }
  }
  return { drafts, keptQuestions }
}
