import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Regression: keys added while iterating (translated in en and it only, as
 * AGENTS.md allows) reached production with an empty value in the other 22
 * languages, so those pages showed English: the cover picture hint, the
 * tour's museum picker, the checkout outcome, "Leave the map". Every key
 * with English text must have text in every language before a pull request.
 */
const LOCALES = path.resolve(__dirname, '../../src/app/i18n/locales')

function leaves(value: unknown, prefix = ''): [string, unknown][] {
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, child]) => leaves(child, `${prefix}${key}.`))
  return [[prefix.slice(0, -1), value]]
}

const read = (language: string, file: string) =>
  new Map(leaves(JSON.parse(readFileSync(path.join(LOCALES, language, file), 'utf8'))))

describe('every language has every translation', () => {
  const languages = readdirSync(LOCALES).filter((name) => name !== 'en')
  const files = readdirSync(path.join(LOCALES, 'en')).filter((file) => file.endsWith('.json'))

  it('reads the languages', () => {
    expect(languages.length).toBeGreaterThan(20)
  })

  it.each(languages)('%s fills every key English fills', (language) => {
    const missing = files.flatMap((file) => {
      const english = read('en', file)
      const translated = read(language, file)
      return [...english]
        .filter(([key, text]) => text !== '' && translated.get(key) === '')
        .map(([key]) => `${file}: ${key}`)
    })
    expect(missing).toEqual([])
  })
})
