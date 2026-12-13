import { errorMessage } from '@/features/editing/lib/saving'
import { MINT_OUT_OF_CREDITS } from '@/features/object-models/lib/model-generation'
import type { TFunction } from 'i18next'

/**
 * A model job's or command's error for the curator: Mint running out of
 * credits (`MINT_OUT_OF_CREDITS`, the one error the server stores for it)
 * is said in their language with what to do; anything else as it came.
 */
export function modelErrorMessage(t: TFunction<'map-editor'>, error: unknown) {
  const message = errorMessage(error)
  if (message === MINT_OUT_OF_CREDITS) {
    return t(
      'Mint has run out of credits for 3D models. Ask an administrator to add some, then try again.',
    )
  }
  return message
}
