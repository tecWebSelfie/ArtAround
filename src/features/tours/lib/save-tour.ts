/**
 * Tours: client-side write of the tour form through the Payload SDK (cover and quiz
 * questions first, then the tour; rolls back created questions on failure).
 * Called by `TourForm.tsx`.
 */

import { payloadSdk } from '@/payload-sdk'
import {
  saveCover,
  type CoverChange,
  type CurrentImage,
} from '@/features/editing/components/CoverImageInput'
import {
  saveQuizQuestions,
  type KeptQuestion,
  type QuizDraft,
} from '@/features/quiz/components/QuizEditor'
import { isStepFreeCopy } from './tour-copy'
import type { TourValues } from './tour-form-values'

/**
 * Writes the tour form: the cover and the quiz questions first (the tour
 * validates the ids its quiz lists), then the tour itself, created or
 * updated. A failed tour write drops the questions just created.
 */
export async function saveTour(
  values: TourValues,
  {
    tourId,
    museumId,
    visitCopyOf,
    stepFreeStops,
    cover,
    thumbnail,
    savedQuiz,
    keptQuestions,
  }: {
    tourId?: string
    museumId: string
    visitCopyOf: string | null
    /** The stops of the step-free tour being copied, if it is one. */
    stepFreeStops?: string[]
    cover: CoverChange
    thumbnail?: CurrentImage | null
    /** The quiz as stored when the form opened, to tell what changed. */
    savedQuiz: QuizDraft[]
    keptQuestions: KeptQuestion[]
  },
) {
  const title = values.title.trim()
  const data = {
    title,
    description: values.description.trim() || null,
    visibility: values.visibility,
    logistics: values.logistics.trim() || null,
    // Empty: the entrance nearest the first stop, worked out when navigating.
    startEntrance: values.startEntrance || null,
    // One row per stop with a note, in visiting order.
    directions: values.contents.flatMap((content) => {
      const text = values.directions[content]?.trim()
      return text ? [{ content, text }] : []
    }),
    contents: values.contents,
    museum: museumId,
    thumbnail: await saveCover(cover, thumbnail, 'toursThumbnails', title),
  }
  // Questions first: the tour validates the ids its quiz lists.
  const quiz = await saveQuizQuestions({
    quiz: values.quiz,
    saved: savedQuiz,
    kept: keptQuestions,
    stops: values.contents,
  })
  try {
    const withQuiz = { ...data, quiz: { questions: quiz.questions } }
    return await (tourId
      ? payloadSdk.update({ collection: 'tours', id: tourId, data: withQuiz })
      : payloadSdk.create({
          collection: 'tours',
          data: {
            ...withQuiz,
            visitCopyOf,
            wheelchairAccessible: isStepFreeCopy(values.contents, stepFreeStops),
          },
        }))
  } catch (error) {
    // No tour lists the questions just created: don't leave them behind.
    await quiz.discard()
    throw error
  }
}
