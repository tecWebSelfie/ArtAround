/**
 * "One voice at a time" for the content modals (docs/tour-navigation.md →
 * Audio guide): the Listen recording (`ContentAudioButton`) and the
 * conversational guide (`useAudioGuide`) each claim the slot before they
 * start, and claiming stops whoever held it. So unmuting the guide pauses
 * the recording, and pressing Listen mutes the guide and cuts its reply.
 *
 * A module-level slot rather than a context: the two live in different
 * islands of the same modal and only ever need "stop the other one".
 */

import { useEffect, useMemo, useRef, useState } from 'react'

type VoiceHolder = { stop: () => void }

let current: VoiceHolder | null = null

/** Takes the slot for `holder`, stopping the previous holder first. */
function claimVoice(holder: VoiceHolder) {
  if (current && current !== holder) current.stop()
  current = holder
}

/** Gives the slot back, if `holder` still has it. */
function releaseVoice(holder: VoiceHolder) {
  if (current === holder) current = null
}

/**
 * A component's place in the slot: `claim` before it starts speaking,
 * `release` when it stops; `onStop` (always the latest one) runs when another
 * voice claims the slot. Released on unmount.
 */
export function useVoiceSlot(onStop: () => void) {
  const latest = useRef(onStop)
  // Set after render, where refs may be written.
  useEffect(() => {
    latest.current = onStop
  })
  const [holder] = useState<VoiceHolder>(() => ({ stop: () => latest.current() }))
  useEffect(() => () => releaseVoice(holder), [holder])
  return useMemo(
    () => ({ claim: () => claimVoice(holder), release: () => releaseVoice(holder) }),
    [holder],
  )
}
