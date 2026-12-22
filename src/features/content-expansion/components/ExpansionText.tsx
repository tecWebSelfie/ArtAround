'use client'

import { useSharedSpeech } from '@/features/assistant/lib/speech-context'
import {
  finishedParagraphs,
  inlineParts,
  type InlinePart,
  linkedIds,
  splitExpansionBody,
  type ExpansionLink,
  type AskRequest,
  type ExpansionRequest,
} from '@/features/content-expansion/lib/expansion'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import {
  museumNavigationPath,
  parseNavigationPathname,
  tourNavigationPath,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { Anchor, Group, Image, Skeleton, Stack, Text, UnstyledButton } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import type { Route } from 'next'
import Link from 'next/link'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import classes from './ContentExpansion.module.css'
import { readInBar, registerExpansion, speechChunks, stopInBar } from '../lib/read-aloud'

/**
 * Shows a text from `/api/expand` the way the museum's own text looks.
 * Used by "Tell me more" (`ContentExpansion`, after the body), by the
 * other versions of a content (`ContentVersion`, in place of the body) and
 * by the answers to the visitor's questions (`AskAnswers`).
 *
 *   request → stream from /api/expand → finished paragraphs fade in
 *   → (voice assistant on) each paragraph is read aloud, in order: in the
 *     modal's voice bar for "Tell me more", else by the shared speech player
 *   → when done, linked museum entities appear as small thumbnails
 */

type Expansion = { text: string; done: boolean; failed: boolean; links: ExpansionLink[] }

const EMPTY: Expansion = { text: '', done: false, failed: false, links: [] }

/** Streams one request's text; a new request (or closing the modal) cancels the old one. */
function useExpansion(
  target: 'contents' | 'objects',
  id: string,
  request: ExpansionRequest | AskRequest,
) {
  const { lng } = useParams<{ lng: string }>()
  const key = JSON.stringify(request)
  // Remembers which request the text belongs to: a new request shows the
  // empty state at once, without resetting state inside the effect.
  const [state, setState] = useState<Expansion & { key: string }>({ ...EMPTY, key: '' })

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const response = await fetch('/api/expand', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target, id, lng, request: JSON.parse(key) }),
          signal: controller.signal,
        })
        if (!response.ok || !response.body) throw new Error(String(response.status))
        // The body opens with the links line, then the text (`splitExpansionBody`).
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let body = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          body += value
          const { ready, links, text } = splitExpansionBody(body)
          if (ready) setState({ text, done: false, failed: false, links, key })
        }
        const { links, text } = splitExpansionBody(body)
        setState({ text, done: true, failed: !text.trim(), links, key })
      } catch {
        if (!controller.signal.aborted) setState({ ...EMPTY, done: true, failed: true, key })
      }
    })()
    return () => controller.abort()
  }, [target, id, lng, key])

  return state.key === key ? state : EMPTY
}

/**
 * Reads new paragraphs aloud, in order, while the visitor has the assistant
 * on. `entryId` (a "Tell me more" step) goes to the voice bar's player, where
 * it can be paused and rewound; without a bar (an object, a locked content)
 * or an entry (a version, an answer) the shared speech player reads it.
 */
function useReadAloud(paragraphs: string[], key: string, entryId: symbol | null) {
  const speech = useSharedSpeech()
  const [assistantOn] = useLocalStorage({ key: 'aa-assistant', defaultValue: false })
  const spoken = useRef(0)
  const queue = useRef(Promise.resolve())
  // Each request gets a new run number; chunks queued for an older run are skipped.
  const run = useRef(0)
  const inBar = useRef(false)
  // Declared before the paragraphs' effect, which it turns off.
  useEffect(() => {
    if (!entryId || !assistantOn) return
    inBar.current = readInBar(entryId)
    return () => {
      inBar.current = false
    }
  }, [key, entryId, assistantOn])
  // Closed or replaced: also for a step that "Listen" had reached on its own.
  useEffect(() => (entryId ? stopInBar : undefined), [key, entryId])
  useEffect(() => {
    run.current += 1
    spoken.current = 0
    queue.current = Promise.resolve()
  }, [key])
  useEffect(() => {
    if (!speech || !assistantOn || inBar.current) return
    const current = run.current
    for (const paragraph of paragraphs.slice(spoken.current)) {
      for (const chunk of speechChunks(paragraph)) {
        queue.current = queue.current
          .then(() => (run.current === current ? speech.speak(chunk) : undefined))
          .catch(() => {})
      }
    }
    spoken.current = paragraphs.length
  }, [paragraphs, speech, assistantOn])
  // Closing the modal or asking for another text silences the old one.
  const stop = speech?.stop
  useEffect(
    () => () => {
      run.current += 1
      stop?.()
    },
    [key, stop],
  )
}

