'use client'

/**
 * Search: the "Near you · 1.2 km" mark of a result close to the visitor, and the
 * rule for when it shows. Shared by the navigator's search dropdown and the
 * "Change museum" list. The distance is computed in the browser, from a
 * position the visitor already shares (`useDevicePosition`).
 */

import { distanceKm, type MuseumPoint } from '@/features/museums/lib/museum-location'
import { formatUnit } from '@/lib/duration'
import { Badge } from '@mantine/core'
import { Navigation } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Within this many kilometres of the visitor, a result is marked as near them. */
const NEAR_KM = 5

/** The distance to a point when it is within `NEAR_KM`, else null. */
export function nearKm(origin: { latitude: number; longitude: number }, point: MuseumPoint) {
  const km = distanceKm(origin, point)
  return km <= NEAR_KM ? km : null
}

/**
 * Icon + words + distance, never color alone; the navigation icon and rounding
 * of the museums rail's distance (`MuseumRailCard`), in the primary color of a
 * way to go.
 */
export function NearBadge({
  km,
  variant = 'light',
}: {
  km: number
  /** `default` (page surface, hairline) on a light-primary row, where `light` would vanish. */
  variant?: 'light' | 'default'
}) {
  const { t, i18n } = useTranslation('search')
  return (
    <Badge size="xs" variant={variant} leftSection={<Navigation size={10} aria-hidden />}>
      {t('Near you · {{distance}}', {
        // One decimal: within NEAR_KM, whole kilometres say too little.
        distance: formatUnit(Math.round(km * 10) / 10, 'kilometer', i18n.language),
      })}
    </Badge>
  )
}
