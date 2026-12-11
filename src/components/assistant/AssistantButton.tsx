'use client'

import { ActionIcon, Tooltip, VisuallyHidden } from '@mantine/core'
import { Mic, MicOff, Square, type LucideIcon } from 'lucide-react'

/**
 * The voice assistant's control: a round microphone button that opens the
 * navigation dock, beside the directions (the voice and the step are what
 * the visitor follows while walking). Its look says, at a glance,
 * whether the microphone is open; what it hears and answers shows in the
 * voice strip above the controls (`VoiceStrip`), with a live waveform,
 * instead of rings leaving the button (which spilled over the bar around
 * it; reports/Navigazione museale e assistente vocale.md).
 *
 * - `off`: a white button with a struck-through mic. A tap opts in.
 * - `loading`: the button's own loader while the voice model starts.
 * - `ready`: a light primary-color circle with a mic and a thin outline; the
 *   mic is closed (light, not filled: the dock's filled control is the way
 *   forward).
 * - `listening`: the only state with the mic open: the button fills and
 *   turns to a stop square (a tap stops listening), the strip shows the
 *   waveform.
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
  size = 56,
}: {
  state: AssistantState
  /** Accessible name and tooltip: what pressing the button does now. */
  label: string
  /** Announced to screen readers when the state changes. */
  status: string
  onPress: () => void
  /**
   * The circle's diameter: in the navigation dock exactly as tall as the
   * groups beside it, so it continues their rounded ends (DESIGN.md → Dock).
   */
  size?: number | string
}) {
  // A mic in every other state (the loader covers it while loading or thinking).
  const Icon = STATE_ICON[state] ?? Mic
  const off = state === 'off'
  // Only an open microphone (or the assistant talking) is filled: at rest
  // the voice is a light circle, so the dock's one filled control stays the
  // way forward ("Open stop N", The One-Filled Rule).
  const busy = state === 'listening' || state === 'speaking' || state === 'thinking'
  return (
    <>
      <Tooltip label={label} position="top" events={{ hover: true, focus: true, touch: false }}>
        <ActionIcon
          onClick={onPress}
          aria-label={label}
          aria-pressed={state === 'listening'}
          data-state={state}
          variant={off ? 'white' : busy ? 'filled' : 'light'}
          color={off ? 'dark' : 'museum'}
          loading={state === 'loading' || state === 'thinking'}
          size={size}
          radius="xl"
          className={`shadow-(--mantine-shadow-md) ${
            off || busy ? '' : 'ring-[1.5px] ring-(--mantine-color-museum-outline) ring-inset'
          }`}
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
