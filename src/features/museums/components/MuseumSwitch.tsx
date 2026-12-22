'use client'

/**
 * Museum mode switcher in the site header ("Change museum" modal): sets the
 * museum-mode cookie via `setMuseumMode` (`lib/museum-cookie.ts`, `/api/museum-mode`),
 * read server-side by `lib/museum-mode.ts`. Used by the tabs layout and `SiteHeader`.
 */

import { parseMuseumConfig } from '@/features/museums/lib/museum-config'
import {
  Alert,
  Button,
  Divider,
  FileButton,
  Group,
  Loader,
  Modal,
  NavLink,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Check, ChevronDown, FileUp, Globe, Landmark, Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { setMuseumMode } from '@/features/museums/lib/museum-cookie'
import type { MuseumPoint } from '@/features/museums/lib/museum-location'
import { ClearSearchButton } from '@/features/search/components/ClearSearchButton'
import { NearBadge, nearKm } from '@/features/search/components/NearBadge'
import { ResultThumb } from '@/features/search/components/ResultThumb'
import { useDevicePosition } from '@/features/tour-navigation/hooks/use-device-position'

/**
 * "Change museum": switches the whole app between global mode and one
 * museum (`src/features/museums/lib/museum-mode.ts`). Server pages and APIs read the cookie
 * that `/api/museum-mode` sets, so after the switch every search, list and
 * suggestion holds only that museum (or every museum again).
 *
 * The trigger is a place picker: the label "Museum" over the current scope,
 * framed by nothing, beside the language pill (see the trigger below).
 *
 * The modal is one list, so the choice is always visible: "All museums"
 * first, then every museum (filtered as the visitor types), the current one
 * checked. Importing a museum export from the Payload admin panel (the
 * developer path) sits below a divider, out of the visitor's way.
 */

export type MuseumOption = {
  id: string
  name: string
  city?: string | null
  /** The museum's primary color (shade 6 of its palette), if its director set one. */
  color?: string | null
  /** Its first photo (`card` size); without one the placeholder tile stands in. */
  imageUrl?: string | null
  /** [longitude, latitude], for the "near you" mark. */
  point?: MuseumPoint | null
}

/** A row of the switch's list: a museum, or "All museums" with no id. */
type SwitchRow = Omit<MuseumOption, 'id'> & { id: string | null }

/** A row's React key, and its name in `pending`: picking "all" unlocks the app. */
const rowKey = (row: SwitchRow) => row.id ?? 'all'

export function MuseumSwitch({
  current,
  museums,
}: {
  /** The locked museum, or `null` in global mode. */
  current: { id: string; name: string } | null
  museums: MuseumOption[]
}) {
  const { t } = useTranslation('common')
  const router = useRouter()
  const [opened, { open, close }] = useDisclosure(false)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  // Which row is switching ('all', a museum id, or 'file'), to show its loader.
  const [pending, setPending] = useState<string | null>(null)

  const lockTo = async (museum: { id: string | null; name: string | null } | null, row: string) => {
    setPending(row)
    setError(null)
    if (await setMuseumMode(museum)) {
      close()
      setQuery('')
      router.refresh()
    } else {
      setError(t('This museum was not found here.'))
    }
    setPending(null)
  }

  const importFile = async (file: File | null) => {
    if (!file) return
    const config = parseMuseumConfig(await file.text())
    if (!config) return setError(t('This file is not a museum export.'))
    await lockTo(config, 'file')
  }

  const words = query.trim().toLowerCase()
  const matches = words
    ? museums.filter((museum) =>
        `${museum.name} ${museum.city ?? ''}`.toLowerCase().includes(words),
      )
    : museums
  // One list: "All museums" leads it (not while searching), then the museums.
  const rows: SwitchRow[] = [...(words ? [] : [{ id: null, name: t('All museums') }]), ...matches]
  const busy = pending !== null

  return (
    <>
      <MuseumSwitchTrigger name={current?.name ?? null} onOpen={open} />
      <Modal opened={opened} onClose={close} title={t('Change museum')}>
        <Stack gap="sm">
          <TextInput
            data-autofocus
            leftSection={<Search size={16} aria-hidden />}
            rightSection={query ? <ClearSearchButton onClear={() => setQuery('')} /> : null}
            rightSectionPointerEvents="all"
            placeholder={t('Search a museum')}
            aria-label={t('Search a museum')}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          {/* The cap follows the screen (what the modal's other parts leave
              free), up to about seven rows. svh, not dvh: the list must not
              resize when the browser collapses its URL bar. */}
          <ScrollArea.Autosize mah="clamp(12rem, 100svh - 18rem, 32rem)" offsetScrollbars>
            <Stack gap={2}>
              <MuseumRows
                rows={rows}
                currentId={current?.id ?? null}
                pending={pending}
                onPick={(row, active) =>
                  void (active
                    ? close()
                    : lockTo(row.id ? { id: row.id, name: row.name } : null, rowKey(row)))
                }
              />
              {words && matches.length === 0 && (
                <Text size="sm" c="dimmed" ta="center" py="md">
                  {t('No museum matches “{{query}}”.', { query: query.trim() })}
                </Text>
              )}
            </Stack>
          </ScrollArea.Autosize>
          {error && <Alert color="orange">{error}</Alert>}
          {/* The developer path: a museum exported from the Payload admin. */}
          <Divider label={t('or')} />
          <Group justify="center">
            <FileButton
              onChange={(file) => void importFile(file)}
              accept=".json,.csv,application/json,text/csv"
            >
              {(props) => (
                <Button
                  {...props}
                  variant="subtle"
                  color="gray"
                  size="compact-sm"
                  leftSection={<FileUp size={14} aria-hidden />}
                  loading={pending === 'file'}
                  disabled={busy}
                >
                  {t('Import a config file')}
                </Button>
              )}
            </FileButton>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

/**
 * The list's rows. A component of its own because it reads the visitor's
 * position (only one they already share, never asked from here), once for every
 * row and only while the modal is open: the switch itself is on every page and
 * must not wake the GPS there.
 */
function MuseumRows({
  rows,
  currentId,
  pending,
  onPick,
}: {
  rows: SwitchRow[]
  /** The locked museum, or `null` in global mode. */
  currentId: string | null
  /** What is switching: a `rowKey`, `file`, or nothing. */
  pending: string | null
  onPick: (row: SwitchRow, active: boolean) => void
}) {
  const { coords } = useDevicePosition()
  return rows.map((row) => {
    const active = currentId === row.id
    return (
      <MuseumRow
        key={rowKey(row)}
        museum={row}
        km={coords && row.point ? nearKm(coords, row.point) : null}
        active={active}
        pending={pending === rowKey(row)}
        disabled={pending !== null}
        onPick={() => onPick(row, active)}
      />
    )
  })
}

/**
 * One choice of the list. The museum looks as it does in the navigator's
 * search (same photo, ring and "near you" mark, from `features/search`), but
 * the row is this list's own: every row is a museum and picking one switches
 * the app instead of opening a page, so it has no kind label and no arrow, and
 * ends with a check when current or a loader while switching. A NavLink: the
 * familiar selectable-list pattern, the current choice `active` (light primary).
 */
function MuseumRow({
  museum,
  km,
  active,
  pending,
  disabled,
  onPick,
}: {
  museum: SwitchRow
  /** Distance from the visitor when near them, else null. */
  km: number | null
  active: boolean
  /** This row is the one switching. */
  pending: boolean
  disabled: boolean
  onPick: () => void
}) {
  let status: ReactNode = null
  if (pending) status = <Loader size={16} />
  else if (active) status = <Check size={16} aria-hidden />
  // A museum always keeps the line under its name, blank when it has neither a
  // city (a legacy record: the field is required) nor a badge, so its name
  // sits level with the others' instead of centring on the photo.
  const place = museum.city || (museum.id && km === null ? '\u00a0' : null)

  return (
    <NavLink
      component="button"
      label={
        // Two lines, not one: museums can differ only at the end ("Museo
        // Archeologico Nazionale di …"). The whole name stays in the tooltip
        // and for screen readers (the clamp is only visual).
        <Text component="span" fw={600} size="sm" lh={1.3} lineClamp={2} title={museum.name}>
          {museum.name}
        </Text>
      }
      description={
        (place || km !== null) && (
          // The badge always takes its own line, as in the home search: beside
          // the city it wrapped only on some rows (the check, a long city or
          // translation), so a row changed shape when picked.
          <Stack component="span" gap={4} align="flex-start">
            {place}
            {km !== null && <NearBadge km={km} variant={active ? 'default' : 'light'} />}
          </Stack>
        )
      }
      leftSection={
        museum.id ? (
          <ResultThumb kind="museum" imageUrl={museum.imageUrl} color={museum.color} />
        ) : (
          // As large and round as the photos, so the names line up.
          <ThemeIcon variant="light" color="gray" radius="xl" size={48}>
            <Globe size={20} strokeWidth={1.5} aria-hidden />
          </ThemeIcon>
        )
      }
      rightSection={status}
      active={active}
      // The check is only visual: say the current choice too.
      aria-current={active ? 'true' : undefined}
      disabled={disabled}
      onClick={onPick}
      className="rounded-md"
      // Mantine fades the current row's description to 90%, which takes the
      // city below AA (4.1:1) on the light-primary fill.
      classNames={{ description: 'opacity-100' }}
    />
  )
}

/**
 * A place picker, not an action button: the small dimmed label
 * "Museum" over the current scope in bold, the landmark before them
 * and a chevron after, in a pill with the same hairline border as the
 * round language badge beside it (long where that one is round), and
 * no blue fill, so it can't pass for one of the page's actions. The
 * landmark takes the primary color, which in museum mode is the
 * locked museum's own (DESIGN.md → Museum Primary Rule). The visible
 * name is part of the accessible one (WCAG 2.5.3).
 */
function MuseumSwitchTrigger({ name, onOpen }: { name: string | null; onOpen: () => void }) {
  const { t } = useTranslation('common')
  return (
    <UnstyledButton
      onClick={onOpen}
      aria-label={t('Museum: {{name}}', {
        name: name ?? t('All museums'),
        // A label, not HTML: "Sant'Anna" must not become "Sant&#39;Anna".
        interpolation: { escapeValue: false },
      })}
      title={t('Change museum')}
      maw="100%"
      miw={0}
      mih={36}
      className="mantine-focus-auto relative rounded-full border border-(--mantine-color-default-border) bg-(--mantine-color-body) py-px ps-2 pe-2.5 transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-(--mantine-color-default-hover)"
    >
      <Group gap={6} wrap="nowrap" miw={0}>
        {/* The landmark takes the primary color, scheme-aware: the filled step
            is chosen for white labels on filled buttons and sits at 1.5:1 on
            the dark header, so dark takes the .4 step (DESIGN.md → The
            Follow-the-System Rule). */}
        <Landmark
          size={16}
          aria-hidden
          color="light-dark(var(--mantine-primary-color-filled), var(--mantine-primary-color-4))"
          className="shrink-0"
        />
        <Stack gap={0} miw={0}>
          <Text fz={11} c="dimmed" lh={1.15}>
            {t('Museum')}
          </Text>
          {/* Under the "Museum" eyebrow, global mode reads just "All": the
              long form ("Összes múzeum") was cut on narrow phones. The list
              and the accessible name keep "All museums". */}
          <Text size="sm" fw={700} lh={1.15} truncate>
            {name ?? t('All (museums)')}
          </Text>
        </Stack>
        <ChevronDown
          size={14}
          aria-hidden
          color="var(--mantine-color-dimmed)"
          className="shrink-0"
        />
      </Group>
    </UnstyledButton>
  )
}
