'use client'

/**
 * Tours: the tour editor form (title, description, ordered stops, start entrance,
 * quiz) behind `/tour/new` and `/tour/[id]/edit`. Client component; saves through
 * `lib/save-tour.ts`. Its data comes from `lib/tour-editing.ts`; import URL builders
 * from `tour-routes`, never `tour-navigation`, to keep Pascal out of the editor.
 */

import { showFirstError } from '@/lib/show-first-error'
import { TITLE_MAX_LENGTH } from '@/lib/text-limits'
import { ADD_PARAM, DRAFT_PARAM } from '@/features/tours/lib/tour-picker'
// Not `tour-navigation`: that one pulls Pascal's map code into the editor.
import { tourStartPath } from '@/features/tour-navigation/lib/tour-routes'
import { Alert, Button, Group, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { useForm, type UseFormReturnType } from '@mantine/form'
import type { Route } from 'next'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { minStopsFor } from '@/features/tour-navigation/lib/tour-stops'
import { useTranslation } from 'react-i18next'
import type { EntranceChoice } from '@/features/museums/components/StartEntranceItem'
import { useSave, useUnsavedWarning } from '@/features/editing/lib/saving'
import {
  CoverImageInput,
  type CoverChange,
  type CurrentImage,
} from '@/features/editing/components/CoverImageInput'
import { VisibilityInput } from '@/features/editing/components/VisibilityInput'
import { QuizEditor, validateQuiz, type KeptQuestion } from '@/features/quiz/components/QuizEditor'
import { useProgressRouter } from '@/hooks/use-progress-router'
import { stopSelection } from '@/features/tours/lib/stop-selection'
import { saveTour } from '@/features/tours/lib/save-tour'
import type { TourCandidate, TourValues } from '@/features/tours/lib/tour-form-values'
import { TourStopsEditor } from './TourStopsEditor'

// Imported from here by the tour editor's server-side helpers.
export type { TourCandidate }

/**
 * The start entrance the form opens with: only one of the choices offered.
 * An entrance staff have since removed, or the only one (the automatic pick
 * anyway, and one the author can't change), reads and saves as automatic, so
 * the form never keeps an id the author can't see or change.
 */
function initialStartEntrance(entrances: EntranceChoice[], saved?: string | null): string {
  if (!saved || entrances.length < 2) return ''
  return entrances.some((entrance) => entrance.id === saved) ? saved : ''
}

/**
 * Tour builder for `/tour/new` and `/tour/:id/edit`: title, short
 * description and the ordered contents (the visiting order). Contents come
 * from the museum's exhibited objects; locked (paid, not owned) ones are
 * flagged so the author can swap them — the purchase modal links here.
 * Customizing someone else's tour creates a new tour owned by the visitor.
 *
 * Adding stops: the quick field for a known title or work, or "Browse contents" /
 * "Write a new content", which leave for the contents search in picker mode
 * (`src/features/tours/lib/tour-picker.ts`) and come back with `?draft=1&add=<id>`. The
 * unsaved draft lives in sessionStorage meanwhile, so nothing typed is lost.
 */
export function TourForm({
  tourId,
  museum,
  candidates,
  initial,
  thumbnail,
  visitCopyOf = null,
  stepFreeStops,
  minStops = minStopsFor({ visitCopyOf }),
  cancelHref,
  keptQuestions = [],
}: {
  /** Existing tour being edited; absent for a new tour (incl. customized copies). */
  tourId?: string
  /** With its placed entrances, among which the tour's start entrance is chosen. */
  museum: { id: string; name: string; entrances: EntranceChoice[] }
  candidates: TourCandidate[]
  initial?: Partial<TourValues>
  /**
   * The stored cover: the tour's own when editing, the original's when
   * customizing a copy (the copy keeps it unless the author changes it).
   */
  thumbnail?: CurrentImage | null
  /**
   * Creating or editing a visit copy (`tours.visitCopyOf`): a notice, no
   * visibility choice, and the copy's start page once saved.
   */
  visitCopyOf?: string | null
  /** Copying a step-free tour: its stops, which keep the copy step-free (`isStepFreeCopy`). */
  stepFreeStops?: string[]
  /**
   * The stops this tour needs (`minStopsFor`, the rule the collection
   * validates): the edit page passes the stored tour's; a new tour needs
   * two unless it is a visit copy.
   */
  minStops?: number
  /**
   * Where Cancel leaves: the edited or copied tour's page, else the
   * museum's — the same parent the page's BackButton above names. Cancel
   * pushes there (never `router.back()`: the tab's history may start
   * outside the app on a shared link, and back could also land on the
   * contents picker instead of the tour) and drops the draft first, so
   * the abandoned editor leaves no trail behind.
   */
  cancelHref: Route
  /**
   * Quiz questions linked to contents (written in the admin): the editor
   * doesn't show them, the save keeps them in their places while one of
   * their contents is still a stop.
   */
  keptQuestions?: KeptQuestion[]
}) {
  const visitCopy = Boolean(visitCopyOf)
  const { t } = useTranslation('editing')
  let heading = t('Edit your copy')
  if (!visitCopy) heading = tourId ? t('Edit tour') : t('New tour')
  const router = useProgressRouter()
  const { lng } = useParams<{ lng: string }>()
  const editorUrl = useEditorUrl()
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]))
  const form = useForm<TourValues>({
    initialValues: {
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      visibility: initial?.visibility ?? 'public',
      logistics: initial?.logistics ?? '',
      startEntrance: initialStartEntrance(museum.entrances, initial?.startEntrance),
      directions: initial?.directions ?? {},
      quiz: initial?.quiz ?? [],
      // Every stop is a candidate, unvisitable ones too (flagged `unavailable`),
      // so they stay listed instead of disappearing on save.
      contents: initial?.contents ?? [],
    },
    validate: {
      title: (value) => (value.trim() ? null : t('Required')),
      contents: (value) =>
        value.length >= minStops
          ? null
          : t('A tour needs at least {{count}} stops', { count: minStops }),
      quiz: validateQuiz({
        incomplete: t('Every question needs its text, the correct answer and three wrong answers'),
        repeated: t('The four answers of a question must all be different'),
      }),
    },
  })

  // Not in the form values: a picked file can't go into the sessionStorage
  // draft, so the draft keeps it in memory (`draftCovers`).
  const [cover, setCover] = useState<CoverChange>(null)
  const clearDraft = useTourDraft(
    form,
    { value: cover, set: setCover },
    editorUrl,
    (id) => byId.has(id),
    museum.entrances,
  )
  const save = useSave(
    (values: TourValues) =>
      saveTour(values, {
        tourId,
        museumId: museum.id,
        visitCopyOf,
        stepFreeStops,
        cover,
        thumbnail,
        savedQuiz: initial?.quiz ?? [],
        keptQuestions,
      }),
    (saved) => {
      clearDraft()
      router.push(
        visitCopy ? tourStartPath(lng, museum.id, saved.id) : (`/${lng}/tour/${saved.id}` as Route),
      )
    },
  )

  useUnsavedWarning(!save.isSuccess && (form.isDirty() || cover !== null))

  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values), showFirstError)}>
      <Stack gap="md">
        {/* The page's h1 (the form is the whole page), at the h2 size it had. */}
        <Title order={1} size="h2">
          {heading}
        </Title>
        <Text c="dimmed" size="sm">
          {t('Museum: {{name}}', { name: museum.name })}
        </Text>
        {visitCopy && (
          <Alert color="blue">
            {t('You are editing your own copy for this visit: the original tour stays as it is.')}
          </Alert>
        )}
        <TextInput
          label={t('Title')}
          required
          maxLength={TITLE_MAX_LENGTH}
          {...form.getInputProps('title')}
        />
        <TextInput
          label={t('Short description')}
          maxLength={70}
          {...form.getInputProps('description')}
        />
        <CoverImageInput current={thumbnail} change={cover} onChange={setCover} />
        {/* A visit copy is always private (the server enforces it): no choice to offer. */}
        {!visitCopy && (
          <VisibilityInput
            kind="tour"
            value={form.values.visibility}
            onChange={(value) => form.setFieldValue('visibility', value)}
          />
        )}
        {/* Logistic directions: not a stop, not part of one (src/features/tour-navigation/lib/tour-logistics.ts). */}
        <Textarea
          label={t('Practical information')}
          description={t('Entrance, tickets, cloakroom: what visitors read before the first stop.')}
          maxLength={1000}
          {...form.getInputProps('logistics')}
        />
        <TourStopsEditor
          form={form}
          candidates={candidates}
          byId={byId}
          museum={{ id: museum.id, name: museum.name }}
          entrances={museum.entrances}
          returnTo={editorUrl}
        />

        <QuizEditor
          value={form.values.quiz}
          onChange={(quiz) => form.setFieldValue('quiz', quiz)}
          error={form.errors.quiz}
        />

        <Group justify="end">
          <Button
            variant="default"
            onClick={() => {
              // Cancel discards the draft (the BackButton above keeps it),
              // then leaves for `cancelHref`: a fixed in-app destination,
              // never a history step.
              clearDraft()
              router.push(cancelHref)
            }}
            disabled={save.isPending}
          >
            {t('Cancel')}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {/* A visit copy reads as editing (it came from "Edit"), even when it's created. */}
            {tourId || visitCopy ? t('Save') : t('Create tour')}
          </Button>
        </Group>
      </Stack>
    </form>
  )
}

