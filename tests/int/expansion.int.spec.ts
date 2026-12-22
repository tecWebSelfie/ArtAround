import { describe, expect, it } from 'vitest'
import { must } from '@/lib/must'
import {
  finishedParagraphs,
  inlineParts,
  isCutShort,
  keepKnownLinks,
  linkedIds,
  linksLine,
  splitExpansionBody,
  speakableText,
} from '@/features/content-expansion/lib/expansion'

// "Tell me more" text rules (src/features/content-expansion/lib/expansion.ts), shared by /api/expand and
// the modal renderer.
const text =
  'The **Long Neck** is a [Madonna](/object/abc123) and a [fake](/object/zzz).\n\nSecond paragraph.\n\nStill wri'

describe('expansion text', () => {
  it('shows only finished paragraphs while streaming, all of them at the end', () => {
    expect(finishedParagraphs(text, false)).toHaveLength(2)
    expect(finishedParagraphs(text, true)).toHaveLength(3)
  })

  it('keeps links to known museum entities only', () => {
    const kept = keepKnownLinks(text, new Set(['abc123']))
    expect(kept).toContain('[Madonna](/object/abc123)')
    expect(kept).toContain('a fake.')
    expect(linkedIds(kept)).toEqual(['abc123'])
  })

  it('splits a paragraph into text, bold and link parts and reads it as plain words', () => {
    const first = must(finishedParagraphs(text, true)[0])
    expect(inlineParts(first).map((part) => part.type)).toEqual([
      'text',
      'text',
      'text',
      'link',
      'text',
      'link',
      'text',
    ])
    expect(speakableText(first)).toBe('The Long Neck is a Madonna and a fake.')
  })
})

// Regression: the model once broke off inside a link; the piece was saved and
// shown to every visitor, link code included.
describe('a text the model did not finish', () => {
  it.each([
    ['inside a link', 'He is younger than [Bronze B](/content/6b'],
    ["inside a link's name", 'He is younger than [Bronze'],
    ['inside a sentence', 'He is younger than his'],
  ])('is recognized when it stops %s', (_, cut) => expect(isCutShort(cut)).toBe(true))

  it.each([
    'He holds a shield.',
    'He is younger than [Bronze B](/content/6b1a).',
    'It is called **calm strength.**',
    'They called it “the Philosopher.”',
    'Look at his eyes!\n',
  ])('is not confused with a finished one: %s', (whole) => expect(isCutShort(whole)).toBe(false))

  it("shows the link's words, never its code", () => {
    expect(finishedParagraphs('He is younger than [Bronze B](/content/6b', true)).toEqual([
      'He is younger than Bronze B',
    ])
  })
})

// "Tell me more" goes on (requirement 6 of docs/plan/requisiti-18-33.md):
// each step is saved on its own and written knowing the earlier ones.
describe('progressive "Tell me more"', async () => {
  const { expansionPrompt } = await import('@/features/content-expansion/lib/expansion-prompt')
  const { previousStepsWhere, variantWhere } =
    await import('@/features/content-expansion/lib/expansion-variants')

  it('looks up each step on its own, older additions counting as the first', () => {
    const first = variantWhere('contents', 'c1', { kind: 'more', angle: 'story' })
    expect(JSON.stringify(first)).toContain('"exists":false')
    const third = variantWhere('contents', 'c1', { kind: 'more', angle: 'story', step: 3 })
    expect(third.and).toContainEqual({ step: { equals: 3 } })
    expect(previousStepsWhere('contents', 'c1', { angle: 'story', step: 3 }).and).toContainEqual({
      or: [{ step: { less_than: 3 } }, { step: { exists: false } }],
    })
  })

  it('tells the model what the visitor has already read', () => {
    const base: Parameters<typeof expansionPrompt>[0] = {
      request: { kind: 'more', angle: 'more', step: 2 },
      language: 'English',
      subject: 'Ecstasy of Saint Cecilia',
      text: 'Saint Cecilia lowers her organ.',
      links: [],
      sources: [],
    }
    const prompt = expansionPrompt({ ...base, alreadyRead: ['The instruments at her feet.'] })
    expect(prompt.prompt).toContain('already read the original text and these additions')
    expect(prompt.prompt).toContain('Addition 1:\nThe instruments at her feet.')
    expect(expansionPrompt(base).prompt).not.toContain('Addition 1')
  })
})

