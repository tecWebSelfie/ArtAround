import type { z } from 'zod'
import type { AskRequestSchema, ExpansionRequestSchema } from './expansion-request'

/**
 * Pure rules shared by `/api/expand` (server) and `ContentExpansion` (browser)
 * for the extra texts shown in content/object modals:
 *
 * - which requests exist (`ExpansionRequest`): an addition ("Tell me more",
 *   "Curiosities", "Its story") or another version of the content
 *   (difficulty, reading time, audience);
 * - the text format: plain paragraphs separated by a blank line, `**bold**`,
 *   and links only to entities of the same museum, written as
 *   `[name](/object/ID)` or `[title](/content/ID)`.
 *
 * Both sides apply the same link rule, so a link the model invented is shown
 * as plain text while streaming and removed before the text is saved.
 */

export const EXPANSION_ANGLES = ['more', 'curiosities', 'story'] as const
export type ExpansionAngle = (typeof EXPANSION_ANGLES)[number]

export const AUDIENCES = ['everyone', 'children'] as const
export type Audience = (typeof AUDIENCES)[number]

/**
 * How many times in a row "Tell me more" can go further on the same angle.
 * Each step adds what the previous ones (and the original) didn't say.
 */
export const MAX_EXPANSION_STEPS = 4

/** One request for extra text, as `/api/expand` validates it (`expansion-request.ts`). */
export type ExpansionRequest = z.infer<typeof ExpansionRequestSchema>

/** A visitor's question about the work, answered by `/api/expand` and never saved. */
export type AskRequest = z.infer<typeof AskRequestSchema>

/** A museum entity the text may link to, with its thumbnail for the preview row. */
export type ExpansionLink = {
  kind: 'object' | 'content'
  id: string
  title: string
  thumbnail?: string | null
}

/**
 * The linkable entities travel at the start of the response body, on a first
 * line that begins with this marker (an ASCII record separator, never in
 * model text), then the text itself. Not a header: with every work of the
 * museum the list grows past nginx's default 4–8 KB header buffer, and the
 * proxy answers 502 instead of the text.
 */
const LINKS_PREFIX = '\u001eLINKS '

/** The first line of an `/api/expand` body: the links the text may use. */
export function linksLine(links: ExpansionLink[]) {
  return `${LINKS_PREFIX}${JSON.stringify(links)}\n`
}

/**
 * Splits a (partial) `/api/expand` body into its links and text. `ready` is
 * false while the links line has not fully arrived yet. A body without the
 * marker (older server, test mocks) is all text, with no links.
 */
export function splitExpansionBody(body: string): {
  ready: boolean
  links: ExpansionLink[]
  text: string
} {
  if (!body.startsWith(LINKS_PREFIX)) {
    return LINKS_PREFIX.startsWith(body)
      ? { ready: false, links: [], text: '' }
      : { ready: true, links: [], text: body }
  }
  const end = body.indexOf('\n')
  if (end === -1) return { ready: false, links: [], text: '' }
  let links: ExpansionLink[] = []
  try {
    links = JSON.parse(body.slice(LINKS_PREFIX.length, end)) as ExpansionLink[]
  } catch {
    links = []
  }
  return { ready: true, links, text: body.slice(end + 1) }
}

const LINK = /\[([^\]]+)\]\(\/(object|content)\/([A-Za-z0-9_-]+)\)/g

/** Replaces links to unknown entities with their plain label. */
export function keepKnownLinks(markdown: string, known: ReadonlySet<string>) {
  return markdown.replace(LINK, (match, label: string, _kind, id: string) =>
    known.has(id) ? match : label,
  )
}

/** A link still being written, or cut there, at the end of a text: `[Bronze B](/content/6b`. */
const UNFINISHED_LINK = /\[([^\]]*)(?:\]\([^)]*|\])?$/

/**
 * Whether a generated text stops halfway: the model broke off inside a link or
 * a sentence. A text like that must not be saved, or every later visitor gets
 * it. Closing quotes, brackets and bold marks may follow the last full stop.
 */
export function isCutShort(markdown: string) {
  const text = markdown.trim()
  return UNFINISHED_LINK.test(text) || !/[.!?…;:][\s"'»”’“)\]*_]*$/.test(text)
}

/**
 * The text to save once the model says it is done: null when it broke off
 * inside a link, else ended by a full stop, which a closing list or title
 * lacks. Without it the saved text would read as cut short and be written
 * again for every visitor.
 */
export function finishedText(markdown: string) {
  const text = markdown.trim()
  if (!text || UNFINISHED_LINK.test(text)) return null
  return isCutShort(text) ? `${text}.` : text
}

/** IDs of the entities a text links to, in order of first mention. */
export function linkedIds(markdown: string) {
  return [...new Set([...markdown.matchAll(LINK)].map((match) => match[3]))]
}

export type InlinePart =
  | { type: 'text'; text: string; bold: boolean; italic?: true }
  | { type: 'link'; text: string; kind: 'object' | 'content'; id: string }

/**
 * Splits one paragraph into text, bold, italic and link parts for rendering.
 * Only the inline marks above are asked for, plus the `*italics*` models add
 * unasked to titles and foreign words, so a small scanner is enough (no
 * markdown library in the browser). Italics hug their words: "2 * 3 * 4" has none.
 */
export function inlineParts(paragraph: string): InlinePart[] {
  const parts: InlinePart[] = []
  const pattern =
    /\*\*([^*]+)\*\*|\*([^\s*](?:[^*]*[^\s*])?)\*|\[([^\]]+)\]\(\/(object|content)\/([A-Za-z0-9_-]+)\)/g
  let last = 0
  for (const match of paragraph.matchAll(pattern)) {
    if (match.index > last) {
      parts.push({ type: 'text', text: paragraph.slice(last, match.index), bold: false })
    }
    const [, boldText, italicText, linkText, kind, id] = match
    if (boldText) parts.push({ type: 'text', text: boldText, bold: true })
    else if (italicText) parts.push({ type: 'text', text: italicText, bold: false, italic: true })
    else if (linkText && id) {
      parts.push({ type: 'link', text: linkText, kind: kind as 'object' | 'content', id })
    }
    last = match.index + match[0].length
  }
  if (last < paragraph.length) {
    parts.push({ type: 'text', text: paragraph.slice(last), bold: false })
  }
  return parts
}

/**
 * Paragraphs of a (possibly still streaming) text. While streaming, the last
 * paragraph is still being written, so only finished ones are returned: the
 * visitor sees whole paragraphs appear, never words being typed.
 */
export function finishedParagraphs(text: string, done: boolean) {
  const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.trim())
  if (!done) paragraphs.pop()
  // A text that broke off inside a link shows the link's words, never its code.
  return paragraphs.map((text) => text.replace(UNFINISHED_LINK, '$1')).filter(Boolean)
}

/** Paragraph → plain words for speech (links and bold read as their text). */
export function speakableText(paragraph: string) {
  return inlineParts(paragraph)
    .map((part) => part.text)
    .join('')
}
