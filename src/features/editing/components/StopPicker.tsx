'use client'

import { DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { DurationBadge } from '@/components/mantine/DurationBadge'
import { LockedPriceBadge } from '@/features/checkout/components/LockedPriceBadge'
import { PaidMark } from '@/features/checkout/components/PaidMark'
import type { TourCandidate } from '@/features/tours/lib/tour-form-values'
import { matchesStopText } from '@/features/tours/lib/tour-picker'
import {
  Combobox,
  ComboboxDropdown,
  ComboboxEmpty,
  ComboboxOption,
  ComboboxOptions,
  ComboboxTarget,
  Group,
  Image,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  useCombobox,
} from '@mantine/core'
import { ArrowRight, BookOpen, PenLine, Plus, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Rows shown before the way to the full search: a glance, not a list to scroll. */
const QUICK_MATCHES = 5
/** Values of the two action options; contents use their id. */
const BROWSE = 'action:browse'
const WRITE = 'action:write'

/**
 * The tour editor's "add a stop" field: a searchable combobox over the
 * museum's candidate contents, whose option rows mirror the navigator
 * search's result rows (thumb, title, the work it is about, duration,
 * difficulty and locked price) so the author sees what they are picking
 * instead of a flat "title — object" string. Picking appends the stop to
 * the timeline; the field itself always stays empty, ready for the next.
 *
 * Built on Mantine's Combobox exactly like `ArtAroundGlobalSearch`
 * (the app's established rich-dropdown pattern), minus the server search:
 * the candidates arrive as props, and the query filters them locally.
 *
 * It answers quickly, with the first few matches; the last option leaves for
 * the full contents search, carrying the text typed. When nothing matches that
 * search would find nothing either (same rule, `matchesStopText`), so that
 * option offers to write the missing content instead: one way on at a time. It
 * is an option, not a link in a footer: a listbox holds only options, and the
 * arrow keys reach it.
 */
export function StopPicker({
  candidates,
  onPick,
  onBrowse,
  onWrite,
  error,
}: {
  /** What may still become a stop: not picked, not unavailable. */
  candidates: TourCandidate[]
  onPick: (id: string) => void
  /** Leave for the full contents search, looking for `query` (may be empty). */
  onBrowse: (query: string) => void
  /** Leave to write a content titled `title`. */
  onWrite: (title: string) => void
  /** The stops field's error (a tour needs its stops): shown by the field. */
  error?: ReactNode
}) {
  const { t, i18n } = useTranslation('editing')
  const [query, setQuery] = useState('')
  const combobox = useCombobox()
  const text = query.trim()
  const filtered = candidates.filter((candidate) => matchesStopText(candidate, text))
  const lng = i18n.language
  // Literal `t()` calls so `i18next-cli extract` keeps the labels
  // (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel = { easy: t('Easy'), medium: t('Medium'), hard: t('Hard') }

  return (
    <Combobox
      store={combobox}
      shadow="md"
      onOptionSubmit={(id) => {
        if (id === BROWSE) return onBrowse(text)
        if (id === WRITE) return onWrite(text)
        onPick(id)
        // Ready for the next stop: the list reopens from the top.
        setQuery('')
        combobox.closeDropdown()
      }}
    >
      <ComboboxTarget withExpandedAttribute>
        <TextInput
          label={t('Add a stop')}
          leftSection={<Search size={16} aria-hidden />}
          placeholder={t('Search the museum’s contents')}
          spellCheck={false}
          autoComplete="off"
          value={query}
          error={error}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            combobox.openDropdown()
            combobox.updateSelectedOptionIndex()
          }}
          // Enter picks the highlighted option (Mantine); with none it would
          // submit the whole tour form from a search field.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          onClick={() => combobox.openDropdown()}
          onFocus={() => combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
        />
      </ComboboxTarget>
      <ComboboxDropdown>
        {/* On a short screen the list itself scrolls (a listbox can't hold a
            scroll box of its own) and the actions stay pinned to its foot, on
            the dropdown's own background. */}
        <ComboboxOptions className="max-h-[50svh] scroll-pb-24 overflow-y-auto bg-inherit">
          {filtered.slice(0, QUICK_MATCHES).map((candidate) => (
            <ComboboxOption
              key={candidate.id}
              value={candidate.id}
              className="group py-(--mantine-spacing-xs)"
            >
              <StopOptionRow
                candidate={candidate}
                lng={lng}
                label={difficultyLabel[candidate.difficulty]}
              />
            </ComboboxOption>
          ))}
          {filtered.length === 0 && (
            <ComboboxEmpty>
              {/* A search with no match is not a museum with nothing to add. */}
              {text && candidates.length > 0
                ? t('No contents match “{{query}}”', { query: text })
                : t('No contents available in this museum')}
            </ComboboxEmpty>
          )}
          <div className="sticky bottom-0 mt-1 border-t bg-inherit border-(--mantine-color-default-border) pt-1">
            {filtered.length > 0 ? (
              <ActionOption value={BROWSE} icon={<Search size={14} aria-hidden />}>
                {text
                  ? t('Search “{{query}}” in all contents', { query: text })
                  : t('Browse contents')}
              </ActionOption>
            ) : (
              <ActionOption value={WRITE} icon={<PenLine size={14} aria-hidden />}>
                {text
                  ? t('Write a new content: “{{query}}”', { query: text })
                  : t('Write a new content')}
              </ActionOption>
            )}
          </div>
        </ComboboxOptions>
      </ComboboxDropdown>
    </Combobox>
  )
}

/**
 * The option that leaves the editor instead of adding a stop. It reads as a
 * small button among rows of contents: as wide as its words, the primary's
 * light fill (kept on hover: the darker one drops the words under 4.5:1), and
 * an arrow for "this takes you elsewhere", where a content's row shows a plus.
 * The keyboard highlight is the filled primary of every other option.
 */
function ActionOption({
  value,
  icon,
  children,
}: {
  value: string
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <ComboboxOption
      value={value}
      className="group w-fit max-w-full bg-(--mantine-primary-color-light) text-(--mantine-primary-color-light-color) hover:bg-(--mantine-primary-color-light) data-combobox-selected:bg-(--mantine-primary-color-filled) data-combobox-selected:text-(--mantine-primary-color-contrast)"
    >
      <Group gap={6} wrap="nowrap">
        {icon}
        <Text size="xs" fw={600} lineClamp={2}>
          {children}
        </Text>
        <ArrowRight
          size={14}
          aria-hidden
          className="shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-data-combobox-selected:translate-x-0.5 motion-reduce:transition-none"
        />
      </Group>
    </ComboboxOption>
  )
}

/**
 * One option row, the shape of the navigator search's result rows: a 48px
 * thumbnail (the stop's look, else the content's teal book mark), the title
 * with the paid mark beside it, the work it is about, and the facts that
 * weigh on the choice — reading time, difficulty, and the locked price.
 */
function StopOptionRow({
  candidate,
  lng,
  label,
}: {
  candidate: TourCandidate
  lng: string
  label: string
}) {
  return (
    <Group gap="sm" wrap="nowrap" align="center">
      {candidate.imageUrl ? (
        <Image
          src={candidate.imageUrl}
          alt=""
          w={48}
          h={48}
          radius="md"
          fit="cover"
          className="shrink-0"
        />
      ) : (
        <ThemeIcon size={48} radius="md" variant="light" color="teal" className="shrink-0">
          <BookOpen size={20} strokeWidth={1.5} aria-hidden />
        </ThemeIcon>
      )}
      <Stack gap={4} miw={0} flex={1}>
        <Group gap={6} wrap="nowrap" align="flex-start">
          <Text fw={600} lh={1.3} truncate="end">
            {candidate.title}
          </Text>
          {/* Paid at a glance, as in the search rows; the price badge below
              says how much. */}
          {candidate.locked && <PaidMark />}
        </Group>
        <Text size="xs" c="dimmed" truncate="end">
          {candidate.objectName}
        </Text>
        {(candidate.durationSeconds != null || candidate.locked) && (
          <Group gap={4} wrap="nowrap" align="center">
            {candidate.durationSeconds != null && (
              <DurationBadge
                seconds={candidate.durationSeconds}
                lng={lng}
                size="xs"
                variant="light"
                color="gray"
              />
            )}
            <DifficultyBadge difficulty={candidate.difficulty} size="xs" variant="light">
              {label}
            </DifficultyBadge>
            {candidate.locked && <LockedPriceBadge price={candidate.price} size="xs" />}
          </Group>
        )}
      </Stack>
      {/* The row's action: adding the stop, not opening a page. Shown on
          hover and keyboard selection, like the search rows' arrow. */}
      <Plus
        size={14}
        aria-hidden
        className="shrink-0 text-current opacity-0 -translate-x-1 transition-[opacity,translate] duration-150 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-data-combobox-selected:translate-x-0 group-data-combobox-selected:opacity-100 motion-reduce:translate-x-0 motion-reduce:transition-none"
      />
    </Group>
  )
}
