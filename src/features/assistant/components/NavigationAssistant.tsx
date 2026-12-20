'use client'

/**
 * Voice assistant: the navbar microphone, an opt-in that lazily loads the voice
 * model and shows each reply as a notification. Rendered by `TourNavigation`
 * (`features/tour-navigation`); wires `use-voice-assistant`, `use-speech` and `AssistantButton`.
 */

import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  AssistantButton,
  type AssistantState,
} from '@/features/assistant/components/AssistantButton'
import type { useSpeech } from '@/features/assistant/hooks/use-speech'
import {
  useVoiceAssistant,
  type AssistantCommand,
  type AssistantTurn,
} from '@/features/assistant/hooks/use-voice-assistant'
import { VoiceStrip, type VoiceTurn } from './VoiceStrip'

type Props = {
  enabled: boolean
  /** Opting in from the button itself (the settings switch does the same). */
  onEnable: () => void
  commands: AssistantCommand[]
  context: string
  language: string
  speech: ReturnType<typeof useSpeech>
  onCommand: (id: string) => void
  /** Where the voice strip (what it hears and answers) is portalled; none, no strip. */
  stripSlot?: HTMLElement | null
  /** The button's diameter (the dock's group height); 56px by default. */
  size?: number | string
}

/**
 * The navigation's voice assistant: the microphone button among the map's
 * tools and, portalled above the controls, the voice strip with what it
 * hears and answers (`VoiceStrip`). While the visitor has not opted in, a
 * tap turns the assistant on; the voice model only loads after that.
 */
export function NavigationAssistant({ enabled, onEnable, stripSlot, size, ...props }: Props) {
  const { t } = useTranslation('tour-navigation')
  if (!enabled) {
    return (
      <AssistantButton
        state="off"
        label={t('Turn on the voice assistant')}
        status={t('Voice assistant off')}
        onPress={onEnable}
        size={size}
      />
    )
  }
  return <ActiveAssistant {...props} stripSlot={stripSlot} size={size} />
}

function ActiveAssistant({
  commands,
  context,
  language,
  speech,
  onCommand,
  stripSlot,
  size,
}: Omit<Props, 'enabled' | 'onEnable'>) {
  const { t } = useTranslation('tour-navigation')
  // The last exchange, shown in the strip until closed or replaced.
  const [turn, setTurn] = useState<VoiceTurn | null>(null)
  const showTurn = (next: AssistantTurn) => {
    if (next.commandId && commands.some((command) => command.id === next.commandId)) {
      onCommand(next.commandId)
    }
    if (next.reply || next.transcript) setTurn({ transcript: next.transcript, reply: next.reply })
  }
  const assistant = useVoiceAssistant({
    commands,
    context,
    language,
    speech,
    onTurn: showTurn,
    onError: (reason) =>
      notifications.show({
        id: 'assistant-error',
        position: 'top-center',
        color: 'red',
        message: {
          mic: t('Allow the microphone to talk to the assistant.'),
          speech: t('The answer could not be spoken; it is shown here instead.'),
          request: t('The assistant is not available right now.'),
        }[reason],
      }),
  })
  const labels: Record<AssistantState, [label: string, status: string]> = {
    off: [t('Turn on the voice assistant'), t('Voice assistant off')],
    loading: [t('Voice assistant is starting'), t('Starting the voice assistant')],
    ready: [t('Talk to the assistant'), t('Voice assistant ready, microphone off')],
    listening: [t('Stop listening'), t('Listening')],
    thinking: [t('Assistant is thinking'), t('Thinking')],
    speaking: [t('Stop speaking'), t('Speaking')],
  }
  const [label, status] = labels[assistant.state]
  const press = () => {
    // A new question replaces the last answer.
    if (assistant.state === 'ready') setTurn(null)
    void assistant.press()
  }
  const busy = ['listening', 'thinking', 'speaking'].includes(assistant.state)
  return (
    <>
      <AssistantButton
        state={assistant.state}
        label={label}
        status={status}
        onPress={press}
        size={size}
      />
      {stripSlot &&
        (busy || turn) &&
        createPortal(
          <VoiceStrip
            state={assistant.state}
            level={assistant.level}
            turn={turn}
            onStop={press}
            onClose={() => setTurn(null)}
          />,
          stripSlot,
        )}
    </>
  )
}
