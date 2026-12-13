/**
 * Tours: types shared by the tour form, its stops editor and `save-tour.ts`
 * (`TourCandidate`, `TourValues`). Types only.
 */

import type { QuizDraft } from '@/features/quiz/components/QuizEditor'
import type { Difficulty } from '@/payload-types'

/** Content a tour may include (see `getTourEditorData`). */
export type TourCandidate = {
  id: string
  title: string
  objectName: string
  price: number
  locked: boolean
  /** The stop's look at card size (its image, else its work's thumbnail). */
  imageUrl: string | null
  /** Its level and length: what the picker's option rows show. */
  difficulty: Difficulty
  durationSeconds: number | null
  /** One of the tour's stops that can no longer be visited (`getUnavailableStops`). */
  unavailable?: boolean
}

export type TourValues = {
  title: string
  description: string
  contents: string[]
  /** Private: a class visit (src/features/permissions/lib/visibility.ts). */
  visibility: 'public' | 'private'
  /** The visit's practical information (src/features/tour-navigation/lib/tour-logistics.ts). */
  logistics: string
  /**
   * The entrance the tour starts from (an entrance marker's node id), or ''
   * for the one nearest the first stop (src/features/tour-navigation/lib/tour-entrance.ts).
   */
  startEntrance: string
  /** Per stop (content id): how to reach it from the previous one. */
  directions: Record<string, string>
  /** The tour's own quiz questions (`QuizEditor`). */
  quiz: QuizDraft[]
}