/**
 * This editor's own URL (museum/from query kept, round-trip params
 * dropped): where the picker returns, and the draft's storage key.
 */
function useEditorUrl() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const editorQuery = new URLSearchParams(searchParams.toString())
  editorQuery.delete(DRAFT_PARAM)
  editorQuery.delete(ADD_PARAM)
  return editorQuery.size ? `${pathname}?${editorQuery}` : pathname
}

/**
 * The cover change of each unsaved draft, by draft key: the part of the draft
 * sessionStorage can't hold (a `File`). Memory is enough, because the editor,
 * the contents search and the content form are reached by client navigation;
 * a full reload on the way drops the chosen picture, the rest of the draft stays.
 */
const draftCovers = new Map<string, CoverChange>()

/**
 * The unsaved draft in sessionStorage (its cover in `draftCovers`) while the author browses or writes
 * contents elsewhere, restored (with the picked content appended) on the way
 * back. Returns the function that drops it once the tour is saved.
 */
function useTourDraft(
  form: UseFormReturnType<TourValues>,
  cover: { value: CoverChange; set: (change: CoverChange) => void },
  editorUrl: string,
  isCandidate: (id: string) => boolean,
  entrances: EntranceChoice[],
) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const draftKey = `tour-draft:${editorUrl}`
  // Back from the picker: restore the draft, append the picked content, then
  // drop the round-trip params so a reload doesn't add it again.
  // Once per arrival: the save effect below overwrites storage right after
  // this reads it, so a second run (React's dev double-invoke) must not
  // restore again.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || searchParams.get(DRAFT_PARAM) !== '1') return
    restored.current = true
    let draft: TourValues | null = null
    try {
      const stored = sessionStorage.getItem(draftKey)
      draft = stored ? (JSON.parse(stored) as TourValues) : null
    } catch {
      // Storage blocked (private mode): start from the saved tour instead.
    }
    // A draft saved before a field existed lacks it: the current values fill it in.
    const base = { ...form.getValues(), ...draft }
    const added = (searchParams.get(ADD_PARAM) ?? '').split(',').filter(isCandidate)
    const contents = [...new Set([...base.contents.filter(isCandidate), ...added])]
    // Added: no longer waiting in the contents search.
    const waiting = stopSelection.get(editorUrl).filter((id) => !added.includes(id))
    stopSelection.save(editorUrl, waiting.length > 0 ? waiting : null)
    // Like the stops, the start entrance must still be one the editor offers
    // (staff may have removed it meanwhile), or the author couldn't see it.
    const startEntrance = initialStartEntrance(entrances, base.startEntrance)
    form.setValues({ ...base, contents, startEntrance })
    cover.set(draftCovers.get(draftKey) ?? null)
    router.replace(editorUrl as Route, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep the draft while the author browses or writes contents elsewhere.
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(form.values))
    } catch {
      // Storage blocked: the round trip then keeps only the picked stop.
    }
  }, [draftKey, form.values])
  // Runs after the restore above has read it, like the values' effect.
  useEffect(() => {
    draftCovers.set(draftKey, cover.value)
  }, [draftKey, cover.value])
  return () => {
    draftCovers.delete(draftKey)
    stopSelection.save(editorUrl, null)
    try {
      sessionStorage.removeItem(draftKey)
    } catch {}
  }
}
