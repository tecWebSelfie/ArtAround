import { readFileSync } from 'node:fs'
import { createInstance, type TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import editing from '@/app/i18n/locales/it/editing.json'
import { translateRefusal } from '@/features/editing/lib/saving'

/**
 * Regression: a save the server refuses shows the server's English text in
 * every language, for refusals an author meets in the forms (a price without
 * the museum's badge, a private stop in a public tour). The messages are
 * copied from the collections, so the spec also checks they still match.
 */
let t: TFunction<'editing'>

beforeAll(async () => {
  const i18n = createInstance()
  await i18n.init({
    lng: 'it',
    ns: ['editing'],
    defaultNS: 'editing',
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
    resources: { it: { editing } },
  })
  t = i18n.getFixedT('it', 'editing')
})

describe('refusals of a save', () => {
  it.each([
    ['Only verified creators, curators and directors of the museum can sell contents.', /^Solo/],
    [
      'This content was bought or is used in public tours or other authors’ tours: it cannot become private.',
      /^Questo contenuto è stato acquistato/,
    ],
  ])('translates %s', (message, translated) => {
    expect(readFileSync('src/collections/Contents.ts', 'utf8')).toContain(message)
    expect(translateRefusal(t, message)).toMatch(translated)
  })

  it('translates a refusal that names contents, keeping their titles', () => {
    const tours = readFileSync('src/collections/Tours.ts', 'utf8')
    expect(tours).toContain("A tour with paid contents can't include non-commercial (NC) contents")
    expect(tours).toContain("A public tour can't include private contents")
    expect(
      translateRefusal(
        t,
        `A tour with paid contents can't include non-commercial (NC) contents of other authors: "The lute".`,
      ),
    ).toMatch(/^Un tour con contenuti a pagamento.*: "The lute"\.$/)
    expect(
      translateRefusal(
        t,
        `A public tour can't include private contents: "Mr. Fox", "B". Make the tour private or the contents public.`,
      ),
    ).toMatch(/^Un tour pubblico.*: "Mr\. Fox", "B"\. Rendi/)
  })

  it('shows an unknown message as it is', () => {
    expect(translateRefusal(t, 'Something: "new".')).toBe('Something: "new".')
  })
})
