'use server'

/**
 * Server Actions of the object form's "Link a known work" field
 * (`WikidataMatchField`): Wikidata lookup/preview for signed-in users. Separate
 * module so Storybook can swap it (`__mocks__/actions.ts`); see
 * docs/subjects-and-wikidata.md.
 */

import { getSession } from '@/features/auth/lib/session'
import { searchWikidata, type WikidataSearchResult } from '@/features/subjects/lib/wikidata'
import {
  findArtwork,
  workPreview,
  type WorkPreview,
} from '@/features/subjects/lib/wikidata-artwork'
import { z } from 'zod'

/**
 * Server Actions of the creation modal's "Link a known work" field
 * (`WikidataMatchField`). A separate `./actions` module so stories can swap
 * it (`__mocks__/actions.ts`, `serverActionMocks` in .storybook/main.ts)
 * without bundling Payload. Signed-in users only: each call reaches
 * Wikidata. Wikidata errors are thrown, so the field can tell an outage from
 * "no match".
 */
const Language = z.string().regex(/^[a-z]{2,3}$/)
const Title = z.string().max(200)

export type WorkLookup = {
  results: WikidataSearchResult[]
  /**
   * The one work of art named exactly like the title (the automatic flow's
   * rule, `findArtwork`): the field preselects it.
   */
  match: string | null
}

/** Items named like a new object's title, and the exact work among them. */
export async function lookUpWikidataWork(title: string, language: string): Promise<WorkLookup> {
  const { user } = await getSession()
  const query = Title.safeParse(title)
  const lang = Language.safeParse(language)
  if (!user || !query.success || !lang.success) return { results: [], match: null }
  const [results, work] = await Promise.all([
    searchWikidata(query.data, lang.data),
    findArtwork(query.data),
  ])
  // The exact work may not be among the results in the curator's language.
  if (work && !results.some((result) => result.id === work.id)) {
    results.unshift({ id: work.id, label: work.label, description: work.description ?? null })
  }
  return { results, match: work?.id ?? null }
}

/** The chosen item's label, description and picture, for its preview card. */
export async function previewWikidataWork(
  id: string,
  language: string,
): Promise<WorkPreview | null> {
  const { user } = await getSession()
  const lang = Language.safeParse(language)
  if (!user || !lang.success) return null
  return workPreview(id, lang.data)
}
