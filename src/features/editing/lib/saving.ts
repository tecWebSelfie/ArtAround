'use client'

import { fetchCurrentUser } from '@/lib/auth-client'
import { notifications } from '@mantine/notifications'
import { PayloadSDKError } from '@payloadcms/sdk'
import { useMutation } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Client-side write helpers shared by every editing form.
 *
 * Forms write through `payloadSdk` (REST with the visitor's cookie), so the
 * collection access rules in `src/access/` decide every save; the UI only
 * hides what the server would refuse anyway. After a save, the current route
 * is refreshed so server components re-read the document as the visitor.
 */

/**
 * Editorial fields are AI-translated from the source locale, so frontend
 * edits always read and write `en` (the original text), never a translation.
 * See docs/permissions-and-editing.md → "Editing localized fields".
 */
export const SOURCE_LOCALE = 'en' as const

/** Best human-readable message from a Payload SDK / fetch failure or a job error. */
export function errorMessage(error: unknown): string {
  if (error instanceof PayloadSDKError) {
    const first = error.errors?.[0]
    // Validation errors carry per-field messages one level deeper.
    const field = (first?.data as { errors?: { message?: string }[] } | undefined)?.errors?.[0]
    return field?.message ?? first?.message ?? error.message
  }
  if (typeof error === 'string') return error
  // An Error, or a plain `{ message }` (a Payload job's stored error).
  if (error && typeof error === 'object' && 'message' in error) {
    return typeof error.message === 'string' ? error.message : ''
  }
  return ''
}

/**
 * The server's refusals are English and their keys are that text: the ones a
 * form can't foresee are translated here, the others are shown as they are.
 */
export function translateRefusal(t: TFunction<'editing'>, message: string): string {
  // Refusals of `guardTourContents` (`src/collections/Tours.ts`), which quote titles.
  const nonCommercial =
    /^A tour with paid contents can't include .+ of other authors: (.+)\.$/.exec(message)
  if (nonCommercial) {
    return t(
      "A tour with paid contents can't include non-commercial (NC) contents of other authors: {{list}}.",
      { list: nonCommercial[1] },
    )
  }
  const privateStops =
    /^A public tour can't include private contents: (.+)\. Make the tour private/.exec(message)
  if (privateStops) {
    return t(
      "A public tour can't include private contents: {{list}}. Make the tour private or the contents public.",
      { list: privateStops[1] },
    )
  }
  // t('You already have a content with this title.')
  // t('A private content cannot be sold.')
  // t('The text is too long.')
  // t('Only verified creators, curators and directors of the museum can sell contents.')
  // t('This content was bought or is used in public tours or other authors’ tours: it cannot become private.')
  // t('This content was bought: it cannot be deleted.')
  return t(message, { defaultValue: message })
}

/**
 * Whether a save was refused because the visitor is no longer signed in (the
 * session ends on its own while a long text is being written). Payload answers
 * that with the same 403 as a missing right, "You are not allowed to perform
 * this action", so the session is asked for.
 */
async function sessionExpired(error: unknown): Promise<boolean> {
  if (!(error instanceof PayloadSDKError) || ![401, 403].includes(error.status)) return false
  return !(await fetchCurrentUser())
}

/**
 * Mutation that shows a notification on failure, refreshes server data on
 * success and then runs `onSaved` (e.g. leave edit mode or navigate).
 */
export function useSave<TInput, TResult>(
  save: (input: TInput) => Promise<TResult>,
  onSaved?: (result: TResult) => void,
) {
  const router = useRouter()
  const { t } = useTranslation('editing')
  return useMutation({
    mutationFn: save,
    onSuccess: (result) => {
      notifications.show({ color: 'green', message: t('Saved') })
      router.refresh()
      onSaved?.(result)
    },
    onError: async (error) => {
      const message = (await sessionExpired(error))
        ? t(
            'Your session has expired. Sign in again in another tab, then save: what you wrote is still here.',
          )
        : errorMessage(error)
      notifications.show({
        color: 'red',
        title: t('Could not save'),
        message: message && translateRefusal(t, message),
      })
    },
  })
}

/**
 * While a long form holds unsaved text, reloading or closing the tab asks
 * first (the browser's own question, in its language): a content being written
 * was lost to one stray reload. Moving inside the app doesn't ask.
 */
export function useUnsavedWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unsaved])
}
