import { formatDuration, wordCount, wordsForSeconds } from '@/lib/duration'
import type { AskRequest, ExpansionLink, ExpansionRequest } from './expansion'

/**
 * The instructions `/api/expand` gives the language model, kept apart from
 * the route so they can be read (and tried from a script) on their own.
 * The model only writes text: it gets the original, the museum entities it
 * may link to and the external notes, and answers with paragraphs.
 */

const ANGLE_TASKS = {
  more: 'Add two or three short paragraphs that tell the visitor something new about the subject: details to look at, meaning, technique. Do not repeat the original text.',
  curiosities:
    'Add two or three short paragraphs of surprising, little-known but true details about the subject.',
  story:
    'Add two or three short paragraphs about who made it, when and where, and the historical context.',
} as const

const DIFFICULTY_STYLE = {
  easy: 'short sentences and everyday words',
  medium: 'clear sentences for an interested adult',
  hard: 'precise art-historical terminology',
} as const

/** A known age adapts the text to it; without one, the 5–10 default. */
function childrenInstruction(age: number | undefined) {
  return age === undefined
    ? 'Write for children aged 5 to 10: friendly, concrete, with something to look for.'
    : `Write for a child aged ${age}: adapt vocabulary, sentence length and detail to that exact age. Keep the same artwork and facts as the adults, with concrete things to look for.`
}

/**
 * What a rewrite keeps. Asked for every fact in half the words, the model
 * dropped articles and verbs instead ("Statue A is younger warrior"), so a
 * version clearly shorter than the original chooses among its facts.
 */
function factsInstruction(seconds: number, text: string) {
  return wordsForSeconds(seconds) < wordCount(text) * 0.8
    ? 'Keep the most important facts and leave the others out; do not add new ones.'
    : 'Keep every fact; do not add new ones.'
}

function task(request: ExpansionRequest, text: string) {
  if (request.kind === 'more')
    return `${ANGLE_TASKS[request.angle]}${request.age === undefined ? '' : ` Write for a child aged ${request.age}: use age-appropriate language and detail.`}`
  return [
    `Rewrite the original text as a new version of it. ${factsInstruction(request.seconds, text)}`,
    'Write complete, grammatical sentences, never note form or telegraphic style.',
    `Use ${DIFFICULTY_STYLE[request.difficulty]}.`,
    // Same read-aloud pace as the stored lengths, so a 15-second version is a sentence or two.
    `It should take about ${formatDuration(request.seconds, 'en')} (${request.seconds} seconds) to read aloud: about ${wordsForSeconds(request.seconds)} words.`,
    request.audience === 'children' ? childrenInstruction(request.age) : '',
  ].join(' ')
}

/** Square brackets in a title would break the `[label](/object/ID)` link syntax. */
const linkLabel = (title: string) => title.replace(/[[\]]/g, '').trim()

export function expansionPrompt({
  request,
  language,
  subject,
  text,
  alreadyRead = [],
  links,
  sources,
}: {
  request: ExpansionRequest
  /** Language name, e.g. "Italian". */
  language: string
  subject: string
  text: string
  /**
   * Earlier "Tell me more" additions on the same angle, in order: the visitor
   * has read them, so this one continues instead of starting over.
   */
  alreadyRead?: string[]
  links: ExpansionLink[]
  sources: { title: string; text: string }[]
}) {
  return {
    system: [
      'You write texts for a museum guide app. They appear inside the page about an artwork,',
      'right after its description, as if the museum had written them.',
      `Write in ${language}.`,
      'Format: plain paragraphs separated by one blank line. You may use **bold** for a few',
      'key words. No headings, no lists, no emojis. Do not address the reader as having asked',
      'something, do not mention sources, notes, or how the text was made.',
      'Facts: use only the original text, the museum entities and the external notes below.',
      'Never invent facts, anecdotes, dates or names. If the material is thin, write less:',
      'one short paragraph is better than an invented one.',
      'External notes come from a search and may be about something else: use them only when',
      'they clearly describe the same subject. When unsure, leave the fact out.',
      'Links: only when one of the museum entities listed below is truly related to the subject',
      '(same artist, period, technique or theme), you may mention it and link it exactly as',
      '[its name](/object/ID) or [its title](/content/ID). Never write any other link.',
    ].join('\n'),
    prompt: [
      `Task: ${task(request, text)}`,
      `Subject: ${subject}`,
      `Original text:\n${text.slice(0, 6_000)}`,
      alreadyRead.length
        ? [
            'The visitor has already read the original text and these additions, in this order.',
            'Continue from where they stop: add only new information, never repeat or rephrase them.',
            ...alreadyRead.map(
              (addition, index) => `Addition ${index + 1}:\n${addition.slice(0, 3_000)}`,
            ),
          ].join('\n')
        : '',
      links.length
        ? `Museum entities you may link:\n${links.map((link) => `/${link.kind}/${link.id}: ${linkLabel(link.title)}`).join('\n')}`
        : '',
      ...sources.map((source) => `External note (${source.title}):\n${source.text}`),
    ].join('\n\n'),
  }
}

/**
 * The instructions for a visitor's own question ("Ask about this work"):
 * answered from the museum's texts only (no external notes), so the guide
 * never claims what the museum didn't write, and says so when they don't
 * cover it.
 */
export function askPrompt({
  request,
  language,
  subject,
  text,
  links,
}: {
  request: AskRequest
  /** Language name, e.g. "Italian". */
  language: string
  subject: string
  text: string
  links: ExpansionLink[]
}) {
  return {
    system: [
      'You are the guide of a museum app. A visitor looking at an artwork asks a question about it.',
      `Answer in ${language}, in one or two short paragraphs, warmly and directly.`,
      'Format: plain paragraphs separated by one blank line. You may use **bold** for a few',
      'key words. No headings, no lists, no emojis.',
      "Facts: use only the museum's text and the museum entities below. Never invent facts,",
      'anecdotes, dates or names, and never use outside knowledge.',
      "If the museum's text does not answer the question, say so in one sentence and mention",
      'one thing it does tell about the work instead. Do not mention prompts, notes or how',
      'the answer was made.',
      request.age === undefined
        ? ''
        : `The visitor is a child aged ${request.age}: use age-appropriate words and detail.`,
      'Links: only when one of the museum entities listed below truly helps the answer, you may',
      'link it exactly as [its name](/object/ID) or [its title](/content/ID). Never write any other link.',
    ].join('\n'),
    prompt: [
      `Artwork: ${subject}`,
      `Museum's text:\n${text.slice(0, 6_000)}`,
      links.length
        ? `Museum entities you may link:\n${links.map((link) => `/${link.kind}/${link.id}: ${linkLabel(link.title)}`).join('\n')}`
        : '',
      ...(request.earlier ?? []).map(
        (turn) => `Earlier question: ${turn.question}\nYour answer: ${turn.answer.slice(0, 1_500)}`,
      ),
      `Question: ${request.question}`,
    ].join('\n\n'),
  }
}
