/**
 * The demo quiz's explanations for a database seeded before they existed
 * (`backfillDemoQuizExplanations`), run by the production seed (`src/seed.ts`)
 * on every boot and by `pnpm seed:demo`. Apart from `seed-demo-museum.ts`,
 * which creates the quiz, to keep that script under the lint's line limit.
 */
import type { Payload } from 'payload'
import { TOURS } from './demo-museum-data'

/**
 * Gives the demo quiz's questions the explanation the quiz intro promises
 * ("with a short explanation") when they were seeded before it existed: the
 * production seed creates the demo museum once (`onlyIfMissing`), so a
 * database seeded earlier would keep showing a bare "Not quite." forever.
 * Only an empty explanation is filled, matched by the English prompt, so the
 * staff's own wording is never overwritten. Safe to run on every boot.
 * Returns how many questions it filled.
 */
export async function backfillDemoQuizExplanations(payload: Payload) {
  let filled = 0
  for (const tour of TOURS) {
    for (const { prompt, explanation } of tour.quiz) {
      const { docs } = await payload.find({
        collection: 'quizQuestions',
        locale: 'en',
        depth: 0,
        limit: 10,
        pagination: false,
        where: { prompt: { equals: prompt } },
        select: { explanation: true },
      })
      for (const question of docs) {
        if (question.explanation?.trim()) continue
        await payload.update({
          collection: 'quizQuestions',
          id: question.id,
          locale: 'en',
          depth: 0,
          data: { explanation },
        })
        filled++
      }
    }
  }
  return filled
}
