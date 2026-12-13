import type { WikidataSearchResult } from '@/features/subjects/lib/wikidata'
import type { WorkPreview } from '@/features/subjects/lib/wikidata-artwork'
import { fn } from 'storybook/test'

/**
 * Storybook stand-in for the editor panels' Server Actions (stories resolve
 * `./actions` here: `serverActionMocks` in .storybook/main.ts):
 * - "Mona Lisa" (exactly) finds the painting and a film, and the painting is
 *   the exact work (preselected);
 * - a title containing "mona lisa" finds both, with no exact work;
 * - "offline" fails like a Wikidata outage; anything else finds nothing.
 */
export const MONA_LISA_RESULTS: WikidataSearchResult[] = [
  { id: 'Q12418', label: 'Mona Lisa', description: 'oil painting by Leonardo da Vinci' },
  { id: 'Q574057', label: 'Mona Lisa', description: '1986 film by Neil Jordan' },
]

export const lookUpWikidataWork = fn(async (title: string) => {
  if (/offline/i.test(title)) throw new Error('Wikidata is unreachable')
  if (!/mona lisa/i.test(title)) return { results: [], match: null }
  const exact = title.trim().toLowerCase() === 'mona lisa'
  return { results: MONA_LISA_RESULTS, match: exact ? 'Q12418' : null }
}).mockName('lookUpWikidataWork')

// An inline picture: stories reach no network.
const PICTURE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><rect width="4" height="5" fill="#6b5a3a"/><ellipse cx="2" cy="2" rx="1" ry="1.3" fill="#c9a46a"/></svg>',
  )

export const previewWikidataWork = fn(async (id: string): Promise<WorkPreview | null> => {
  const result = MONA_LISA_RESULTS.find((item) => item.id === id)
  if (!result) return null
  return {
    id,
    label: result.label,
    description: result.description ?? undefined,
    imageUrl: id === 'Q12418' ? PICTURE : undefined,
    // The painting: its model is built from its picture.
    ...(id === 'Q12418' && { flat: true }),
  }
}).mockName('previewWikidataWork')
