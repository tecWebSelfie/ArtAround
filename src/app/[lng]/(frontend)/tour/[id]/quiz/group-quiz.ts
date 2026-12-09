'use client'

import { useGroup, useGroupSettings } from '@/components/group/GroupProvider'
import { isQuizHandedIn } from '@/lib/group'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * The quiz in a group, guest side. The quiz itself is the normal one
 * (TourQuiz); this hook only tells the host how it is going, through this
 * guest's LiveKit attributes (see `src/lib/group.ts`):
 *
 *   answers → `quizAnswered` / `quizTotal` (the host's board shows "3 of 5")
 *   submit  → `quizToken` (the host's board reads the score with it), only when the
 *             host chose to see results; otherwise just `quizDone` ("Finished")
 *   host ends the quiz (`quiz: 'ended'`) → whatever is answered is submitted now
 *
 * Everything goes through `publish`, which also keeps the attributes on this
 * device: after a reload the host still sees this guest as finished.
 */
export function useGroupQuizGuest({
  tourId,
  answered,
  total,
  submit,
}: {
  tourId: string
  answered: number
  total: number
  submit: () => void
}) {
  const group = useGroup()
  const active = group?.membership.role === 'guest' && group.membership.tourId === tourId
  const ended = active && group.host.quiz === 'ended'
  const saved = group?.membership.attributes
  const handedIn = isQuizHandedIn(saved)
  const { showResults } = useGroupSettings()
  const submitted = useRef(false)
  // A failed automatic hand-in is retried with a growing delay: `retry` re-runs the
  // effect below, `failures` sizes the delay, `timer` is cleared on unmount.
  const [retry, setRetry] = useState(0)
  const failures = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const publish = group?.publish
  // The latest `ended`, for a hand-in that started before the host ended the quiz and
  // fails after it: the caller's closure still sees the old value.
  const endedRef = useRef(ended)
  useEffect(() => {
    endedRef.current = ended
  }, [ended])
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!active || handedIn) return
    if (saved?.quizAnswered === String(answered) && saved?.quizTotal === String(total)) return
    publish?.({ quizAnswered: String(answered), quizTotal: String(total) })
  }, [active, handedIn, answered, total, saved, publish])

  useEffect(() => {
    // Already handed in (this visit, or before a reload): nothing to submit.
    if (!ended || submitted.current || handedIn) return
    submitted.current = true
    submit()
  }, [ended, submit, handedIn, retry])

  /**
   * Called by the quiz when a hand-in threw. The host already ended the quiz, so
   * nothing else would resubmit: after a growing delay the guard is released and the
   * effect above runs again (until it succeeds). The guard stays set while waiting, so
   * re-renders cannot retry early. Returns true when a retry is scheduled, so the
   * caller can skip a repeated toast.
   */
  const handInFailed = useCallback(() => {
    if (!endedRef.current) {
      submitted.current = false
      return false
    }
    const delay = Math.min(1_000 * 2 ** failures.current, 15_000)
    failures.current += 1
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      submitted.current = false
      setRetry((n) => n + 1)
    }, delay)
    return true
  }, [])

  return {
    /** True for a group guest: the host leads, so there is no way back to the map. */
    active,
    handInFailed,
    /** Tells the host this guest is done, with the result only if the host may see it. */
    finished: (token: string) => {
      submitted.current = true
      if (active) publish?.(showResults ? { quizToken: token } : { quizDone: '1' })
    },
  }
}
