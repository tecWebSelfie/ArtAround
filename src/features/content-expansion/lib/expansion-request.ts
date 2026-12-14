import { z } from 'zod'
import { AUDIENCES, EXPANSION_ANGLES, MAX_EXPANSION_STEPS } from './expansion'
import { ChildAge } from '@/features/plan-visit/lib/reading-profile'

/**
 * The requests `/api/expand` accepts, and the type of `ExpansionRequest`.
 * Text generation and read-aloud lookup must identify exactly the same saved version.
 */
export const VersionRequest = z
  .object({
    kind: z.literal('version'),
    // `seconds`: the version's target length (`src/lib/duration.ts`).
    difficulty: z.enum(['easy', 'medium', 'hard']),
    seconds: z.number().int().min(3).max(900),
    audience: z.enum(AUDIENCES),
    age: ChildAge.optional(),
  })
  .refine((request) => request.age === undefined || request.audience === 'children')

export const ExpansionRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('more'),
    angle: z.enum(EXPANSION_ANGLES),
    // 1 for the first addition, then 2, 3… each continuing the last.
    step: z.number().int().min(1).max(MAX_EXPANSION_STEPS).optional(),
    age: ChildAge.optional(),
  }),
  VersionRequest,
])

/** Longest question (characters) the "Ask" composer sends. */
export const MAX_QUESTION_LENGTH = 300

/**
 * A visitor's own question about the work ("Ask about this work"), with the
 * last few questions and answers of the same modal so a follow-up ("and who
 * paid for it?") reads in context. Answered from the museum's own texts only
 * and never saved: questions are personal, and rarely asked twice the same way.
 */
export const AskRequestSchema = z.object({
  kind: z.literal('ask'),
  question: z.string().trim().min(2).max(MAX_QUESTION_LENGTH),
  earlier: z
    .array(
      z.object({
        question: z.string().max(MAX_QUESTION_LENGTH),
        answer: z.string().max(3_000),
      }),
    )
    .max(3)
    .optional(),
  age: ChildAge.optional(),
})
