'use client'

import { useDictation } from '@/hooks/use-dictation'
import { MAX_QUESTION_LENGTH } from '@/features/content-expansion/lib/expansion-request'
import { ActionIcon, Button, Group, Loader, Stack, Text, TextInput } from '@mantine/core'
import { ArrowUp, Mic, MessageCircleQuestion, Square } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ExpansionText } from './ExpansionText'

/**
 * "Ask about this work": the visitor's own question at the foot of a content,
 * step or object modal, typed or dictated, answered under the text by
 * `/api/expand` from the museum's own texts only (`kind: 'ask'`).
 *
 *   field (+ mic: `useDictation`) or a suggested question
 *   → the question as a small line, the answer streamed under it in the
 *     museum's own voice (no chat bubbles: The Same-Voice Rule)
 *   → the last answers go back with a follow-up, so "and who paid for it?"
 *     reads in context
 *
 * Questions are personal: they stay in this modal's state, never in the URL
 * and never saved. `chips` puts the reading angles ("Tell me more"…) in the
 * same row as the suggested questions: one row of ways to go further.
 */

/** Earlier questions and answers sent with a follow-up, as context. */
const CONTEXT_TURNS = 3

type Turn = { id: number; question: string; answer: string | null }

export function AskComposer({
  target,
  id,
  age,
  chips,
  children,
}: {
  target: 'contents' | 'objects'
  id: string
  /** The child reader's age, when the visit adapts texts to one. */
  age?: number
  /** Controls shown first in the chips row (the reading angles). */
  chips?: ReactNode
  /** What sits between the chips and the answers (the angles' texts). */
  children?: ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  const { lng } = useParams<{ lng: string }>()
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const nextId = useRef(1)
  const answers = useRef<HTMLDivElement>(null)
  const dictation = useDictation(
    (text) => setQuestion((current) => `${current} ${text}`.trim().slice(0, MAX_QUESTION_LENGTH)),
    lng,
  )
  const busy = turns.some((turn) => turn.answer === null)

  const suggestions = [
    t('What should I look at?'),
    t('Who made it, and why?'),
    t('What does it mean?'),
  ].filter((suggestion) => !turns.some((turn) => turn.question === suggestion))

  const ask = (text: string) => {
    const asked = text.trim()
    if (asked.length < 2 || busy) return
    setTurns((current) => [...current, { id: nextId.current++, question: asked, answer: null }])
    setQuestion('')
    // Bring the new answer into view once it is laid out.
    requestAnimationFrame(() =>
      answers.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    )
  }
  const answered = (turnId: number, text: string) =>
    setTurns((current) =>
      current.map((turn) => (turn.id === turnId ? { ...turn, answer: text } : turn)),
    )

  const recording = dictation.state === 'recording'
  const transcribing = dictation.state === 'transcribing'
  const micLabel = recording ? t('Stop dictating') : t('Dictate your question')

  return (
    <Stack gap="sm" mt="md">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          ask(question)
        }}
      >
        <TextInput
          label={t('Ask about this work')}
          placeholder={recording ? t('Listening…') : t('Ask something about this work')}
          value={recording && dictation.interimText ? dictation.interimText : question}
          onChange={(event) => setQuestion(event.currentTarget.value)}
          maxLength={MAX_QUESTION_LENGTH}
          radius="xl"
          size="md"
          leftSection={<MessageCircleQuestion size={18} aria-hidden />}
          rightSectionWidth={88}
          rightSectionPointerEvents="all"
          rightSection={
            <Group gap={4} wrap="nowrap" pr={4}>
              <ActionIcon
                variant={recording ? 'filled' : 'subtle'}
                color={recording ? 'red' : 'gray'}
                radius="xl"
                size="lg"
                aria-label={micLabel}
                title={micLabel}
                aria-pressed={recording}
                disabled={transcribing}
                onClick={() => void dictation.toggle()}
              >
                {transcribing ? (
                  <Loader size={14} />
                ) : recording ? (
                  <Square size={14} fill="currentColor" aria-hidden />
                ) : (
                  <Mic size={18} aria-hidden />
                )}
              </ActionIcon>
              <ActionIcon
                type="submit"
                variant="filled"
                color="museum.8"
                autoContrast
                radius="xl"
                size="lg"
                aria-label={t('Ask')}
                title={t('Ask')}
                disabled={question.trim().length < 2 || busy}
              >
                <ArrowUp size={18} aria-hidden />
              </ActionIcon>
            </Group>
          }
          description={t("Answers come only from the museum's own texts.")}
          error={
            dictation.error === 'microphone'
              ? t('The microphone is not available: type your question instead.')
              : dictation.error === 'transcription'
                ? t('Your words did not come through. Try again or type them.')
                : undefined
          }
          inputWrapperOrder={['label', 'input', 'description', 'error']}
        />
      </form>
      <Group gap="xs" aria-label={t('Ways to go further')} role="group">
        {chips}
        {suggestions.map((suggestion) => (
          <Button
            key={suggestion}
            size="compact-sm"
            radius="xl"
            variant="light"
            color="museum"
            disabled={busy}
            onClick={() => ask(suggestion)}
          >
            {suggestion}
          </Button>
        ))}
      </Group>
      {children}
      <div ref={answers} className="flex flex-col gap-(--mantine-spacing-sm)">
        {turns.map((turn, index) => (
          <section key={turn.id} aria-label={turn.question}>
            <Text size="sm" fw={700} c="dimmed">
              {turn.question}
            </Text>
            <ExpansionText
              target={target}
              id={id}
              request={{
                kind: 'ask',
                question: turn.question,
                earlier: turns
                  .slice(Math.max(0, index - CONTEXT_TURNS), index)
                  .flatMap((earlier) =>
                    !earlier.answer ? [] : [{ question: earlier.question, answer: earlier.answer }],
                  ),
                ...(age === undefined ? {} : { age }),
              }}
              onDone={(text) => answered(turn.id, text)}
            />
          </section>
        ))}
      </div>
    </Stack>
  )
}
