'use client'

import { ActionIcon, Button, Paper, Text } from '@mantine/core'
import { Square, X } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { AssistantState } from './AssistantButton'
import { VoiceWave } from './VoiceWave'

export type VoiceTurn = { transcript: string; reply: string }

/**
 * What the assistant hears and says, in one contained card above the map's
 * controls: the voice of navigation apps' assistants (Gemini Live's
 * waveform pill, Siri's edge glow) instead of rings leaving the button.
 *
 * - listening: the live waveform of the visitor's voice and "Listening…",
 *   with Stop;
 * - thinking: "One moment…";
 * - speaking, then at rest: the visitor's own words (so "it understood me"
 *   never exists only as audio, and a misheard question is seen at once),
 *   the reply as text (a caption for anyone who can't hear it), and while
 *   it speaks, the waveform of its voice and Stop.
 *
 * The reply stays until the visitor closes it or talks again. The card is a
 * polite live region; the waveform is decorative.
 */
export function VoiceStrip({
  state,
  level,
  turn,
  onStop,
  onClose,
}: {
  state: AssistantState
  level?: RefObject<number>
  /** The last exchange, shown once the assistant answered. */
  turn: VoiceTurn | null
  onStop: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const hearing = state === 'listening'
  const speaking = state === 'speaking'
  const waving = hearing || speaking
  let headline: string | null = null
  if (hearing) headline = t('Listening…')
  else if (state === 'thinking') headline = t('One moment…')
  return (
    <Paper
      radius="lg"
      shadow="md"
      withBorder
      role="status"
      aria-live="polite"
      className="pointer-events-auto w-full max-w-md px-(--mantine-spacing-sm) py-(--mantine-spacing-xs)"
    >
      <div className="flex items-start gap-(--mantine-spacing-xs)">
        <div className="min-w-0 flex-1">
          {headline && (
            <Text size="sm" fw={600}>
              {headline}
            </Text>
          )}
          {!hearing && turn?.transcript && (
            <Text size="xs" c="dimmed" lineClamp={2}>
              “{turn.transcript}”
            </Text>
          )}
          {!hearing && turn && (
            <Text size="sm" className="mt-0.5">
              {turn.reply || t('Sorry, I did not catch that.')}
            </Text>
          )}
          {waving && (
            <VoiceWave
              level={level}
              active={waving}
              className="mt-1 text-(--mantine-primary-color-filled)"
            />
          )}
        </div>
        {waving ? (
          <Button
            size="compact-sm"
            radius="xl"
            variant="light"
            leftSection={<Square size={12} fill="currentColor" aria-hidden />}
            onClick={onStop}
            className="mt-0.5 shrink-0"
          >
            {t('Stop')}
          </Button>
        ) : (
          state !== 'thinking' && (
            <ActionIcon
              variant="subtle"
              color="gray"
              size="lg"
              radius="xl"
              aria-label={t('Close')}
              onClick={onClose}
              className="-me-1 shrink-0"
            >
              <X size={16} aria-hidden />
            </ActionIcon>
          )
        )}
      </div>
    </Paper>
  )
}
