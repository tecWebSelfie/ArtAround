/**
 * Groq's quota is per model: when the main text model is refused with 429, both
 * Groq clients (AI SDK routes, translator) must answer through the fallback one.
 */
import { generateText, streamText } from 'ai'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import OpenAI from 'openai'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { FALLBACK_TEXT_MODEL, groqFetch, TEXT_MODEL } from '@/features/ai/lib/groq-fallback'

const URL = 'https://api.groq.com/openai/v1/chat/completions'
/** The models asked for, in order, and those out of quota. */
let asked: string[] = []
let exhausted: string[] = []

const server = setupServer(
  http.post(URL, async ({ request }) => {
    const { model, stream } = (await request.json()) as { model: string; stream?: boolean }
    asked.push(model)
    if (exhausted.includes(model)) {
      // The shape of Groq's own refusal.
      const error = {
        message: 'Rate limit reached',
        type: 'requests',
        code: 'rate_limit_exceeded',
      }
      return HttpResponse.json({ error }, { status: 429 })
    }
    const base = { id: '1', created: 1, model }
    if (stream) {
      const chunk = {
        ...base,
        object: 'chat.completion.chunk',
        choices: [
          { index: 0, delta: { role: 'assistant', content: 'ciao' }, finish_reason: 'stop' },
        ],
      }
      return new HttpResponse(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    return HttpResponse.json({
      ...base,
      object: 'chat.completion',
      choices: [
        { index: 0, message: { role: 'assistant', content: 'ciao' }, finish_reason: 'stop' },
      ],
    })
  }),
)

/** The real provider, whatever AI_MOCK or key the shell has. */
async function realTextModel() {
  vi.stubEnv('AI_MOCK', 'false')
  vi.stubEnv('GROQ_API_KEY', 'test-key')
  vi.resetModules()
  return (await import('@/features/ai/lib/ai-models')).textModel()
}

describe('Groq text model fallback', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => {
    asked = []
    exhausted = []
    vi.unstubAllEnvs()
  })
  afterAll(() => server.close())

  it('uses only the main model while it has quota', async () => {
    const { text } = await generateText({ model: await realTextModel(), prompt: 'hi' })
    expect(text).toBe('ciao')
    expect(asked).toEqual([TEXT_MODEL])
  })

  it('answers with the fallback, and reports it, when the main model is out of quota', async () => {
    exhausted = [TEXT_MODEL]
    const { text, response } = await generateText({ model: await realTextModel(), prompt: 'hi' })
    expect(text).toBe('ciao')
    expect(response.modelId).toBe(FALLBACK_TEXT_MODEL)
    expect(asked).toEqual([TEXT_MODEL, FALLBACK_TEXT_MODEL])
  })

  it('streams from the fallback too', async () => {
    exhausted = [TEXT_MODEL]
    const result = streamText({ model: await realTextModel(), prompt: 'hi' })
    expect(await result.text).toBe('ciao')
    expect(asked).toEqual([TEXT_MODEL, FALLBACK_TEXT_MODEL])
  })

  it('covers the translator, which uses the OpenAI client', async () => {
    exhausted = [TEXT_MODEL]
    const client = new OpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: 'test-key',
      fetch: groqFetch,
    })
    const answer = await client.chat.completions.create({
      model: TEXT_MODEL,
      messages: [{ role: 'user', content: 'hi' }],
    })
    expect(answer.model).toBe(FALLBACK_TEXT_MODEL)
  })

  it('returns the 429 when both are out of quota', async () => {
    exhausted = [TEXT_MODEL, FALLBACK_TEXT_MODEL]
    await expect(
      generateText({ model: await realTextModel(), prompt: 'hi', maxRetries: 0 }),
    ).rejects.toThrow('Rate limit reached')
    expect(asked).toEqual([TEXT_MODEL, FALLBACK_TEXT_MODEL])
  })
})