// Regression: a shorter version was asked to keep every fact in half the words,
// and came back in note form ("Statue A is younger warrior").
describe('a rewritten version', async () => {
  const { expansionPrompt } = await import('@/features/content-expansion/lib/expansion-prompt')
  const promptFor = (seconds: number) =>
    expansionPrompt({
      request: { kind: 'version', difficulty: 'easy', seconds, audience: 'everyone' },
      language: 'Italian',
      subject: 'Riace Bronze A',
      // 80 words: about 32 seconds read aloud.
      text: 'word '.repeat(80),
      links: [],
      sources: [],
    }).prompt

  it('leaves facts out when it must be shorter, in full sentences', () => {
    expect(promptFor(16)).toContain('Keep the most important facts and leave the others out')
    expect(promptFor(16)).not.toContain('Keep every fact')
    expect(promptFor(16)).toContain('complete, grammatical sentences')
  })

  it('keeps every fact at the same length', () => {
    expect(promptFor(32)).toContain('Keep every fact')
  })
})

// "Ask about this work" (AskComposer → /api/expand with `kind: 'ask'`).
describe('a visitor question', async () => {
  const { askPrompt } = await import('@/features/content-expansion/lib/expansion-prompt')
  const { AskRequestSchema } = await import('@/features/content-expansion/lib/expansion-request')

  it('is answered from the museum text only, with the earlier turns as context', () => {
    const prompt = askPrompt({
      request: {
        kind: 'ask',
        question: 'And who paid for it?',
        earlier: [{ question: 'Who made it?', answer: 'Raphael painted it.' }],
      },
      language: 'English',
      subject: 'Ecstasy of Saint Cecilia',
      text: 'Commissioned by Elena Duglioli for San Giovanni in Monte.',
      links: [],
    })
    expect(prompt.system).toContain("use only the museum's text")
    expect(prompt.system).toContain('never use outside knowledge')
    expect(prompt.prompt).toContain('Commissioned by Elena Duglioli')
    expect(prompt.prompt).toContain(
      'Earlier question: Who made it?\nYour answer: Raphael painted it.',
    )
    // The question comes last, after the context it may refer to.
    expect(prompt.prompt.trimEnd().endsWith('Question: And who paid for it?')).toBe(true)
  })

  it('accepts short questions and at most three earlier turns', () => {
    const turn = { question: 'q', answer: 'a' }
    expect(AskRequestSchema.safeParse({ kind: 'ask', question: '  Why?  ' }).data?.question).toBe(
      'Why?',
    )
    expect(AskRequestSchema.safeParse({ kind: 'ask', question: 'x' }).success).toBe(false)
    expect(AskRequestSchema.safeParse({ kind: 'ask', question: 'x'.repeat(301) }).success).toBe(
      false,
    )
    expect(
      AskRequestSchema.safeParse({
        kind: 'ask',
        question: 'Why?',
        earlier: [turn, turn, turn, turn],
      }).success,
    ).toBe(false)
  })
})

describe('/api/expand body: links line, then text', () => {
  const links = [{ kind: 'object' as const, id: 'a1', title: 'A work', thumbnail: null }]

  it('round-trips the links and keeps the text', () => {
    const body = linksLine(links) + '[A work](/object/a1) is old.\n\nMore.'
    expect(splitExpansionBody(body)).toEqual({
      ready: true,
      links,
      text: '[A work](/object/a1) is old.\n\nMore.',
    })
  })

  it('waits while the links line is still arriving', () => {
    const line = linksLine(links)
    expect(splitExpansionBody(line.slice(0, 3)).ready).toBe(false)
    expect(splitExpansionBody(line.slice(0, -1)).ready).toBe(false)
    expect(splitExpansionBody(line)).toEqual({ ready: true, links, text: '' })
  })

  it('reads a body without the marker as plain text', () => {
    expect(splitExpansionBody('[A work](/object/a1)')).toEqual({
      ready: true,
      links: [],
      text: '[A work](/object/a1)',
    })
  })
})

// Regression: the model also writes *italics* for foreign words and titles,
// and visitors read (and heard) the asterisks.
describe('italics', () => {
  it('renders them as emphasis, alone or beside bold', () => {
    expect(inlineParts('On the base—*Opus Magistri*—is **his** *name*.')).toEqual([
      { type: 'text', text: 'On the base—', bold: false },
      { type: 'text', text: 'Opus Magistri', bold: false, italic: true },
      { type: 'text', text: '—is ', bold: false },
      { type: 'text', text: 'his', bold: true },
      { type: 'text', text: ' ', bold: false },
      { type: 'text', text: 'name', bold: false, italic: true },
      { type: 'text', text: '.', bold: false },
    ])
    expect(speakableText('The *Opus* of Giotto')).toBe('The Opus of Giotto')
  })

  it('leaves a lone asterisk or a multiplication alone', () => {
    expect(speakableText('2 * 3 * 4 metres*')).toBe('2 * 3 * 4 metres*')
  })
})
