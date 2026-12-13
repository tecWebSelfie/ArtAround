'use client'

/**
 * Plan visit: client-side form data of `PlanVisitPage`: the `Answers` shape, the
 * sessionStorage store (answers + last plan), shared input props and the
 * dictation hook (`useDictation`). Used by `use-plan-visit.ts` and the components.
 */

import type { PlannedTour } from '@/features/plan-visit/lib/tour-plan'
import { createSessionStore } from '@/lib/session-store'

/**
 * The plan form's data: its answers (kept in sessionStorage with the last
 * plan) and the count fields' shared props.
 */

/** `label` is "Name, City" for the Select; `name` alone names it in copy. */
export type Museum = { value: string; label: string; name: string }

/** The form's answers, as kept in state and in sessionStorage. */
export type Answers = {
  museumId: string | null
  minutes: string
  returning: 'first' | 'returning'
  adults: number
  /** One entry per child; '' until its age is entered. */
  childrenAges: (number | '')[]
  interests: string
  wheelchair: boolean
  /** Personal reader, not a constraint shared by the whole family's plan. */
  reader: string
}

const DEFAULT_ANSWERS: Answers = {
  museumId: null,
  minutes: '60',
  returning: 'first',
  adults: 1,
  childrenAges: [],
  interests: '',
  wheelchair: false,
  reader: 'adult',
}

/**
 * The answers and the last plan of this tab, in sessionStorage
 * (`src/lib/session-store.ts`): they survive a reload or a trip to the map and
 * back. The store is the only copy, so there is no state to sync with it.
 */
export const STORAGE_KEY = 'aa-plan-visit'
export type Stored = { answers: Answers; plan: PlannedTour | null }
export const store = createSessionStore<Stored>((stored) => {
  const parsed = stored as Partial<Stored> | null
  return { answers: { ...DEFAULT_ANSWERS, ...parsed?.answers }, plan: parsed?.plan ?? null }
})
export const EMPTY: Stored = { answers: DEFAULT_ANSWERS, plan: null }

export const MAX_CHILDREN = 10

/**
 * The form's and the preview's page: balanced wrapping, and readable error,
 * dimmed and description text (darker in light mode, lighter in dark).
 */
export const PLAN_PAGE_CLASS =
  'text-pretty [--mantine-color-error:light-dark(var(--mantine-color-red-8),var(--mantine-color-red-4))] [&_.mantine-InputWrapper-description]:leading-normal [--mantine-color-dimmed:light-dark(var(--mantine-color-gray-7),var(--mantine-color-gray-5))]'

/** Props of every count field: whole numbers in range, a numeric keypad, no steppers. */
export const COUNT_INPUT = {
  size: 'md',
  allowDecimal: false,
  allowNegative: false,
  clampBehavior: 'strict',
  hideControls: true,
  inputMode: 'numeric',
} as const

// Dictation moved to `src/hooks/use-dictation.ts`, shared with the "Ask" composer.
export { useDictation, type DictationError, type DictationState } from '@/hooks/use-dictation'
