'use client'

import { speakableText } from '@/features/content-expansion/lib/expansion'

/**
 * The generated texts on screen that "Listen" reads after the content's own
 * audio. `useContentAudio` plays the stored MP3 of the base text (or the
 * chosen version), then goes on with every "Tell me more" step the visitor
 * has opened so far, as `/api/speech` requests: they are generated on demand
 * and never stored as audio.
 *
 *   ExpansionText (kind 'more') ── register(element, paragraphs, done) ──▶ store
 *   useContentAudio ── MP3 ends ──▶ nextChunk() in page order ──▶ speak
 *
 * With the voice assistant on, a step is read as soon as it opens. Where the
 * modal has a voice bar that reading goes through its player too, so it can be
 * paused and rewound: the bar registers itself as the reader.
 *
 *   ExpansionText opens ── readInBar(id) ──▶ the bar plays from that step on
 *   ExpansionText closes ── stopInBar() ──▶ the bar rests
 *
 * A module store, not a context: the button and the expansions are siblings
 * in server-rendered modals, and only one content modal is open at a time.
 * Page order comes from the registered elements, so the steps are read the
 * way they are stacked whatever order they mounted in.
 */

type Entry = { element: HTMLElement; paragraphs: string[]; done: boolean }

const entries = new Map<symbol, Entry>()

/** Adds or updates a mounted expansion; returns its removal. */
export function registerExpansion(id: symbol, entry: Entry) {
  entries.set(id, entry)
  return () => void entries.delete(id)
}

/** The registered expansions in page order (top to bottom). */
function ordered() {
  return [...entries.values()].sort((a, b) =>
    a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  )
}

const chunksOf = (list: Entry[]) =>
  list.flatMap((entry) => entry.paragraphs.flatMap((p) => speechChunks(p)))

/**
 * Every speakable chunk of the expansions on screen, in order, plus whether
 * one is still streaming (more chunks may follow). It ends at the first step
 * still streaming: a later one that arrives sooner would shift the order.
 */
export function expansionChunks() {
  const list = ordered()
  const streaming = list.findIndex((entry) => !entry.done)
  return {
    chunks: chunksOf(streaming < 0 ? list : list.slice(0, streaming + 1)),
    pending: streaming >= 0,
  }
}

/** How many chunks come before an expansion's own: where to start to read from it. */
export function chunksBefore(id: symbol) {
  const list = ordered()
  const at = list.findIndex((entry) => entry === entries.get(id))
  return chunksOf(list.slice(0, Math.max(at, 0))).length
}

/** The player of the voice bar on screen (`useContentAudio`), if the modal has one. */
type Reader = { read: (id: symbol) => void; stop: () => void }

let reader: Reader | null = null

/** Offers a player for the texts read on their own; returns its removal. */
export function registerReader(next: Reader) {
  reader = next
  return () => {
    if (reader === next) reader = null
  }
}

/** Hands a registered expansion to the voice bar; false when there is none. */
export function readInBar(id: symbol) {
  reader?.read(id)
  return reader !== null
}

/** An expansion left the screen: the bar must not go on reading it. */
export function stopInBar() {
  reader?.stop()
}

/** Speech requests are capped at 600 characters; long paragraphs go by sentences. */
export function speechChunks(paragraph: string, max = 550) {
  const chunks: string[] = []
  let current = ''
  for (const sentence of speakableText(paragraph).match(/[^.!?]+[.!?]*\s*/g) ?? []) {
    if (current && (current + sentence).length > max) {
      chunks.push(current.trim())
      current = ''
    }
    current += sentence
  }
  if (current.trim()) chunks.push(current.trim())
  // A sentence longer than a whole chunk goes on in the next one, cut between words.
  return chunks.flatMap(
    (chunk) =>
      chunk.match(new RegExp(`\\S(?:.{0,${max - 2}}\\S)?(?=\\s|$)|\\S{1,${max}}`, 'gs')) ?? [],
  )
}
