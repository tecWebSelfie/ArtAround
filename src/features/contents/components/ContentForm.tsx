'use client'

import { showFirstError } from '@/lib/show-first-error'
import { payloadSdk } from '@/payload-sdk'
import { Button, Group, Input, SegmentedControl, Stack, Title } from '@mantine/core'
import { useForm } from '@mantine/form'
import type { Route } from 'next'
import { useParams } from 'next/navigation'
import type { RequiredDataFromCollectionSlug } from 'payload'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { backToTourHref } from '@/features/tours/lib/tour-picker'
import { saveCover, type CoverChange } from '@/features/editing/components/CoverImageInput'
import { ObjectPicker, SubjectPicker } from '@/features/editing/components/ObjectPicker'
import { SOURCE_LOCALE, useSave, useUnsavedWarning } from '@/features/editing/lib/saving'
import {
  ContentFields,
  contentFieldValidators,
  NEW_CONTENT_RIGHTS,
  type ContentFormValues,
} from './ContentFields'
import { useProgressRouter } from '@/hooks/use-progress-router'

/**
 * New content editor (`/content/new`). Existing contents are edited inline on
 * their page (`ContentEditForm`), with the same fields (`ContentFields`).
 *
 * New contents are written about an object, or about a subject (an artist,
 * a movement or style, an event: the course specification's "associated
 * contents"). The create call passes `attachToObject` or `attachToSubject`,
 * and the server links the content in `objects.contents` or
 * `subjects.contents` without the author needing rights on either. A tour
 * stop is always about an object: the map needs a place to go. The body is
 * sent as HTML (`bodyHTML`) and converted to Lexical server-side.
 */
export function ContentForm({
  initialTitle = '',
  initialObject,
  initialSubject,
  museum,
  returnTo,
  cancelHref,
  author,
}: {
  /** The text the author searched for in the tour editor (`newStopHref`). */
  initialTitle?: string
  initialObject?: { id: string; name: string } | null
  /** Preselected subject (`?subject=`, from a subject page's "Write about it"). */
  initialSubject?: { id: string; name: string } | null
  /** Writing a tour stop: only this museum's objects can be chosen. */
  museum?: { name: string; objectIds: string[] } | null
  /** Writing a tour stop: the tour editor to return to (`backToTourHref`). */
  returnTo?: string | null
  /**
   * Where Cancel leaves: the page's own BackButton destination — in the
   * tour flow the editor with its draft restored (`backToTourHref`, so the
   * author's unsaved stops survive), else the work, the subject, or the
   * navigator. A push, not `router.back()`: on a deep link the history
   * starts outside the app, and reaching the editor without `?draft=1`
   * would let its mount effect overwrite the stored draft.
   */
  cancelHref: Route
  /** The signed-in author, shown by the rights-holder field. */
  author: { name: string; avatarUrl?: string | null }
}) {
  const { t } = useTranslation('editing')
  const router = useProgressRouter()
  const { lng } = useParams<{ lng: string }>()
  // What the content is about. Outside the form values, which `ContentFields`
  // shares with the edit form; checked on submit instead.
  // Names the about choice: a wrapper's <label for> can't point at a radio group.
  const aboutId = useId()
  const [about, setAbout] = useState<'object' | 'subject'>(
    initialSubject && !returnTo ? 'subject' : 'object',
  )
  const [subject, setSubject] = useState<string | null>(initialSubject?.id ?? null)
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const form = useForm<ContentFormValues>({
    initialValues: {
      title: initialTitle,
      difficulty: 'easy',
      ...NEW_CONTENT_RIGHTS,
      price: null,
      bodyHTML: '',
      object: initialObject?.id ?? null,
    },
    validate: {
      ...contentFieldValidators(t),
      // Third-party texts aren't accepted: the author declares the text is theirs.
      rightsDeclared: (value) => (value ? null : t('Declare that the text is yours to publish it')),
    },
  })

  const [cover, setCover] = useState<CoverChange>(null)
  const save = useSave(
    async ({ object, rightsDeclared, ...values }: ContentFormValues) => {
      const title = values.title.trim()
      const coverId = await saveCover(cover, null, 'contentImages', title)
      return payloadSdk.create({
        collection: 'contents',
        locale: SOURCE_LOCALE,
        // `body` is required by the generated type but is produced on the
        // server from `bodyHTML` (see src/fields/richTextHtml.ts).
        data: {
          ...values,
          title,
          images: coverId ? [coverId] : [],
          attachToObject: about === 'object' ? object : null,
          attachToSubject: about === 'subject' ? subject : null,
          // The server stamps its own time; this only says the box was ticked.
          rightsDeclaredAt: rightsDeclared ? new Date().toISOString() : null,
        } as RequiredDataFromCollectionSlug<'contents'>,
      })
    },
    // A new tour stop goes straight back into the tour being edited.
    (saved) =>
      router.push(
        (returnTo ? backToTourHref(returnTo, [saved.id]) : `/${lng}/content/${saved.id}`) as Route,
      ),
  )

  useUnsavedWarning(!save.isSuccess && (form.isDirty() || cover !== null))

  return (
    <form
      onSubmit={form.onSubmit((values, event) => {
        const missing =
          about === 'object'
            ? !values.object && t('Choose the object')
            : !subject && t('Choose the subject')
        if (!missing) return save.mutate(values)
        if (about === 'object') form.setFieldError('object', missing)
        else setSubjectError(missing)
        showFirstError(null, values, event)
      }, showFirstError)}
    >
      <Stack gap="md">
        {/* The page's h1 (the form is the whole page), at the h2 size it had. */}
        <Title order={1} size="h2">
          {t('New content')}
        </Title>
        {/* A tour stop needs a work on the map: no choice in the tour flow.
            Labelled like `VisibilityInput`, the other choice of this form. */}
        {!returnTo && (
          <Input.Wrapper id={aboutId} label={t('What is it about?')} labelElement="div">
            {/* Its own row under the label: the control is inline-flex. */}
            <SegmentedControl
              aria-labelledby={`${aboutId}-label`}
              mt={4}
              className="flex w-fit"
              value={about}
              onChange={(value) => setAbout(value as 'object' | 'subject')}
              data={[
                { value: 'object', label: t('A work') },
                { value: 'subject', label: t('An artist, style or event') },
              ]}
            />
          </Input.Wrapper>
        )}
        {about === 'object' ? (
          <ObjectPicker
            value={form.values.object}
            initial={initialObject}
            museum={museum}
            onChange={(id) => form.setFieldValue('object', id)}
            error={form.errors.object as string | undefined}
          />
        ) : (
          <SubjectPicker
            value={subject}
            initial={initialSubject}
            onChange={(id) => {
              setSubject(id)
              setSubjectError(null)
            }}
            error={subjectError ?? undefined}
          />
        )}
        <ContentFields
          form={form}
          cover={{ change: cover, onChange: setCover }}
          author={author}
          isNew
        />
        <Group justify="end">
          {/* Cancel pushes to `cancelHref` (the page's parent, never a history
              step): back could exit the app on a deep link, or reach the tour
              editor without `?draft=1` and overwrite its draft. */}
          <Button
            variant="default"
            onClick={() => router.push(cancelHref)}
            disabled={save.isPending}
          >
            {t('Cancel')}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t('Publish')}
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
