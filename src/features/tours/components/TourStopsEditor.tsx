'use client'

/**
 * Tours: the sortable stops timeline of the tour editor (dnd-kit drag, up/down
 * buttons, per-stop directions, add-stop pickers). Rendered only by `TourForm.tsx`.
 */

import { formatPrice } from '@/features/checkout/lib/price'
import { backToTourHref, newStopHref, tourPickerHref } from '@/features/tours/lib/tour-picker'
import type { TourCandidate, TourValues } from '@/features/tours/lib/tour-form-values'
import { Accessibility } from '@dnd-kit/dom'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Image,
  Stack,
  Text,
  Textarea,
  ThemeIcon,
  Timeline,
  TimelineItem,
  type TimelineItemProps,
} from '@mantine/core'
import type { UseFormReturnType } from '@mantine/form'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  GripVertical,
  Lock,
  MapPinOff,
  PenLine,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import type { Route } from 'next'
import { useParams } from 'next/navigation'
import { type ComponentProps, useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { DurationBadge } from '@/components/mantine/DurationBadge'
import { StopPicker } from '@/features/editing/components/StopPicker'
import { useProgressRouter } from '@/hooks/use-progress-router'
import {
  StartEntranceItem,
  type EntranceChoice,
} from '@/features/museums/components/StartEntranceItem'

/**
 * One draggable stop of the tour timeline. Mantine's Timeline passes its
 * layout props (active state, line, alignment) to its direct children, so
 * this wrapper forwards every received prop to `TimelineItem` and binds the
 * sortable element there, keeping the timeline intact.
 *
 * Reordering: drag by the grip handle (not the whole card, so scrolling on
 * touch never starts a drag; dnd-kit auto-scrolls long tours and supports
 * keyboard sorting), or the up/down buttons — a one-tap alternative that is
 * more precise on long tours and keeps reordering possible without dragging
 * (WCAG 2.5.7).
 */
function SortableStop({
  id,
  index,
  content,
  lockedLabel,
  first,
  last,
  onMove,
  onRemove,
  directions,
  onDirectionsChange,
  ...timelineProps
}: Omit<TimelineItemProps, 'content'> & {
  id: string
  index: number
  content: TourCandidate
  lockedLabel: string | null
  first: boolean
  last: boolean
  onMove: (delta: number) => void
  onRemove: () => void
  /** How to reach this stop: a logistic direction, not part of the content. */
  directions: string
  onDirectionsChange: (value: string) => void
}) {
  const { t } = useTranslation('editing')
  const { lng } = useParams<{ lng: string }>()
  // Literal `t()` calls so `i18next-cli extract` keeps the labels
  // (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel = { easy: t('Easy'), medium: t('Medium'), hard: t('Hard') }
  const { ref, handleRef, isDragging } = useSortable({ id, index })
  // Keyboard focus follows the moved stop. At the route's ends the pressed
  // arrow turns disabled, which blurs it and dropped the focus to the page:
  // after a move, focus the arrow pointing the same way, or the other one
  // when that is disabled. The row keeps its key, so these refs survive.
  const upRef = useRef<HTMLButtonElement>(null)
  const downRef = useRef<HTMLButtonElement>(null)
  const movedBy = useRef<number | null>(null)
  useEffect(() => {
    const delta = movedBy.current
    if (delta === null) return
    movedBy.current = null
    const [same, other] = delta < 0 ? [upRef, downRef] : [downRef, upRef]
    ;(same.current && !same.current.disabled ? same.current : other.current)?.focus()
  }, [index])
  const moveBy = (delta: number) => {
    movedBy.current = delta
    onMove(delta)
  }
  // The stop's look, as on the tour page's rows: the content's image, else
  // the work's thumbnail, else the content's teal book mark.
  return (
    <TimelineItem ref={ref} {...timelineProps} style={{ opacity: isDragging ? 0.6 : 1 }}>
      <Group justify="space-between" wrap="nowrap" gap="xs" align="flex-start">
        <Group gap="sm" wrap="nowrap" miw={0} className="flex-1">
          {content.imageUrl ? (
            <Image
              src={content.imageUrl}
              alt=""
              w={56}
              h={56}
              radius="md"
              fit="cover"
              className="shrink-0"
            />
          ) : (
            <ThemeIcon size={56} radius="md" variant="light" color="teal" className="shrink-0">
              <BookOpen size={22} aria-hidden />
            </ThemeIcon>
          )}
          <Stack gap={2} miw={0}>
            <Text size="xs" c="dimmed" truncate>
              {content.objectName}
            </Text>
            {/* The facts a stop's row shows on the tour page too: how long
                it reads and at what level, so the editor's route reads like
                the visit it builds. */}
            {(content.durationSeconds != null || content.difficulty) && (
              // Wraps: beside the four buttons a phone leaves ~80px, where
              // both badges on one line were cut to "3.." and "M...".
              <Group gap={4}>
                {content.durationSeconds != null && (
                  <DurationBadge
                    seconds={content.durationSeconds}
                    lng={lng}
                    size="xs"
                    variant="light"
                    color="gray"
                  />
                )}
                <DifficultyBadge difficulty={content.difficulty} size="xs" variant="light">
                  {difficultyLabel[content.difficulty]}
                </DifficultyBadge>
              </Group>
            )}
            {lockedLabel && (
              <Badge variant="light" color="orange" leftSection={<Lock size={12} />}>
                {lockedLabel}
              </Badge>
            )}
            {content.unavailable && (
              // Icon + label + color (Triplet Rule): the stop stays, flagged.
              <Group gap={4} wrap="nowrap" c="dimmed">
                <MapPinOff size={12} aria-hidden />
                <Text size="xs" fw={500}>
                  {t("Visitors don't see this stop: replace or remove it")}
                </Text>
              </Group>
            )}
          </Stack>
        </Group>
        <Group gap={2} wrap="nowrap">
          <ActionIcon
            ref={handleRef}
            variant="subtle"
            color="gray"
            aria-label={t('Drag to reorder {{title}}', { title: content.title })}
            // Set here, dnd-kit keeps it: its own default is the English "draggable".
            aria-roledescription={t('draggable')}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <GripVertical size={16} />
          </ActionIcon>
          {/* The arrows name their stop, as the handle and Remove do: a
              screen reader's button list read a column of bare "Move up". */}
          <ActionIcon
            variant="subtle"
            ref={upRef}
            aria-label={t('Move {{title}} up', { title: content.title })}
            disabled={first}
            onClick={() => moveBy(-1)}
          >
            <ArrowUp size={16} />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            ref={downRef}
            aria-label={t('Move {{title}} down', { title: content.title })}
            disabled={last}
            onClick={() => moveBy(1)}
          >
            <ArrowDown size={16} />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            color="red"
            aria-label={t('Remove {{title}}', { title: content.title })}
            data-stop-remove
            onClick={onRemove}
          >
            <Trash2 size={16} />
          </ActionIcon>
        </Group>
      </Group>
      <Textarea
        mt="xs"
        size="xs"
        rows={2}
        maxLength={500}
        label={
          first
            ? t('How to get here from the entrance')
            : t('How to get here from the previous stop')
        }
        placeholder={t('For example, continue left of the stairs towards room 12')}
        value={directions}
        onChange={(event) => onDirectionsChange(event.currentTarget.value)}
      />
    </TimelineItem>
  )
}

/**
 * The stops, in visiting order: notices about paid, unvisitable or
 * unexplained stops, the timeline (the fixed start entrance, then the
 * sortable stops: drag, arrows, per-stop directions), then the ways to add
 * one: the quick select for a known title, or the contents search and the
 * content editor in picker mode.
 */
export function TourStopsEditor({
  form,
  candidates,
  byId,
  museum,
  entrances,
  returnTo,
}: {
  form: UseFormReturnType<TourValues>
  candidates: TourCandidate[]
  byId: Map<string, TourCandidate>
  /** The museum the tour runs in: its id names the picker's round trip. */
  museum: { id: string; name: string }
  /** The museum's placed entrances: the first, fixed item of the timeline. */
  entrances: EntranceChoice[]
  /** The editor's own URL, where the contents picker comes back. */
  returnTo: string
}) {
  const { t } = useTranslation('editing')
  const selected = form.values.contents
  const lockedSelected = selected.filter((id) => byId.get(id)?.locked)
  const unavailableSelected = selected.filter((id) => byId.get(id)?.unavailable)
  const missingDirections = selected.filter((id) => !form.values.directions[id]?.trim()).length
  return (
    <Stack gap="xs">
      <Text fw={600}>{t('Stops, in visiting order')}</Text>
      {lockedSelected.length > 0 && (
        <Alert color="orange" icon={<Lock size={16} />}>
          {t(
            '{{count}} stops are paid contents you do not own. Replace them to keep the tour free.',
            {
              count: lockedSelected.length,
            },
          )}
        </Alert>
      )}
      {/* How much of the route is still unexplained: stops without the
          author's directions show visitors only the map's route. A quiet
          count, not a warning: directions are optional. */}
      {missingDirections > 0 && (
        <Text size="sm" c="dimmed">
          {t('{{count}} stops have no directions yet: visitors only see the route on the map', {
            count: missingDirections,
          })}
        </Text>
      )}
      {unavailableSelected.length > 0 && (
        <Alert color="gray" icon={<MapPinOff size={16} aria-hidden />}>
          <Stack gap="xs" align="start">
            <Text size="sm">
              {t("Visitors don't see stops that can no longer be visited: replace or remove them")}
            </Text>
            <Button
              size="compact-sm"
              variant="default"
              onClick={() =>
                form.setFieldValue(
                  'contents',
                  selected.filter((id) => !byId.get(id)?.unavailable),
                )
              }
            >
              {t('Remove them from the tour', { count: unavailableSelected.length })}
            </Button>
          </Stack>
        </Alert>
      )}
      <StopsTimeline
        form={form}
        candidates={candidates}
        byId={byId}
        entrances={entrances}
        museumId={museum.id}
        returnTo={returnTo}
      />
    </Stack>
  )
}

/**
 * The tour's timeline: the fixed start entrance (when the map has one), the
 * stops sortable among themselves (drag, arrows, each with its directions),
 * then the "add a stop" picker as the timeline's last item, so adding reads
 * as growing the route at its end — the tour's own visiting order — instead
 * of a detached field the timeline happens to sit above.
 */
/** dnd-kit's plugin list, as the provider hands its defaults to `plugins`. */
type PluginList = Extract<
  NonNullable<ComponentProps<typeof DragDropProvider>['plugins']>,
  unknown[]
>

function StopsTimeline({
  form,
  candidates,
  byId,
  entrances,
  museumId,
  returnTo,
}: {
  form: UseFormReturnType<TourValues>
  candidates: TourCandidate[]
  byId: Map<string, TourCandidate>
  entrances: EntranceChoice[]
  museumId: string
  returnTo: string
}) {
  const { t } = useTranslation('editing')
  const { lng } = useParams<{ lng: string }>()
  const router = useProgressRouter()
  const selected = form.values.contents
  // The two ways out: they come back with the stops picked or freshly
  // written (`?draft=1&add=<id>,…`).
  const browseHref = (query?: string) =>
    tourPickerHref(lng, { museumId, returnTo, have: selected }, query) as Route
  const writeHref = (title?: string) => newStopHref(lng, { museumId, returnTo }, title) as Route
  // The editor's own history entry gets the draft marker before leaving, so the
  // browser's Back restores the draft like the pages' "Back to the tour" does
  // (`useTourDraft` in `TourForm.tsx` reads it and cleans the URL again).
  const keepDraftOnBack = () => window.history.replaceState(null, '', backToTourHref(returnTo))
  const leave = (href: Route) => {
    keepDraftOnBack()
    router.push(href)
  }
  // A removed stop takes its focused Remove button with it, which dropped
  // the keyboard focus to the page. After a removal, focus the Remove of the
  // stop now in its place (or the one before), else the "Add a stop" picker.
  const timelineRef = useRef<HTMLDivElement>(null)
  const removedAt = useRef<number | null>(null)
  // dnd-kit's own screen reader texts are English and name a stop by its id
  // ("Picked up draggable item 6b20…"): its Accessibility plugin gets ours,
  // in the page's language and naming the stop by its title. The plugin
  // reads the current stops through this ref, so it is configured once.
  const live = useRef({ byId, count: selected.length })
  useEffect(() => {
    live.current = { byId, count: selected.length }
  })
  const plugins = useCallback(
    (defaults: PluginList): PluginList => {
      const title = (id: unknown) =>
        live.current.byId.get(String(id))?.title || t('A content that no longer exists')
      // A sortable stop carries its current index (the drop's, once dropped).
      const place = (source: object) => ({
        position: ('index' in source && typeof source.index === 'number' ? source.index : 0) + 1,
        total: live.current.count,
      })
      // `configure` takes untyped options: type them as the plugin's own.
      const options: ConstructorParameters<typeof Accessibility>[1] = {
        screenReaderInstructions: {
          draggable: t(
            'To pick up a stop, press the space bar. While dragging, use the arrow keys to move it. Press space again to drop it in its new place, or press escape to cancel.',
          ),
        },
        announcements: {
          dragstart: ({ operation: { source } }) =>
            source ? t('Picked up {{title}}.', { title: title(source.id) }) : undefined,
          dragover: ({ operation: { source } }) =>
            source
              ? t('{{title}} is now at position {{position}} of {{total}}.', {
                  title: title(source.id),
                  ...place(source),
                })
              : undefined,
          dragend: ({ operation: { source }, canceled }) => {
            if (!source) return undefined
            return canceled
              ? t('Moving {{title}} was cancelled.', { title: title(source.id) })
              : t('{{title}} dropped at position {{position}} of {{total}}.', {
                  title: title(source.id),
                  ...place(source),
                })
          },
        },
      }
      const accessibility = Accessibility.configure(options!)
      return defaults.map((plugin) =>
        (plugin as unknown) === Accessibility ? accessibility : plugin,
      )
    },
    [t],
  )
  useEffect(() => {
    const index = removedAt.current
    if (index === null) return
    removedAt.current = null
    const timeline = timelineRef.current
    const removes = timeline?.querySelectorAll<HTMLElement>('[data-stop-remove]') ?? []
    const target = removes[Math.min(index, removes.length - 1)]
    ;(target ?? timeline?.querySelector<HTMLElement>('[data-stop-picker] input'))?.focus()
  }, [selected.length])
  const move = (index: number, delta: number) => {
    const next = [...selected]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item!)
    form.setFieldValue('contents', next)
  }
  return (
    <DragDropProvider
      plugins={plugins}
      onDragEnd={(event) => {
        // dnd-kit reorders the DOM optimistically while dragging; commit
        // the move to form state once the drop is final.
        const { source } = event.operation
        if (event.canceled || !isSortable(source)) return
        move(source.initialIndex, source.index - source.initialIndex)
      }}
    >
      {/* Every stop is active: `active` at or past the last stop index. The
          trailing add item stays inactive, a slot rather than a stop. */}
      <Timeline ref={timelineRef} bulletSize={28} lineWidth={2} active={selected.length}>
        {/* Left out here, not inside the item: Timeline counts its
            children, even one that renders nothing. */}
        {entrances.length > 0 && (
          <StartEntranceItem
            entrances={entrances}
            value={form.values.startEntrance}
            onChange={(value) => form.setFieldValue('startEntrance', value)}
          />
        )}
        {selected.map((id, index) => {
          const content = byId.get(id)!
          return (
            <SortableStop
              key={id}
              id={id}
              index={index}
              bullet={<Text size="xs">{index + 1}</Text>}
              // A deleted content has no title left to show.
              title={content.title || t('A content that no longer exists')}
              content={content}
              lockedLabel={content.locked ? formatPrice(content.price, lng) : null}
              first={index === 0}
              last={index === selected.length - 1}
              onMove={(delta) => move(index, delta)}
              directions={form.values.directions[id] ?? ''}
              onDirectionsChange={(value) =>
                form.setFieldValue('directions', {
                  ...form.values.directions,
                  [id]: value,
                })
              }
              onRemove={() => {
                removedAt.current = index
                form.setFieldValue(
                  'contents',
                  selected.filter((other) => other !== id),
                )
              }}
            />
          )
        })}
        <TimelineItem bullet={<Plus size={14} aria-hidden />} data-stop-picker>
          <StopPicker
            candidates={candidates.filter(
              (candidate) => !candidate.unavailable && !selected.includes(candidate.id),
            )}
            onPick={(id) => form.setFieldValue('contents', [...selected, id])}
            onBrowse={(query) => leave(browseHref(query))}
            onWrite={(title) => leave(writeHref(title))}
            error={form.errors.contents}
          />
          {/* The same ways out while the list is closed: small neutral buttons
              (real links underneath), side by side and quieter than the field
              above, the main way. Short labels: the field already names what. */}
          <Group gap="xs" mt="xs">
            <Button
              component={ProgressLink}
              href={browseHref()}
              onNavigate={keepDraftOnBack}
              variant="default"
              size="xs"
              leftSection={<Search size={14} aria-hidden />}
            >
              {t('Browse all')}
            </Button>
            <Button
              component={ProgressLink}
              href={writeHref()}
              onNavigate={keepDraftOnBack}
              variant="default"
              size="xs"
              leftSection={<PenLine size={14} aria-hidden />}
            >
              {t('Write a new one')}
            </Button>
          </Group>
        </TimelineItem>
      </Timeline>
    </DragDropProvider>
  )
}
