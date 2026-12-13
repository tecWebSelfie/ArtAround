'use client'

import { ActionIcon, Tooltip, VisuallyHidden } from '@mantine/core'
import { Mic, MicOff, Square, type LucideIcon } from 'lucide-react'

/**
 * The voice assistant's control: a 56px round microphone button standing on
 * its own among the map's tools (bottom right, in the right thumb's reach),
 * no longer squeezed into the directions strip. Its look says, at a glance,
 * whether the microphone is open; what it hears and answers shows in the
 * voice strip above the controls (`VoiceStrip`), with a live waveform,
 * instead of rings leaving the button (which spilled over the bar around
 * it; reports/Navigazione museale e assistente vocale.md).
 *
 * - `off`: a white button with a struck-through mic. A tap opts in.
 * - `loading`: the button's own loader while the voice model starts.
 * - `ready`: a filled primary-color button with a mic; the mic is closed.
 * - `listening`: the only state with the mic open: the button turns to a
 *   stop square (a tap stops listening) and the strip shows the waveform.
 * - `thinking`: the loader on the filled button: it heard, it is answering.
 * - `speaking`: the stop square again (a tap silences it).
 */
export type AssistantState = 'off' | 'loading' | 'ready' | 'listening' | 'thinking' | 'speaking'

const STATE_ICON: Partial<Record<AssistantState, LucideIcon>> = {
  off: MicOff,
  listening: Square,
  speaking: Square,
}

export function AssistantButton({
  state,
  label,
  status,
  onPress,
}: {
  state: AssistantState
  /** Accessible name and tooltip: what pressing the button does now. */
  label: string
  /** Announced to screen readers when the state changes. */
  status: string
  onPress: () => void
}) {
  // A mic in every other state (the loader covers it while loading or thinking).
  const Icon = STATE_ICON[state] ?? Mic
  const off = state === 'off'
  return (
    <>
      <Tooltip label={label} position="left" events={{ hover: true, focus: true, touch: false }}>
        <ActionIcon
          onClick={onPress}
          aria-label={label}
          aria-pressed={state === 'listening'}
          data-state={state}
          variant={off ? 'white' : 'filled'}
          color={off ? 'dark' : undefined}
          loading={state === 'loading' || state === 'thinking'}
          size={56}
          radius="xl"
          className="shadow-(--mantine-shadow-md)"
        >
          <Icon
            size={state === 'listening' || state === 'speaking' ? 20 : 24}
            strokeWidth={2.25}
            fill={state === 'listening' || state === 'speaking' ? 'currentColor' : 'none'}
          />
        </ActionIcon>
      </Tooltip>
      <VisuallyHidden role="status" aria-live="polite">
        {status}
      </VisuallyHidden>
    </>
  )
}
