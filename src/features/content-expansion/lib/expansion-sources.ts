import 'server-only'

import { createMCPClient } from '@ai-sdk/mcp'
import { WIKIMEDIA_USER_AGENT, wikipediaArticle } from '@/features/subjects/lib/wikidata'
import { normalize } from '@/lib/text-match'

/**
 * External facts for `/api/expand`, from two public, authoritative sources:
 *
 * - Wikidata, through Wikimedia Deutschland's hosted MCP server
 *   (`search_items` finds the item, `get_statements` lists its facts: author,
 *   date, location, movement…);
 * - Wikipedia, whose summary of the work's own article comes in the visitor's
 *   language (else in English).
 *
 * Our server calls these tools itself, once each, before the single model
 * call. The model never chooses which URL to open, and one expansion costs
 * one model request instead of several tool round-trips (the Groq free tier
 * allows 8,000 tokens a minute). Every lookup has a short timeout and fails
 * silently: without sources the text is written from the museum's own data.
 */

export type ExternalSource = { title: string; url: string; text: string }

const WIKIDATA_MCP_URL = 'https://wd-mcp.wmcloud.org/mcp'
// Wikidata needs about 9 s (MCP handshake, tool list, search, statements).
const TIMEOUT_MS = 10_000
/** Keeps each source to roughly 500 tokens of the prompt. */
const MAX_SOURCE_CHARS = 2_000

/** Text of an MCP tool result (`{ content: [{ type: 'text', text }] }`). */
function toolText(result: unknown) {
  const content = (result as { content?: { type: string; text?: string }[] })?.content ?? []
  return content.map((part) => (part.type === 'text' ? (part.text ?? '') : '')).join('\n')
}

/**
 * Whether a page or item is titled like the work: the same words, give or
 * take short ones ("Madonna dei Bargellini"). Any longer word more makes it
 * something else: "Mona Lisa Smile" is a film.
 */
function titledLike(title: string, name: string) {
  const words = (text: string) => {
    const all = normalize(text).split(' ')
    const long = all.filter((word) => word.length > 3)
    // A name of short words only ("Eva") is compared whole.
    return (long.length ? long : all).sort().join(' ')
  }
  return words(title) === words(name)
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('source timed out')), TIMEOUT_MS),
    ),
  ])
}

/**
 * Facts about the work from Wikidata. With the work's own Q-id
 * (`objects.wikidataId`) its statements are read directly; without one, the
 * first search result is used when it is named like the work.
 */
async function wikidataFacts(
  query: string,
  lang: string,
  wikidataId?: string,
): Promise<ExternalSource | null> {
  const client = await createMCPClient({ transport: { type: 'http', url: WIKIDATA_MCP_URL } })
  try {
    const tools = await client.tools()
    if (!tools.search_items || !tools.get_statements) return null // server without the Wikidata tools
    const call = { toolCallId: 'expand', messages: [], context: {} }
    let qid = wikidataId
    let label = query
    if (!qid) {
      // Lines look like "Q867403: Madonna with the Long Neck — painting by Parmigianino".
      const found = toolText(await tools.search_items.execute({ query, lang }, call))
      const first = /^(Q\d+): (.+)$/m.exec(found)
      // Another work's facts are worse than none (the label ends at the dash).
      if (!first || !titledLike(first[2]?.split(' — ')[0] ?? '', query)) return null
      ;[, qid, label] = first as unknown as [string, string, string]
    }
    const facts = toolText(await tools.get_statements.execute({ entity_id: qid, lang }, call))
    return {
      title: `Wikidata: ${label}`,
      url: `https://www.wikidata.org/wiki/${qid}`,
      text: `${label}\n${facts}`.slice(0, MAX_SOURCE_CHARS),
    }
  } finally {
    await client.close()
  }
}

const wikipediaHeaders = { 'User-Agent': WIKIMEDIA_USER_AGENT }

/**
 * The first search result for a work without a Wikidata item, only when it is
 * titled like the work: Wikipedia always finds something ("Saint George and
 * the Dragon" gave the actor George Lazenby), and facts about something else
 * are worse than none.
 */
async function articleNamed(query: string, language: string) {
  const search = await fetch(
    `https://${language}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=1`,
    { headers: wikipediaHeaders },
  )
  const page = ((await search.json()) as { pages?: { title: string }[] }).pages?.[0]
  return page && titledLike(page.title, query) ? { language, title: page.title } : null
}

/** The summary of the article about the work: its Wikidata item's own, else one of its name. */
async function wikipediaSummary(
  query: string,
  lang: string,
  wikidataId?: string,
): Promise<ExternalSource | null> {
  // The language only ever picks a Wikipedia subdomain, so it must be a plain code.
  const language = /^[a-z]{2,3}$/.test(lang) ? lang : 'en'
  const article = await (wikidataId
    ? wikipediaArticle(wikidataId, language)
    : articleNamed(query, language))
  if (!article) return null
  const wiki = article.language
  const key = article.title.replaceAll(' ', '_')
  const summary = await fetch(
    `https://${wiki}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`,
    { headers: wikipediaHeaders },
  )
  const json = (await summary.json()) as {
    title?: string
    type?: string
    extract?: string
    content_urls?: { desktop?: { page?: string } }
  }
  // A disambiguation page is a list of namesakes, not facts about the work.
  if (!json.extract || json.type === 'disambiguation') return null
  return {
    title: `Wikipedia: ${json.title ?? article.title}`,
    url: json.content_urls?.desktop?.page ?? `https://${wiki}.wikipedia.org/wiki/${key}`,
    text: json.extract.slice(0, MAX_SOURCE_CHARS),
  }
}

/** Both lookups in parallel; whatever answers in time is used. */
export async function externalSources(
  query: string,
  lang: string,
  wikidataId?: string,
): Promise<ExternalSource[]> {
  const results = await Promise.allSettled([
    withTimeout(wikidataFacts(query, lang, wikidataId)),
    withTimeout(wikipediaSummary(query, lang, wikidataId)),
  ])
  return results.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  )
}
