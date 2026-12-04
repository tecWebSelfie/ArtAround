import type { WikidataSearchResult } from '@/lib/wikidata'
import { fn } from 'storybook/test'

/**
 * Storybook stand-in for the editor panels' Server Actions (stories resolve
 * `./actions` here: `serverActionMocks` in .storybook/main.ts). A title
 * containing "mona lisa" finds the painting and a film; anything else, nothing.
 */
export const MONA_LISA_RESULTS: WikidataSearchResult[] = [
  { id: 'Q12418', label: 'Mona Lisa', description: 'oil painting by Leonardo da Vinci' },
  { id: 'Q574057', label: 'Mona Lisa', description: '1986 film by Neil Jordan' },
]

export const searchWikidataWorks = fn(async (title: string) =>
  /mona lisa/i.test(title) ? MONA_LISA_RESULTS : [],
).mockName('searchWikidataWorks')
