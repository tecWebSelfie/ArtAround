/**
 * Quiz: server-only reads of a tour's quiz (localized questions, statistics) and
 * secret-bound wrappers of `quiz-core`. `server-only` keeps answers and the HMAC
 * secret out of client bundles. Used by the quiz pages and `actions.ts`.
 */
import 'server-only'

import config from '@/payload.config'
import type { ContentImage, QuizQuestion } from '@/payload-types'
import { after } from 'next/server'
import { unstable_cache } from 'next/cache'
import { getPayload, type Where } from 'payload'
import { cache } from 'react'
import {
  enqueueTranslation,
  normalizeLocale,
  resolveLocalized,
} from '@/features/translation/lib/localized'
import { tourQuizQuestionIds } from './quiz-ownership'
import { getNavigationTour } from '@/features/tour-navigation/lib/navigation-tour.server'
import { asViewer } from '@/features/auth/lib/session'
import { tourMuseumId } from '@/features/tour-navigation/lib/tour-navigation'
import {
  CORRECT_ANSWER,
  gradeQuiz,
  optionKey,
  questionView,
  resolveOption,
  SCORE_BANDS,
} from './quiz-core'

/**
 * Server side of the visitor quiz: localized question reads, the secret-bound
 * wrappers of `quiz-core`, and cached statistics. `server-only` makes any
 * client import a build error, so neither full questions (with answers) nor
 * the HMAC secret can end up in a browser bundle.
 */

function secret() {
  const value = process.env.PAYLOAD_SECRET
  if (!value) throw new Error('PAYLOAD_SECRET is required to key quiz options')
  return value
}

/** Full questions stay on the server; image populated for the reduced view. */
export type ServerQuizQuestion = Omit<QuizQuestion, 'image'> & { image: ContentImage | null }

export type TourQuiz = {
  /**
   * `contentIds` in tour order: index < stepsCompleted means "visited". Only
   * the visitable stops (`visitableTour`): the cursor `stepsCompleted` counts
   * those, so `stopCount` and `contentIds` must index the same list.
   */
  /** `museumId`: "back to the map" opens the tour inside its museum's navigation. */
  tour: { id: string; museumId: string; title: string; stopCount: number; contentIds: string[] }
  questions: ServerQuizQuestion[]
}

/**
 * Questions in the visitor's language, in the given order. They are read with
 * the same receipt-based contract as other editorial copy (`resolveLocalized`):
 * a missing translation renders the English fallback now and is queued in the
 * background, so the next visitor gets it. Deleted questions are skipped.
 */
async function loadQuizQuestions(ids: string[], lng: string): Promise<ServerQuizQuestion[]> {
  if (!ids.length) return []
  const payload = await getPayload({ config })
  const locale = normalizeLocale(lng) ?? 'en'
  const states = await Promise.all(
    // Questions aren't readable by visitors (they carry the answer), so this
    // server-only read skips access; only reduced views leave the server.
    ids.map((id) =>
      resolveLocalized(payload, {
        collection: 'quizQuestions',
        id,
        locale,
        overrideAccess: true,
      }),
    ),
  )
  const missing = states.flatMap((state) =>
    state.kind === 'miss' || state.kind === 'stale' ? [state.doc.id] : [],
  )
  if (missing.length && locale !== 'en') {
    after(() =>
      Promise.all(
        missing.map((id) => enqueueTranslation({ collection: 'quizQuestions', id, locale })),
      ),
    )
  }
  const docs = states.flatMap((state) => (state.kind === 'not-found' ? [] : [state.doc]))

  const imageIds = docs.flatMap((q) => (typeof q.image === 'string' ? [q.image] : []))
  const images = imageIds.length
    ? (
        await payload.find({
          collection: 'contentImages',
          where: { id: { in: imageIds } },
          locale,
          depth: 0,
          limit: imageIds.length,
          pagination: false,
        })
      ).docs
    : []
  return docs.map((q) => ({ ...q, image: images.find((image) => image.id === q.image) ?? null }))
}

/**
 * The tour's current quiz in the visitor's language, whatever its stops;
 * `null` for an unknown tour or one the visitor can't read. The result of an attempt already taken reads
 * this: losing its last visitable stop must not hide a score already earned.
 */
