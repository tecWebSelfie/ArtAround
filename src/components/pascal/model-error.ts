import { errorMessage } from '@/components/editing/saving'
import { FLAT_WORK_WITHOUT_PICTURE, MINT_OUT_OF_CREDITS } from '@/lib/model-generation'
import type { TFunction } from 'i18next'

/**
 * A model job's or command's error for the curator: Mint running out of
 * credits (`MINT_OUT_OF_CREDITS`, the one error the server stores for it)
 * or a flat work without a picture (`FLAT_WORK_WITHOUT_PICTURE`) is said in
 * their language with what to do; anything else as it came.
 */
export function modelErrorMessage(t: TFunction<'map-editor'>, error: unknown) {
  const message = errorMessage(error)
  if (message === MINT_OUT_OF_CREDITS) {
    return t(
      'Mint has run out of credits for 3D models. Ask an administrator to add some, then try again.',
    )
  }
  if (message === FLAT_WORK_WITHOUT_PICTURE) {
    return t(
      'This work is marked as a painting, but it has no picture yet. Add a photo of it as its thumbnail, then try again.',
    )
  }
  return message
}
