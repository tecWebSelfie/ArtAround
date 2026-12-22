/**
 * "You are at {{destination}}" (`DirectionsBar`) is filled with a work's name
 * or with "the exit" / "your destination" in the nominative. Italian and
 * twelve other languages put a preposition right before it, which read "Sei
 * davanti a l'uscita": they need a form that takes any name as it is.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sentenceIn = (language: string) =>
  JSON.parse(readFileSync(`src/app/i18n/locales/${language}/tour-navigation.json`, 'utf8'))[
    'You are at {{destination}}'
  ] as string

describe('the arrival sentence', () => {
  it.each(['bg', 'cs', 'de', 'el', 'et', 'hr', 'it', 'lt', 'lv', 'pl', 'pt', 'sk', 'sl'])(
    'never joins a preposition to the destination in %s',
    (language) => {
      expect(sentenceIn(language)).toMatch(/: \{\{destination\}\}$/)
    },
  )
})
