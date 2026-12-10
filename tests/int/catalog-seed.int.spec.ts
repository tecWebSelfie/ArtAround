import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CATALOG_AUTHORS,
  CATALOG_MUSEUMS,
  CATALOG_OBJECTS,
  CATALOG_TOURS,
  EXAMPLE_MUSEUM_NAME,
} from '../../scripts/catalog-data'
import { seedAssetPath } from '../../scripts/seed-media'

/**
 * The base seed's catalog of real museums (`scripts/catalog-data.ts`): the
 * data is checked here, `seedCatalog` writes it. Every record must be
 * complete, with its photo in the repository, since the deploy's boot seeds
 * offline.
 */
describe('catalog seed data', () => {
  const contents = CATALOG_OBJECTS.flatMap((object) => object.contents)
  const museumOfContent = new Map(
    CATALOG_MUSEUMS.flatMap((museum) =>
      museum.objects.flatMap((object) =>
        object.contents.map((c) => [c.title, museum.key] as const),
      ),
    ),
  )

  it('has a photo in seed-assets for every museum and every work', () => {
    for (const museum of CATALOG_MUSEUMS)
      expect(existsSync(seedAssetPath('museums', museum.key))).toBe(true)
    for (const object of CATALOG_OBJECTS)
      expect(existsSync(seedAssetPath('objects', object.key))).toBe(true)
  })

  it('gives every work the facts a visitor reads, and unique names and keys', () => {
    for (const object of CATALOG_OBJECTS) {
      expect(object.description.length).toBeLessThanOrEqual(500)
      for (const field of ['artist', 'dating', 'provenance', 'creditLine', 'rights'] as const) {
        expect(object[field], `${object.name}: ${field}`).not.toBe('')
      }
      expect(object.contents.length).toBeGreaterThan(0)
    }
    // Works with no Wikidata item (the Museo Galileo's instruments) have no id.
    const wikidataIds = CATALOG_OBJECTS.flatMap(({ wikidataId }) =>
      wikidataId ? [wikidataId] : [],
    )
    for (const id of wikidataIds) expect(id).toMatch(/^Q\d+$/)
    const keys = CATALOG_OBJECTS.map(({ key }) => key)
    expect(new Set(keys).size).toBe(keys.length)
    const names = CATALOG_OBJECTS.flatMap(({ name, legacyNames = [] }) => [name, ...legacyNames])
    expect(new Set(names).size).toBe(names.length)
    const titles = contents.flatMap(({ title, legacyTitles = [] }) => [title, ...legacyTitles])
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('keeps the names the end-to-end specs look up', () => {
    expect(CATALOG_OBJECTS.some(({ name }) => name === 'Il Quarto Stato')).toBe(true)
    expect(CATALOG_MUSEUMS.some(({ name }) => name === EXAMPLE_MUSEUM_NAME)).toBe(false)
  })

  it('builds every tour from contents of its own museum, two stops at least', () => {
    for (const tour of CATALOG_TOURS) {
      expect(tour.stops.length).toBeGreaterThanOrEqual(2)
      // The stop's title in the comparison names the failing one.
      for (const stop of tour.stops) {
        expect([stop, museumOfContent.get(stop)]).toEqual([stop, tour.museumKey])
      }
    }
    const titles = CATALOG_TOURS.flatMap(({ title, legacyTitles = [] }) => [title, ...legacyTitles])
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('has real contact details and a demo author for every museum', () => {
    const authors = new Set<string>(CATALOG_AUTHORS.map(({ email }) => email))
    for (const museum of CATALOG_MUSEUMS) {
      expect(museum.shortDescription.length).toBeLessThanOrEqual(100)
      expect(museum.phone).toMatch(/^\+39 [\d ]+$/)
      expect(museum.website).toMatch(/^https:\/\//)
      expect(authors.has(museum.staff)).toBe(true)
    }
    for (const content of contents) expect(authors.has(content.author)).toBe(true)
  })

  it('turns every "[DEV]" placeholder of the example museum into a real record', () => {
    const legacy = [
      ...CATALOG_OBJECTS.flatMap(({ legacyNames = [] }) => legacyNames),
      ...contents.flatMap(({ legacyTitles = [] }) => legacyTitles),
      ...CATALOG_TOURS.flatMap(({ legacyTitles = [] }) => legacyTitles),
    ]
    expect(legacy.filter((name) => name.startsWith('[DEV]'))).toHaveLength(6)
    const current = [
      ...CATALOG_OBJECTS.map(({ name }) => name),
      ...contents.map(({ title }) => title),
      ...CATALOG_TOURS.map(({ title }) => title),
    ]
    expect(current.some((name) => name.includes('[DEV]'))).toBe(false)
  })
})
