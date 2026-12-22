'use client'

import { DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { DurationBadge } from '@/components/mantine/DurationBadge'
import { LockedPriceBadge } from '@/features/checkout/components/LockedPriceBadge'
import { PaidMark } from '@/features/checkout/components/PaidMark'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import type { TourCandidate } from '@/features/tours/lib/tour-form-values'
import { matchesWords } from '@/lib/text-match'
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
import { BookOpen, ChevronRight, Plus, Search } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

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
 */
export function StopPicker({
  candidates,
  onPick,
  error,
}: {
  /** What may still become a stop: not picked, not unavailable. */
  candidates: TourCandidate[]
  onPick: (id: string) => void
  /** The stops field's error (a tour needs its stops): shown by the field. */
  error?: ReactNode
}) {
  const { t, i18n } = useTranslation('editing')
  const { t: tSearch } = useTranslation('search')
  const [query, setQuery] = useState('')
  const combobox = useCombobox()
  const filtered = candidates.filter(({ title, objectName }) =>
    matchesWords(`${title} ${objectName}`, query),
  )
  const lng = i18n.language
  // Literal `t()` calls so `i18next-cli extract` keeps the labels
  // (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel = { easy: t('Easy'), medium: t('Medium'), hard: t('Hard') }

  return (
    <Combobox
      store={combobox}
      shadow="md"
      onOptionSubmit={(id) => {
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
          onClick={() => combobox.openDropdown()}
          onFocus={() => combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
        />
      </ComboboxTarget>
      <ComboboxDropdown>
        <ComboboxOptions>
          {filtered.map((candidate) => (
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
              {candidates.length > 0
                ? tSearch('Nothing matches “{{query}}”.', { query: query.trim() })
                : t('No contents available in this museum')}
            </ComboboxEmpty>
          )}
        </ComboboxOptions>
      </ComboboxDropdown>
    </Combobox>
  )
}

/**
 * One of the two ways out of the stops section: a whole link row in the
 * shape of the app's `LinkRow`, because both destinations are pages the
 * author leaves for and returns from, not actions on this form.
 */
export function PickerLinkRow({
  href,
  icon,
  color,
  title,
  subtitle,
}: {
  href: Route
  icon: ReactNode
  color: string
  title: string
  subtitle: string
}) {
  return (
    <ProgressLink
      href={href}
      className="-mx-2 block rounded-md px-2 py-1 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)"
    >
      <Group gap="sm" wrap="nowrap">
        <ThemeIcon size={56} radius="md" variant="light" color={color} className="shrink-0">
          {icon}
        </ThemeIcon>
        <Stack gap={2} miw={0} className="flex-1">
          <Text size="sm" fw={600} lineClamp={1}>
            {title}
          </Text>
          <Text size="xs" c="dimmed" lineClamp={1}>
            {subtitle}
          </Text>
        </Stack>
        <ChevronRight size={18} className="shrink-0 text-(--mantine-color-dimmed)" aria-hidden />
      </Group>
    </ProgressLink>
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