export function ExpansionText({
  target,
  id,
  request,
  onDone,
}: {
  target: 'contents' | 'objects'
  id: string
  /** A saved kind of text, or a visitor's question (the "Ask" composer's answers). */
  request: ExpansionRequest | AskRequest
  /** The finished text once streamed, '' when it failed (the composer keeps answers as context). */
  onDone?: (text: string) => void
}) {
  const { t } = useTranslation('tour-navigation')
  const search = useSearchParams()
  const { lng } = useParams<{ lng: string }>()
  // The museum navigation the text is read in, if any: free map or a tour step.
  const here = parseNavigationPathname(usePathname())
  const expansion = useExpansion(target, id, request)
  const paragraphs = finishedParagraphs(expansion.text, expansion.done)
  // A failed text reports '' (done, nothing to keep).
  const doneText = expansion.done ? (expansion.failed ? '' : expansion.text) : null
  // Once per finished text: a new `onDone` identity doesn't report it again.
  const reportDone = useEffectEvent((text: string) => onDone?.(text))
  useEffect(() => {
    if (doneText !== null) reportDone(doneText)
  }, [doneText])
  // "Tell me more" steps join what "Listen" reads after the content's audio
  // (`read-aloud.ts`); a version already is that audio, so it stays out.
  const box = useRef<HTMLDivElement>(null)
  const [entryId] = useState(() => Symbol('expansion'))
  useEffect(() => {
    if (request.kind !== 'more' || !box.current) return
    return registerExpansion(entryId, {
      element: box.current,
      paragraphs,
      done: expansion.done,
    })
  }, [entryId, request.kind, paragraphs, expansion.done])
  // After the registration: the voice bar looks the entry up at once.
  useReadAloud(paragraphs, JSON.stringify(request), request.kind === 'more' ? entryId : null)

  // Links open the linked entity's modal over the current map (tour step or
  // free navigation), keeping the position; elsewhere its canonical page.
  // Contextual URLs, not canonical ones: from below `/museum/[id]` the museum
  // details page's `@object` interceptor could catch a canonical object link.
  // Inside the map's contextual modals a link only swaps the modal (the map
  // stays), so it must not light the page bar; elsewhere it opens a page.
  const LinkKind = here ? Link : ProgressLink
  const hrefFor = (kind: 'object' | 'content', linkId: string) => {
    if (!here) return `/${lng}/${kind}/${linkId}` as Route
    const base =
      here.tourId && here.step !== null
        ? tourNavigationPath(here.lng, here.museumId, here.tourId, Number(here.step))
        : museumNavigationPath(here.lng, here.museumId)
    return withNavigationPosition(`${base}/${kind}/${linkId}`, search.toString()) as Route
  }
  const known = new Set(expansion.links.map((link) => link.id))
  // A link to a known entity, bold text, or plain text (an unknown link
  // reads as text: the model may name an id it wasn't given).
  const renderPart = (part: InlinePart, key: number) => {
    if (part.type === 'link' && known.has(part.id)) {
      // Real links (not buttons + router.push), so Cmd/Ctrl+click and
      // middle-click open the entity in a new tab.
      return (
        <Anchor key={key} component={LinkKind} href={hrefFor(part.kind, part.id)} inherit>
          {part.text}
        </Anchor>
      )
    }
    if (part.type === 'text' && part.bold) return <strong key={key}>{part.text}</strong>
    if (part.type === 'text' && part.italic) return <em key={key}>{part.text}</em>
    return <span key={key}>{part.text}</span>
  }
  const linked = expansion.done
    ? linkedIds(expansion.text).flatMap((linkId) => {
        const link = expansion.links.find((candidate) => candidate.id === linkId)
        return link ? [link] : []
      })
    : []

  return (
    <div ref={box} aria-live="polite" aria-busy={!expansion.done}>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={classes.paragraph}>
          {inlineParts(paragraph).map(renderPart)}
        </p>
      ))}
      {/* Until the first paragraph is finished, the page shows it is loading. */}
      {!expansion.done && paragraphs.length === 0 && (
        <Stack gap={8} my="sm" role="status" aria-label={t('Loading')}>
          <Skeleton height={10} radius="sm" />
          <Skeleton height={10} radius="sm" />
          <Skeleton height={10} width="70%" radius="sm" />
        </Stack>
      )}
      {expansion.failed && (
        <Text size="sm" c="dimmed" my="sm">
          {t('This is not available right now. Try again in a minute.')}
        </Text>
      )}
      {linked.length > 0 && (
        <Group gap="sm" mt="xs" className={classes.paragraph}>
          {linked.map((link) => (
            <UnstyledButton
              key={link.id}
              component={LinkKind}
              href={hrefFor(link.kind, link.id)}
              className={classes.linked}
            >
              <Image
                src={link.thumbnail}
                fallbackSrc={PLACEHOLDER_IMAGE}
                alt=""
                w={48}
                h={48}
                radius="md"
                fit="cover"
              />
              <Text size="xs" fw={600} lineClamp={2}>
                {link.title}
              </Text>
            </UnstyledButton>
          ))}
        </Group>
      )}
    </div>
  )
}
