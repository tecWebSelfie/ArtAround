/**
 * Forms: what every form does when its own validation refuses it, passed to
 * Mantine's `form.onSubmit(save, showFirstError)`. Client only.
 */

import type { SyntheticEvent } from 'react'

/** A field in error, or the message of one that has no input of its own. */
const IN_ERROR = '[aria-invalid="true"], .mantine-InputWrapper-error'

/**
 * Moves to the first field in error, as the browser does for an empty
 * required one. The save button is at the end of forms several screens long
 * (a content, a tour): a price too low or a missing stop was reported far
 * above it, so the button seemed to do nothing, on a phone above all.
 */
export function showFirstError(
  _errors: unknown,
  _values: unknown,
  event: SyntheticEvent<HTMLFormElement> | undefined,
) {
  // Read now: React clears `currentTarget` once the event is handled.
  const form = event?.currentTarget
  if (!form) return
  // The errors are drawn after this handler returns.
  setTimeout(() => {
    const field = form.querySelector<HTMLElement>(IN_ERROR)
    // `center`: clear of the sticky header and of the phone's bottom bar.
    field?.scrollIntoView({ block: 'center' })
    field?.focus({ preventScroll: true })
  })
}
