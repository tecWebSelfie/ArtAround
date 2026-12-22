import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/**
 * Regression: the facts of "Tell me more" and "For children" came from
 * Wikipedia's first search result for the work's name, whatever it was. On
 * the Italian Wikipedia "Ecstasy of Saint Cecilia" gave Ennio Morricone and
 * "Saint George and the Dragon" the actor George Lazenby: the text written
 * from them was saved and served to every visitor. The article is now the one
 * the work's Wikidata item links to; without an item, a result counts only
 * when it is titled like the work.
 */
vi.mock('server-only', () => ({}))
// The Wikidata tools server is not what is under test: it is down here.
vi.mock('@ai-sdk/mcp', () => ({ createMCPClient: () => Promise.reject(new Error('down')) }))
const { externalSources } = await import('@/features/content-expansion/lib/expansion-sources')

/** The article links of the Wikidata item, and what each wiki's search finds first. */
let sitelinks: Record<string, { title: string }>
let firstResult: string
beforeEach(() => {
  vi.stubGlobal('fetch', async (input: string | URL) => {
    const url = new URL(input)
    if (url.host === 'www.wikidata.org')
      return Response.json({ entities: { Q1103801: { id: 'Q1103801', sitelinks } } })
    if (url.pathname.endsWith('/search/page'))
      return Response.json({
        pages: [{ key: firstResult.replaceAll(' ', '_'), title: firstResult }],
      })
    const key = decodeURIComponent(url.pathname.split('/').at(-1)!)
    return Response.json({
      title: key.replaceAll('_', ' '),
      type: key === 'David' ? 'disambiguation' : 'standard',
      extract: `About ${key} (${url.host})`,
    })
  })
})
afterEach(() => vi.unstubAllGlobals())

const titles = async (name: string, wikidataId?: string) =>
  (await externalSources(name, 'it', wikidataId)).map(({ title }) => title)

it("reads the article the work's Wikidata item links to", async () => {
  firstResult = 'Ennio Morricone'
  sitelinks = { itwiki: { title: 'Estasi di santa Cecilia' }, enwiki: { title: 'The Ecstasy' } }
  expect(await titles('Ecstasy of Saint Cecilia', 'Q1103801')).toEqual([
    'Wikipedia: Estasi di santa Cecilia',
  ])
})

it('falls back to the English article, and to none when the item has neither', async () => {
  firstResult = 'Ennio Morricone'
  sitelinks = { enwiki: { title: 'The Ecstasy' } }
  const [english] = await externalSources('Ecstasy of Saint Cecilia', 'it', 'Q1103801')
  expect(english?.text).toContain('en.wikipedia.org')
  sitelinks = {}
  expect(await titles('Ecstasy of Saint Cecilia', 'Q1103801')).toEqual([])
})

it('without a Wikidata item, takes a result only when it is titled like the work', async () => {
  firstResult = 'George Lazenby'
  expect(await titles('Saint George and the Dragon')).toEqual([])
  firstResult = 'Madonna dei Bargellini'
  expect(await titles('Madonna Bargellini')).toEqual(['Wikipedia: Madonna dei Bargellini'])
  // The film, not the painting: the name is only part of the title.
  firstResult = 'Mona Lisa Smile'
  expect(await titles('Mona Lisa')).toEqual([])
  firstResult = 'Ada'
  expect(await titles('Eva')).toEqual([])
})

it('takes no facts from a page that only lists what a name can mean', async () => {
  firstResult = 'David'
  expect(await titles('David')).toEqual([])
})