export const getTourQuizForResult = cache(
  async (tourId: string, lng: string): Promise<TourQuiz | null> => {
    const payload = await getPayload({ config })
    const tour = await payload
      .findByID({
        collection: 'tours',
        id: tourId,
        depth: 0,
        // Read as the viewer (own session or group cookie): a quiz is only
        // offered for a tour the visitor may read, a private one is "unknown".
        ...(await asViewer()),
        // The title heads the quiz and its result: in the visitor's language.
        locale: normalizeLocale(lng) ?? 'en',
        select: { title: true, contents: true, quiz: true, museum: true },
      })
      .catch(() => null)
    if (!tour) return null
    // The stops the visitor navigated: unavailable ones are not part of "stops
    // still ahead" or of what the cursor counted. A tour whose
    // navigation view fails keeps its stored list.
    const stops = await getNavigationTour(tourId, lng)
      .then((visitable) => visitable.contents)
      .catch(() => tour.contents ?? [])
    return {
      tour: {
        id: tour.id,
        museumId: tourMuseumId(tour),
        title: tour.title,
        stopCount: stops.length,
        contentIds: stops.map((c) => (typeof c === 'string' ? c : c.id)),
      },
      questions: await loadQuizQuestions(tourQuizQuestionIds(tour), lng),
    }
  },
)

/**
 * The quiz a visitor can take: `getTourQuizForResult`, but `null` for a tour
 * with no visitable stop, which has no quiz to offer (its page and answer
 * actions read it from here): the same "unknown tour" outcome.
 */
export const getTourQuiz = cache(async (tourId: string, lng: string) => {
  const quiz = await getTourQuizForResult(tourId, lng)
  return quiz?.tour.stopCount ? quiz : null
})

/**
 * The questions an attempt answered, which may differ from the tour's current
 * quiz (staff edits after the attempt). Missing entries were deleted since.
 */
export const getAttemptQuestions = cache((ids: string[], lng: string) =>
  loadQuizQuestions(ids, lng),
)

/** Reduced, shuffled questions for the browser: no correct answer, no explanation. */
export const quizQuestionViews = (quiz: TourQuiz) =>
  quiz.questions.map((question) => questionView(secret(), question))

export const resolveQuizOption = (question: ServerQuizQuestion, key: string) =>
  resolveOption(secret(), question, key)

export const gradeTourQuiz = (quiz: TourQuiz, choices: Record<string, string | undefined>) =>
  gradeQuiz(secret(), quiz.questions, choices)

/** The key of the correct option, revealed only after an answer is recorded. */
export const correctOptionKey = (question: Pick<ServerQuizQuestion, 'id'>) =>
  optionKey(secret(), question.id, CORRECT_ANSWER)

/** Cache tag of a tour's statistics, expired by every new attempt. */
export const quizStatsTag = (tourId: string) => `quiz-stats:${tourId}`

export type QuizStats = {
  attempts: number
  bands: number[]
  correctByQuestion: Record<string, number>
  /** Attempts that included each question; the per-question rate's denominator. */
  answeredByQuestion: Record<string, number>
}

/**
 * Aggregate statistics with plain indexed counts: one per score band and one
 * per question (`correctQuestions` avoids cross-element array matches). Cached
 * per tour and question set; `submitQuizAttempt` expires the tag.
 */
export function getQuizStats(tourId: string, questionIds: string[]): Promise<QuizStats> {
  return unstable_cache(
    async () => {
      const payload = await getPayload({ config })
      const count = async (where: Where) =>
        (
          await payload.count({
            collection: 'quizAttempts',
            where: { and: [{ tour: { equals: tourId } }, where] },
          })
        ).totalDocs
      const [attempts, bands, correct, answered] = await Promise.all([
        count({}),
        Promise.all(
          SCORE_BANDS.map((band, index) =>
            count(
              index === 0
                ? { percent: { less_than_equal: band.max } }
                : {
                    and: [
                      { percent: { greater_than: band.min } },
                      { percent: { less_than_equal: band.max } },
                    ],
                  },
            ),
          ),
        ),
        Promise.all(questionIds.map((id) => count({ correctQuestions: { in: [id] } }))),
        // A single-field array match, so no cross-element ambiguity here.
        Promise.all(questionIds.map((id) => count({ 'answers.question': { in: [id] } }))),
      ])
      return {
        attempts,
        bands,
        correctByQuestion: Object.fromEntries(questionIds.map((id, i) => [id, correct[i] ?? 0])),
        answeredByQuestion: Object.fromEntries(questionIds.map((id, i) => [id, answered[i] ?? 0])),
      }
    },
    ['quiz-stats', tourId, ...questionIds],
    { tags: [quizStatsTag(tourId)] },
  )()
}

/** Attempts of this tour with a strictly lower percentage (per-visitor, so uncached). */
export async function countLowerAttempts(tourId: string, percent: number) {
  const payload = await getPayload({ config })
  return (
    await payload.count({
      collection: 'quizAttempts',
      where: { and: [{ tour: { equals: tourId } }, { percent: { less_than: percent } }] },
    })
  ).totalDocs
}
