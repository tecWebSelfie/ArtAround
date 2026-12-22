'use client'

/**
 * "Where are you?" state of the directions strip: the ways to say where the
 * visitor stands (entrance, work, QR). Rendered by `DirectionsBar` when no
 * position is confirmed (feature: Tour navigation).
 */

import { ActionIcon, Button, Group, Stack, Text, ThemeIcon } from '@mantine/core'
import { ChevronDown, DoorOpen, Footprints, ScanQrCode, Search } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { NamedEntrance } from '@/features/museums/hooks/use-named-entrances'
import { NAVIGATION_COMPACT_ACTION_CLASS } from '../lib/navigation-touch'

/**
 * "Where are you starting from?", opened: the directions strip's
 * `no-position` state when the visitor has not said where they are
 * (DESIGN.md, The One Strip Rule: a route state is a state of the strip,
 * never another banner).
 *
 * The map cannot know where a visitor stands indoors, and the product only
 * moves the position on an explicit confirmation. The map already shows its
 * guess (a ghost avatar at an entrance, labelled with that entrance's name
 * and "start here?"), so this card answers it with a task title and one
 * filled action that confirms the guess, the shape indoor wayfinding uses
 * instead of a modal or coach marks (reports/Navigazione museale e
 * assistente vocale.md):
 * - "Start from {entrance}": the guessed entrance, the screen's one filled
 *   action; any other entrance of the museum follows as a lighter choice;
 * - the QR code beside a work, and the work in front of them, found by
 *   search, for a visitor already inside.
 * Labels say what happens next (a verb first), not where the visitor is.
 *
 * "Hide" folds it back into the one-line strip, whose tap opens it again.
 */
export function PositionPrompt({
  entrances,
  startEntranceId,
  onEntrance,
  onScan,
  onSearch,
  onHide,
  onMap = false,
  scan = true,
}: {
  entrances: NamedEntrance[]
  /** The entrance the map guessed (its ghost avatar stands there): offered first, filled. */
  startEntranceId?: string | null
  onEntrance: (id: string) => void
  onScan: () => void
  onSearch?: () => void
  onHide: () => void
  /**
   * The entrances are pins on the map (`EntrancePins`): the card only asks,
   * in one line, and keeps the ways out (the QR, the work in front of you).
   */
  onMap?: boolean
  /** Whether this device can scan a QR code (`useCanScanQr`). */
  scan?: boolean
}) {
  const { t } = useTranslation('tour-navigation')
  const titleId = useId()
  const action = NAVIGATION_COMPACT_ACTION_CLASS
  // The guess first: it is what the map shows; the others keep their order.
  const guessed = entrances.find((entrance) => entrance.id === startEntranceId) ?? entrances[0]
  const ordered = guessed
    ? [guessed, ...entrances.filter((entrance) => entrance !== guessed)]
    : entrances
  // Answers fill the strip in as many equal columns as fit, so short and
  // long labels line up instead of leaving a ragged row; labels wrap,
  // targets stay 44px.
  const answers =
    'grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-(--mantine-spacing-xs)'
  return (
    <Stack component="section" aria-labelledby={titleId} gap="sm" className="py-1">
      <Group gap="sm" wrap="nowrap" justify="space-between" align="flex-start">
        <Group gap="sm" wrap="nowrap" className="min-w-0">
          <ThemeIcon size={36} radius="xl" variant="light" color="museum" aria-hidden>
            <Footprints size={20} />
          </ThemeIcon>
          <div className="min-w-0">
            <Text id={titleId} fw={700} size="md" lh={1.3}>
              {t('Where are you starting from?')}
            </Text>
            <Text size="sm" c="dimmed" lh={1.35}>
              {onMap
                ? t('Tap your entrance on the map')
                : t('Tell the map and it guides you from there.')}
            </Text>
          </div>
        </Group>
        <ActionIcon
          variant="subtle"
          color="gray"
          size="lg"
          onClick={onHide}
          aria-label={t('Hide')}
          className={action}
        >
          <ChevronDown size={18} aria-hidden />
        </ActionIcon>
      </Group>
      {/* Entrances above, the other ways below; on a phone held sideways one
          grid holds them all in a row, so the map stays in view. */}
      <div className="flex flex-col gap-(--mantine-spacing-sm) phone-landscape:grid phone-landscape:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] phone-landscape:gap-(--mantine-spacing-xs)">
        {!onMap && ordered.length > 0 && (
          <div
            role="group"
            aria-label={t('Entrances')}
            className={`${answers} phone-landscape:contents`}
          >
            {ordered.map((entrance) => (
              <Button
                key={entrance.id}
                size="sm"
                radius="xl"
                fullWidth
                // The light ones take the palette, not the fixed "museum.8" shade:
                // with that shade their hovered label failed contrast.
                color={entrance === guessed ? 'museum.8' : 'museum'}
                variant={entrance === guessed ? 'filled' : 'light'}
                autoContrast={entrance === guessed}
                leftSection={<DoorOpen size={16} aria-hidden />}
                onClick={() => onEntrance(entrance.id)}
                className={action}
              >
                {t('Start from {{entrance}}', { entrance: entrance.name })}
              </Button>
            ))}
          </div>
        )}
        <div className={`${answers} phone-landscape:contents`}>
          {scan && (
            <Button
              size="sm"
              radius="xl"
              fullWidth
              variant="default"
              leftSection={<ScanQrCode size={16} aria-hidden />}
              onClick={onScan}
              className={action}
            >
              {t('Scan the QR code by a work')}
            </Button>
          )}
          <Button
            size="sm"
            radius="xl"
            fullWidth
            variant="default"
            leftSection={<Search size={16} aria-hidden />}
            onClick={onSearch}
            className={action}
          >
            {t('Pick the work in front of you')}
          </Button>
        </div>
      </div>
    </Stack>
  )
}
