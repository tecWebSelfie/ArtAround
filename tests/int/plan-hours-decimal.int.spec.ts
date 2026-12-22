import { createInstance } from 'i18next'
import { describe, expect, it } from 'vitest'

/**
 * Regression: the planner's "How much time do you have?" wrote an hour and a
 * half as "1.5 h" in every language, where most of ours use a decimal comma
 * (in Italian a point separates the thousands). The translations format the
 * number (`{{count, number}}`), so it follows the language.
 */
async function hours(lng: string, count: number) {
  const { default: planVisit } = await import(`@/app/i18n/locales/${lng}/plan-visit.json`)
  const i18n = createInstance()
  await i18n.init({
    lng,
    keySeparator: false,
    nsSeparator: false,
    resources: { [lng]: { p: planVisit } },
  })
  return i18n.t('{{count}} h', { ns: 'p', count })
}

describe('the hours of a planned visit', () => {
  it('uses the decimal mark of the language', async () => {
    expect(await hours('it', 1.5)).toBe('1,5 h')
    expect(await hours('de', 1.5)).toBe('1,5 h')
    expect(await hours('en', 1.5)).toBe('1.5 h')
    expect(await hours('it', 1)).toBe('1 h')
  })
})
