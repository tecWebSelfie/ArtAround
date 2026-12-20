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

export type VoiceHolder = { stop: () => void }

let current: VoiceHolder | null = null

/** Takes the slot for `holder`, stopping the previous holder first. */
export function claimVoice(holder: VoiceHolder) {
  if (current && current !== holder) current.stop()
  current = holder
}

/** Gives the slot back, if `holder` still has it. */
export function releaseVoice(holder: VoiceHolder) {
  if (current === holder) current = null
}
