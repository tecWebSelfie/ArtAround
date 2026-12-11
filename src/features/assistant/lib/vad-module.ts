/**
 * The voice assistant's voice activity detection code (`@ricky0123/vad-web`
 * with the ONNX runtime, ~100 KB gzip of JS), loaded on demand instead of
 * with the tour page.
 *
 * Every tour visitor downloaded and parsed it with the navigation page,
 * though only those who switch the assistant on use it. To keep the first
 * tap as quick as before, `NavigationAssistant` warms it up in idle time
 * once the assistant is on: by the tap the module is usually loaded, and the
 * tap itself still downloads only the model and asks for the microphone
 * (`use-voice-assistant.ts`). Same pattern as `qr-scanner-module.ts`.
 */

let vadModule: Promise<typeof import('@ricky0123/vad-web')> | undefined

/** Loads the library once; a failed load is forgotten so the next tap retries. */
export function loadVadModule() {
  vadModule ??= import('@ricky0123/vad-web').catch((error: unknown) => {
    vadModule = undefined
    throw error
  })
  return vadModule
}

/** Loads the library when the browser is idle; a failure means it loads on tap. */
export function prewarmVad() {
  const run = () => void loadVadModule().catch(() => {})
  // Safari has no requestIdleCallback; a short timeout keeps it off the
  // page's first paint there too.
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5_000 })
  else setTimeout(run, 2_000)
}
