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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setMuseumMode } from '@/features/museums/lib/museum-cookie'
import { ClearSearchButton } from '@/features/search/components/ClearSearchButton'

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
}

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
  const rows: (Omit<MuseumOption, 'id'> & { id: string | null })[] = [
    ...(words ? [] : [{ id: null, name: t('All museums') }]),
    ...matches,
  ]
  const busy = pending !== null
  /** Trailing mark of a row: its loader while switching, a check when current. */
  const status = (row: string, active: boolean) => {
    if (pending === row) return <Loader size={16} />
    return active ? <Check size={16} aria-hidden /> : null
  }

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
          {/* Rows are NavLinks: one familiar selectable-list pattern, with the
              current choice `active` (light blue) and checked. */}
          <ScrollArea.Autosize mah={360} offsetScrollbars>
            <Stack gap={2}>
              {rows.map((row) => {
                // "All museums" is the row with no id: picking it unlocks the app.
                const key = row.id ?? 'all'
                const active = (current?.id ?? null) === row.id
                return (
                  <NavLink
                    key={key}
                    component="button"
                    label={row.name}
                    description={row.city}
                    leftSection={
                      // Each museum shows its own color, so the switch previews
                      // what the app will look like once it is picked.
                      <ThemeIcon
                        variant="light"
                        // Not the primary: in museum mode that is the locked museum's color.
                        // A museum without one shows the default blue it would get.
                        color={row.id ? (row.color ?? 'blue') : 'gray'}
                        radius="xl"
                      >
                        {row.id ? (
                          <Landmark size={16} aria-hidden />
                        ) : (
                          <Globe size={16} aria-hidden />
                        )}
                      </ThemeIcon>
                    }
                    rightSection={status(key, active)}
                    active={active}
                    disabled={busy}
                    onClick={() =>
                      void (active
                        ? close()
                        : lockTo(row.id ? { id: row.id, name: row.name } : null, key))
                    }
                    className="rounded-md"
                  />
                )
              })}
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
