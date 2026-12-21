'use client'

import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * How a floor is named to the visitor, in directions, the landing's other-floor
 * entrances and wherever a floor is shown: the map's own name for it, else
 * "Ground floor" / "Floor N" by its Pascal ordinal (0 the ground floor).
 * The plan-tour route (src/app/api/plan-tour/route.ts) repeats this rule on
 * the server, kept apart on purpose: change both together.
 */
export function useFloorLabel() {
  const { t } = useTranslation('tour-navigation')
  return useCallback(
    ({ name, ordinal }: { name?: string | null; ordinal: number }) =>
      name ?? (ordinal === 0 ? t('Ground floor') : t('Floor {{number}}', { number: ordinal })),
    [t],
  )
}
