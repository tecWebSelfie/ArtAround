'use client'

import { Text } from '@mantine/core'
import { useEffect, useRef } from 'react'
import { useAsk } from '../lib/ask-context'
import { ExpansionText } from './ExpansionText'

/** Earlier questions and answers sent with a follow-up, as context. */
const CONTEXT_TURNS = 3

/**
 * The answers to the visitor's written questions, after the text they are
 * about: the question as a small line, the answer streamed under it by
 * `/api/expand` from the museum's own texts only (`kind: 'ask'`), in the
 * museum's own voice (no chat bubbles: The Same-Voice Rule). The last answers
 * go back with a follow-up, so "and who paid for it?" reads in context.
 */
export function AskAnswers({
  target,
  id,
  age,
}: {
  target: 'contents' | 'objects'
  id: string
  /** The child reader's age, when the visit adapts texts to one. */
  age?: number
}) {
  const asking = useAsk()
  const list = useRef<HTMLDivElement>(null)
  const count = asking?.turns.length ?? 0
  // The question is written at the modal's foot: bring its answer into view.
  useEffect(() => {
    if (count)
      list.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [count])
  if (!asking || !count) return null
  return (
    <div ref={list} className="flex flex-col gap-(--mantine-spacing-sm)">
      {asking.turns.map((turn, index) => (
        // The scroll margin keeps the answer clear of the voice bar stuck over the foot.
        <section key={turn.id} aria-label={turn.question} className="scroll-mb-40">
          <Text size="sm" fw={700} c="dimmed">
            {turn.question}
          </Text>
          <ExpansionText
            target={target}
            id={id}
            request={{
              kind: 'ask',
              question: turn.question,
              earlier: asking.turns
                .slice(Math.max(0, index - CONTEXT_TURNS), index)
                .flatMap((earlier) =>
                  !earlier.answer ? [] : [{ question: earlier.question, answer: earlier.answer }],
                ),
              ...(age === undefined ? {} : { age }),
            }}
            onDone={(text) => asking.answered(turn.id, text)}
          />
        </section>
      ))}
    </div>
  )
}
