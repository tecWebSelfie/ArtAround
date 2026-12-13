'use client'

import { Button, Stack } from '@mantine/core'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { OtherFloorEntrance } from './EntrancePins'

/**
 * The landing's entrances on other floors (live Impeccable session, 2026-12):
 * the map pins only the floor in front of the visitor (`EntrancePins`), so an
 * entrance upstairs or downstairs waits at the map's edge, named with its
 * floor, an arrow saying which way it is. A visitor who came in on another
 * floor picks theirs here, as they would a pin. White like the pins that are
 * not the guess: the guessed entrance stays the screen's one filled control.
 */
export function FloorEntrances({
  entrances,
  onPick,
}: {
  entrances: OtherFloorEntrance[]
  onPick: (id: string) => void
}) {
  const { t } = useTranslation('tour-navigation')
  if (entrances.length === 0) return null
  return (
    <Stack gap="xs" align="flex-end" className="pointer-events-auto">
      {entrances.map((entrance) => {
        const Arrow = entrance.above ? ArrowUp : ArrowDown
        const floor =
          entrance.floor === 0
            ? t('Ground floor')
            : t('Floor {{number}}', { number: entrance.floor })
        return (
          <Button
            key={entrance.id}
            radius="xl"
            variant="white"
            color="museum.8"
            h={44}
            leftSection={<Arrow size={16} aria-hidden />}
            className="shadow-(--mantine-shadow-lg)"
            onClick={() => onPick(entrance.id)}
          >
            {`${entrance.name} · ${floor}`}
          </Button>
        )
      })}
    </Stack>
  )
}
