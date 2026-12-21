import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'

/**
 * Regression: Fish Audio has no language parameter, it infers the accent from
 * the voice. Every language was read by the English voice "Sarah", so the app
 * in Italian sounded like an American speaking Italian. Spoken replies
 * (`/api/speech`) and the contents' read-aloud audio must pick a native voice
 * of the visitor's language, and a stored audio read by another voice must be
 * stale. The speech provider is mocked: no Fish Audio call.
 */

const generateSpeech = vi.fn(async () => ({
  audio: { uint8Array: new Uint8Array([0xff, 0xfb, 0x90, 0x00]), mediaType: 'audio/mpeg' },
}))
vi.mock('ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('ai')>()),
  generateSpeech,
}))

const { speechVoice, SPEECH_VOICES } = await import('@/features/ai/lib/speech-voices')
const { audioTextHash } = await import('@/features/contents/lib/content-audio')
const { POST } = await import('@/app/api/speech/route')
const { generateContentAudio } = await import('@/tasks/generateContentAudio')
const { mockBody } = await import('@/mocks/content.mock')
const { default: i18nConfig } = await import('@/../i18n.config')

const ENGLISH = speechVoice('en')

const speak = (body: unknown) =>
  POST(
    new Request('http://localhost/api/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
      body: JSON.stringify(body),
    }),
  )

describe('speech voice per language', () => {
  beforeEach(() => generateSpeech.mockClear())

  it('has a voice for every app language, native where Fish Audio has one', () => {
    for (const language of i18nConfig.supportedLngs as string[])
      expect(speechVoice(language)).toMatch(/^[0-9a-f]{32}$/)
    expect(speechVoice('it')).not.toBe(ENGLISH)
    expect(speechVoice('de')).not.toBe(ENGLISH)
    // Regional variants and unknown codes fall back to the base language, then English.
    expect(speechVoice('it-IT')).toBe(speechVoice('it'))
    expect(speechVoice('xx')).toBe(ENGLISH)
    expect(speechVoice(undefined)).toBe(ENGLISH)
    expect(new Set(Object.values(SPEECH_VOICES)).size).toBeGreaterThan(20)
  })

  it('/api/speech reads Italian with the Italian voice', async () => {
    const response = await speak({ text: 'Benvenuti al museo.', language: 'it' })
    expect(response.status).toBe(200)
    expect(generateSpeech).toHaveBeenCalledWith(
      expect.objectContaining({ voice: speechVoice('it') }),
    )
  })

  it('/api/speech keeps English when no language is sent', async () => {
    await speak({ text: 'Welcome.' })
    expect(generateSpeech).toHaveBeenCalledWith(expect.objectContaining({ voice: ENGLISH }))
  })

  it('the read-aloud audio of an Italian translation uses the Italian voice', async () => {
    const writes: { collection: string; data: Record<string, unknown> }[] = []
    const req = {
      payload: {
        findByID: async () => ({ title: 'Un cavaliere', body: mockBody('Pochi quadri.') }),
        find: async () => ({ docs: [] }),
        create: async (args: { collection: string; data: Record<string, unknown> }) => {
          writes.push(args)
          return args.data
        },
        update: async () => ({}),
      },
    } as unknown as PayloadRequest
    await generateContentAudio(req, { contentId: 'c1', locale: 'it' })
    expect(generateSpeech).toHaveBeenCalledWith(
      expect.objectContaining({ voice: speechVoice('it') }),
    )
    expect(writes[0]?.data).toMatchObject({ locale: 'it', voice: speechVoice('it') })
  })

  it('an audio read by another language voice is stale', () => {
    // Same text, different voice: the Italian audio stored with "Sarah" regenerates.
    expect(audioTextHash('Testo', 'it')).not.toBe(audioTextHash('Testo', 'en'))
    expect(audioTextHash('Testo', 'it')).toBe(audioTextHash(' Testo ', 'it'))
  })
})
