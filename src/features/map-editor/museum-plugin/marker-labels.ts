'use client'

import { useTranslation } from 'react-i18next'
import type { ExitEntranceDirection } from './exit-entrance-node'
import type { ServiceType } from './service-node'

/**
 * The map markers' names in the page's language. `SERVICE_META` and
 * `EXIT_ENTRANCE_META` keep only an English fallback `label`, and the 3D
 * marker badges used it as their name and tooltip, so the Italian museum map
 * said "Toilets" and "Exit". Literal `t()` calls, so the keys stay
 * extractable; the names are the navigation's (`tour-navigation`), which the
 * map editor's own namespace repeats.
 */
export function useMarkerLabels() {
  const { t } = useTranslation('tour-navigation')
  const service: Record<ServiceType, string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  const direction: Record<ExitEntranceDirection, string> = {
    entrance: t('Entrance'),
    exit: t('Exit'),
  }
  return { service, direction }
}
