'use client'

import { Button, CloseButton, Group, Stack, Text } from '@mantine/core'
import { Mic, MicOff } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { type AudioGuide as Guide, useAudioGuide } from '../hooks/use-audio-guide'
import { useSharedSpeech } from '../lib/speech-context'

/**
 * The conversational audio guide beside "Listen" in a content modal
 * (docs/tour-navigation.md → Audio guide; DESIGN.md → Audio guide). Only
 * inside tour navigation (the shared speech player exists there): on the
 * canonical content page the visitor isn't in front of the work.
 */
export function AudioGuide({ contentId }: { contentId: string }) {
  const speech = useSharedSpeech()
  return speech ? <LiveAudioGuide contentId={contentId} /> : null
}

function LiveAudioGuide({ contentId }: { contentId: string }) {
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  return <AudioGuideControls guide={useAudioGuide(contentId, lng)} />
}

/** Which headline the panel shows: what the guide is doing, or how to ask it something. */
function headlineKind(micOn: boolean, agentState: Guide['agentState']) {
  if (!micOn) return 'muted'
  if (agentState === 'thinking' || agentState === 'speaking') return agentState
  return 'listening'
}

/**
 * The mute toggle and what the guide heard and said, without LiveKit (stories
 * render it with a fixed `guide`).
 *
 * The toggle is the only control: off it is a calm `light` pill ("Talk to the
 * guide", the microphone closed: Mic-Closed-Looks-Calm Rule); on it is
 * `filled` and says what a tap does ("Mute"). The panel under the row is a
 * polite status: a short headline, the visitor's words as a dimmed bold line
 * and the guide's reply as a plain paragraph (Same-Voice Rule: no bubbles,
 * no "AI", whole replies only).
 */
export function AudioGuideControls({ guide }: { guide: Guide }) {
  const { t } = useTranslation('tour-navigation')
  const { phase, micOn, agentState, heard, reply } = guide
  const headline = {
    muted: t('Microphone off. Unmute to ask the guide something.'),
    thinking: t('One moment…'),
    speaking: t('The guide is answering. Speak to interrupt.'),
    listening: t('Listening…'),
  }[headlineKind(micOn, agentState)]

  return (
    <>
      <Button
        size="compact-sm"
        radius="xl"
        variant={micOn ? 'filled' : 'light'}
        leftSection={micOn ? <MicOff size={14} aria-hidden /> : <Mic size={14} aria-hidden />}
        loading={phase === 'connecting'}
        onClick={guide.toggleMic}
      >
        {micOn ? t('Mute') : t('Talk to the guide')}
      </Button>
      {phase === 'live' || phase === 'error' ? (
        <Stack gap={4} className="basis-full" role="status" aria-live="polite">
          {phase === 'error' ? (
            <Text size="sm" c="dimmed">
              {t("The guide isn't available right now. Try again in a minute.")}
            </Text>
          ) : (
            <>
              <Group gap="xs" justify="space-between" wrap="nowrap">
                <Text size="xs" c="dimmed" fw={600}>
                  {headline}
                </Text>
                <CloseButton
                  size="sm"
                  aria-label={t('End the conversation')}
                  title={t('End the conversation')}
                  onClick={guide.end}
                />
              </Group>
              {heard ? (
                <Text size="sm" c="dimmed" fw={700}>
                  “{heard}”
                </Text>
              ) : null}
              {reply ? <Text className="max-w-[68ch]">{reply}</Text> : null}
            </>
          )}
        </Stack>
      ) : null}
    </>
  )
}
