import { createInstance } from 'i18next'
import { describe, expect, it } from 'vitest'
// Not `it`/`en`: `it` would shadow Vitest's `it`.
import enQuiz from '@/app/i18n/locales/en/tour-quiz.json'
import itQuiz from '@/app/i18n/locales/it/tour-quiz.json'

/**
 * Regression: the quiz intro warned "Ti mancano ancora 1 tappe su 14" (one
 * stop left, plural noun). The warning now passes `count`, so i18next picks
 * the singular or plural form (`QuizParts.tsx`).
 */
const KEY = '{{count}} of {{total}} stops are still ahead of you. Some questions may be about them.'

async function translator(lng: 'en' | 'it') {
  const i18n = createInstance()
  await i18n.init({
    lng,
    resources: { en: { 'tour-quiz': enQuiz }, it: { 'tour-quiz': itQuiz } },
    defaultNS: 'tour-quiz',
    interpolation: { escapeValue: false },
  })
  return i18n.t.bind(i18n)
}

describe('quiz intro: stops still ahead', () => {
  it('says "1 tappa" for one stop and "3 tappe" for more in Italian', async () => {
    const t = await translator('it')
    expect(t(KEY, { count: 1, total: 14 })).toBe(
      'Ti manca ancora 1 tappa su 14. Alcune domande potrebbero riguardarla.',
    )
    expect(t(KEY, { count: 3, total: 14 })).toBe(
      'Ti mancano ancora 3 tappe su 14. Alcune domande potrebbero riguardarle.',
    )
  })

  it('agrees the verb with one stop in English', async () => {
    const t = await translator('en')
    expect(t(KEY, { count: 1, total: 14 })).toBe(
      '1 of 14 stops is still ahead of you. Some questions may be about it.',
    )
  })
})
