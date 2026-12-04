'use server'

import { searchWikidataAction } from '@/components/editing/forms/wikidata-actions'
import type { WikidataSearchResult } from '@/lib/wikidata'

/**
 * Wikidata items named like a new object's title, for the creation modal's
 * "Work on Wikidata" field (`WikidataMatchField`): the same signed-in-only
 * search as the object form's field. A separate `./actions` module so
 * stories can swap it (`__mocks__/actions.ts`, `serverActionMocks` in
 * .storybook/main.ts) without bundling Payload.
 */
export async function searchWikidataWorks(
  title: string,
  language: string,
): Promise<WikidataSearchResult[]> {
  return searchWikidataAction(title, language)
}
