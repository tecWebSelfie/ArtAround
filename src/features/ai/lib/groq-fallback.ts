/**
 * Keeps the text AI features working when Groq's free quota for the main model
 * runs out: quotas count per model, so the smaller one still answers.
 *
 * It sits at the `fetch` level because the app has two Groq clients (the AI
 * SDK in `ai-models.ts`, the translator's OpenAI client in
 * `src/plugins/autoTranslate.ts`) and both accept a `fetch`: one rule covers
 * routes, streams (a 429 arrives before the first byte) and translations.
 */

/** The language model behind expansions, tour planning, the assistant and translations. */
export const TEXT_MODEL = 'openai/gpt-oss-120b'
/** Same family and features (JSON schema, JSON mode), its own quota. */
export const FALLBACK_TEXT_MODEL = 'openai/gpt-oss-20b'

/**
 * `fetch` for a Groq client: a request for TEXT_MODEL refused with 429 is sent
 * once more for FALLBACK_TEXT_MODEL. Anything else passes through (speech to
 * text sends a form, not a JSON string). If the fallback is refused too, its
 * 429 goes back to the client, which retries as usual.
 */
export async function groqFetch(url: string | URL | Request, init?: RequestInit) {
  const response = await fetch(url, init)
  if (response.status !== 429 || typeof init?.body !== 'string') return response
  const body = JSON.parse(init.body) as { model?: string }
  if (body.model !== TEXT_MODEL) return response
  // Free the refused response's connection. Never awaited: on a cloned response
  // (Next's patched fetch, MSW) cancel() settles only once every copy is cancelled.
  response.body?.cancel().catch(() => {})
  console.warn(`[groq] ${TEXT_MODEL} is over its quota: using ${FALLBACK_TEXT_MODEL}.`)
  // A client may have measured the original body: let fetch measure the new one.
  const headers = new Headers(init.headers)
  headers.delete('content-length')
  return fetch(url, {
    ...init,
    headers,
    body: JSON.stringify({ ...body, model: FALLBACK_TEXT_MODEL }),
  })
}
