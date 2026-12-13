'use client'

/**
 * The visitor's guidance choices (assistant, voice, nearby hints, GPS, map view), stored per
 * device in localStorage and exposed through `useGuidanceSettings`. Used by
 * `NavigationControls` and `use-tour-navigation` (feature: Tour navigation).
 */

import { MapToolButton } from '@/features/tour-navigation/components/DockButton'
import { Button, Popover, SegmentedControl, Stack, Switch, Text } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import type { MapView } from '@/features/map-editor/components/MuseumFloorplan'
import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GPS_SIMULATOR_ENABLED, type GpsMode } from '../lib/gps-source'
import type { CompassStatus, useCompass } from '../lib/compass-source'

/**
 * The visitor's guidance choices. Assistance is opt-in (PRODUCT.md), so
 * everything starts off. They are per-device conveniences, kept in
 * localStorage, not in the shareable URL.
 */
export function useGuidanceSettings() {
  const [assistant, setAssistant] = useLocalStorage({ key: 'aa-assistant', defaultValue: false })
  const [voiceGuidance, setVoiceGuidance] = useLocalStorage({
    key: 'aa-voice-guidance',
    defaultValue: false,
  })
  const [suggestions, setSuggestions] = useLocalStorage({
    key: 'aa-nearby-suggestions',
    defaultValue: false,
  })
  const [storedGps, setGpsMode] = useLocalStorage<GpsMode>({ key: 'aa-gps', defaultValue: 'off' })
  // The map as the 3D model or as Pascal's 2D floor plan (MuseumFloorplan).
  const [mapView, setMapView] = useLocalStorage<MapView>({ key: 'aa-map-view', defaultValue: '3d' })
  // A build without the simulator never runs a stored "simulated" choice.
  const gpsMode = storedGps === 'simulated' && !GPS_SIMULATOR_ENABLED ? 'off' : storedGps
  return {
    assistant,
    setAssistant,
    voiceGuidance,
    setVoiceGuidance,
    suggestions,
    setSuggestions,
    gpsMode,
    setGpsMode,
    mapView,
    setMapView,
  }
}

export type GuidanceSettingsValue = ReturnType<typeof useGuidanceSettings>

export function GuidanceSettings({
  settings,
  gpsError,
  compass,
}: {
  settings: GuidanceSettingsValue
  gpsError: string | null
  compass?: ReturnType<typeof useCompass>
}) {
  const { t } = useTranslation('tour-navigation')
  // What the visitor can do about the compass, by its status.
  const pointHint = t('Point your phone towards a work to help identify it.')
  const compassHint: Record<CompassStatus, string> = {
    denied: t('Compass permission denied. Allow it in browser settings or choose a nearby work.'),
    unsupported: t('Compass unavailable. Choose a nearby work or scan its QR code.'),
    waiting: t('Waiting for orientation. Hold the phone upright and point towards a work.'),
    ready: pointHint,
    off: pointHint,
  }
  const gpsOptions = [
    { value: 'off', label: t('Off') },
    { value: 'device', label: t('GPS') },
    ...(GPS_SIMULATOR_ENABLED ? [{ value: 'simulated', label: t('Simulated') }] : []),
  ]
  return (
    <Popover position="left-end" withArrow shadow="md" width={260} trapFocus>
      <Popover.Target>
        <MapToolButton
          label={t('Guidance settings')}
          title={t('Guidance settings')}
          icon={<SlidersHorizontal size={20} aria-hidden />}
        />
      </Popover.Target>
      {/* svh, not dvh: the cap stays put if the browser collapses its URL
          bar mid-scroll (svh equals dvh at load). */}
      <Popover.Dropdown className="max-h-[60svh] max-w-[calc(100vw-2rem)] overflow-y-auto">
        <Stack gap="sm">
          <Switch
            label={t('Voice assistant')}
            description={t('Tap the microphone, speak, and it acts')}
            checked={settings.assistant}
            onChange={(event) => settings.setAssistant(event.currentTarget.checked)}
          />
          <Switch
            label={t('Speak directions')}
            description={t('Reads each new step aloud')}
            checked={settings.voiceGuidance}
            onChange={(event) => settings.setVoiceGuidance(event.currentTarget.checked)}
          />
          <Switch
            label={t('Nearby suggestions')}
            description={t('Contents in the room you enter')}
            checked={settings.suggestions}
            onChange={(event) => settings.setSuggestions(event.currentTarget.checked)}
          />
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              {t('Move me on the map')}
            </Text>
            {/* Says what the position source does in the visitor's terms:
                it walks the avatar on from the last confirmed work (the
                pin), it never replaces it. Styled like the switches'
                descriptions above. */}
            <Text size="xs" c="dimmed">
              {t('As you walk, from the last work you confirmed')}
            </Text>
            <SegmentedControl
              size="xs"
              fullWidth
              data={gpsOptions}
              value={settings.gpsMode}
              onChange={(value) => settings.setGpsMode(value as GpsMode)}
              aria-label={t('Move me on the map')}
            />
            {gpsError && (
              <Text size="xs" c="red">
                {gpsError === 'denied'
                  ? t('Location permission was denied.')
                  : t('Location is not available on this device.')}
              </Text>
            )}
            {/* iOS requires a direct visitor tap for orientation permission. */}
            {settings.gpsMode === 'device' && compass && (
              <>
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => void compass.enable()}
                  disabled={compass.status === 'ready' || compass.status === 'waiting'}
                >
                  {compass.status === 'ready' ? t('Compass active') : t('Enable compass')}
                </Button>
                <Text size="xs">{compassHint[compass.status]}</Text>
              </>
            )}
          </Stack>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}
