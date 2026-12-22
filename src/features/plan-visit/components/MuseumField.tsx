'use client'

/**
 * Plan visit: the form's museum field (global mode only). A searchable Select
 * whose options look like the museums of the "Change museum" list, and the
 * offer to order them around the visitor. Its state (choice, position) lives in
 * `hooks/use-plan-visit.ts`, which also tells the planner which museums are near.
 */

import { MuseumRowName } from '@/features/museums/components/MuseumRowName'
import { ResultThumb } from '@/features/search/components/ResultThumb'
import type { DevicePosition } from '@/features/tour-navigation/hooks/use-device-position'
import { formatUnit } from '@/lib/duration'
import { Button, Group, Select, Stack, Text } from '@mantine/core'
import { Check, LocateFixed, Navigation } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { RankedMuseum } from '../lib/nearby-museums'

/**
 * Location follows the app's rule: never asked on load, only from the button
 * (a position the browser already grants is used at once). Once the visitor
 * asked for it, the field takes focus, which opens its list on the nearest
 * museums, unless they have moved on to something else meanwhile.
 */
export function MuseumField({
  museums,
  value,
  onChange,
  locationStatus,
  onLocate,
  hasReachable,
}: {
  /** In the order to show: nearest first once located (`rankMuseums`). */
  museums: RankedMuseum[]
  value: string | null
  onChange: (museumId: string | null) => void
  locationStatus: DevicePosition['status']
  onLocate: () => void
  /** A museum is close enough for the planner to choose it by itself. */
  hasReachable: boolean
}) {
  const { t } = useTranslation('plan-visit')
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  const located = locationStatus === 'located'

  useEffect(() => {
    if (!asked.current || !located) return
    asked.current = false
    // The button left the page with its focus (or lost it while loading).
    const { activeElement } = document
    if (!activeElement || activeElement === document.body || activeElement === button.current) {
      input.current?.focus()
    }
  }, [located])

  let status: string | null = null
  if (located) {
    status = hasReachable
      ? t('Nearest first. Leave it empty and we choose one near you.')
      : t('Nearest first, but none is close to you.')
  } else if (locationStatus === 'unavailable') {
    status = t('Your location is not available. Pick a museum from the list.')
  }

  return (
    <Stack gap={6}>
      <Select
        ref={input}
        size="md"
        label={t('Museum')}
        description={t('Pick one from the list, or name it in your interests.')}
        data={museums.map((museum) => ({
          value: museum.id,
          // What the search matches and the closed field shows: the city tells
          // same-named museums apart.
          label: museum.city ? `${museum.name}, ${museum.city}` : museum.name,
        }))}
        value={value}
        onChange={onChange}
        renderOption={({ option, checked }) => {
          const museum = museums.find((entry) => entry.id === option.value)
          return museum ? <MuseumChoice museum={museum} checked={Boolean(checked)} /> : option.label
        }}
        // Rows are twice a plain option's height: keep about five in view.
        // svh: the list must not resize with the browser's collapsing URL bar.
        maxDropdownHeight="clamp(12rem, 45svh, 22rem)"
        // The highlighted row is a neutral gray: Mantine's filled primary would
        // take the dimmed city below AA.
        classNames={{
          option:
            'data-combobox-selected:bg-[light-dark(var(--mantine-color-gray-1),var(--mantine-color-dark-5))] data-combobox-selected:text-(--mantine-color-text)',
        }}
        searchable
        clearable
      />
      {!located && (
        <Button
          ref={button}
          variant="subtle"
          size="sm"
          px="xs"
          className="self-start"
          leftSection={<LocateFixed size={16} aria-hidden />}
          loading={locationStatus === 'locating'}
          onClick={() => {
            asked.current = true
            onLocate()
          }}
        >
          {t('Find museums near me')}
        </Button>
      )}
      {/* Always mounted, so a screen reader hears it change. */}
      <Text size="sm" c="dimmed" role="status" className="empty:hidden">
        {status}
      </Text>
    </Stack>
  )
}

/**
 * One museum of the list: photo in its color and name as in `MuseumSwitch`, then
 * one line with the city and, once located, the distance ("Bologna · ➤ 1 km",
 * the navigation icon of the app's other distances). No "near you" badge: the
 * order already says it, and a line of its own made the rows too tall here.
 */
function MuseumChoice({ museum, checked }: { museum: RankedMuseum; checked: boolean }) {
  const { i18n } = useTranslation('plan-visit')
  const { km, city } = museum
  return (
    // The padding leaves room for the photo's ring, drawn outside its box.
    <Group component="span" gap="sm" wrap="nowrap" flex={1} miw={0} py={4}>
      <ResultThumb kind="museum" imageUrl={museum.imageUrl} color={museum.color} />
      <Stack component="span" gap={2} miw={0} flex={1}>
        <MuseumRowName name={museum.name} />
        {(city || km !== null) && (
          // A long city gives way, never the distance.
          <Text component="span" size="xs" c="dimmed" className="flex min-w-0 items-center gap-1">
            {city && <span className="truncate">{city}</span>}
            {city && km !== null && <span aria-hidden>·</span>}
            {km !== null && (
              <span className="inline-flex shrink-0 items-center gap-1">
                <Navigation size={11} aria-hidden />
                {/* One decimal under 10 km, as on the museums rail. */}
                {formatUnit(
                  km < 10 ? Math.round(km * 10) / 10 : Math.round(km),
                  'kilometer',
                  i18n.language,
                )}
              </span>
            )}
          </Text>
        )}
      </Stack>
      {checked && <Check size={16} aria-hidden className="shrink-0" />}
    </Group>
  )
}
