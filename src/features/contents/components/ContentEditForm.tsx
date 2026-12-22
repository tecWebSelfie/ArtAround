'use client'

import { showFirstError } from '@/lib/show-first-error'
import { payloadSdk } from '@/payload-sdk'
import { Skeleton, Stack, Text } from '@mantine/core'
import { useForm } from '@mantine/form'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { loadContentSource, type ContentSource } from '@/features/contents/actions'
import { saveCover, type CoverChange } from '@/features/editing/components/CoverImageInput'
import { useEditableSection } from '@/features/editing/components/EditableSection'
import { FormActions } from '@/features/editing/components/FormActions'
import { SOURCE_LOCALE, useSave, useUnsavedWarning } from '@/features/editing/lib/saving'
import { ContentFields, contentFieldValidators, type ContentFormValues } from './ContentFields'

/**
 * The content page's editor, author only (`contents.update`): the section's
 * Edit button swaps the title and text for this form, so metadata and the
 * body are edited in one place, where they are read.
 *
 * The page shows the visitor's (possibly translated) text, while the editor
 * works on the source-locale original as HTML. It is fetched only when the
 * form opens (the `loadContentSource` Server Function), so readers and authors
 * who never press Edit pay nothing for it.
 */
export function ContentEditForm({
  id,
  author,
}: {
  id: string
  /** The signed-in author (editing is author-only): their avatar stands for the rights holder. */
  author: { name: string; avatarUrl?: string | null }
}) {
  const { t } = useTranslation('editing')
  const source = useQuery({
    queryKey: ['content-source', id],
    queryFn: () => loadContentSource(id),
    // Always the stored text: another tab or a translation run may have changed it.
    gcTime: 0,
    // ...but once per opening: the form tells the author's changes by comparing
    // with it, so a re-read on coming back to the tab would pass another tab's
    // change off as theirs, and one while signed out would drop their text.
    staleTime: Infinity,
  })

  if (source.isPending) return <Skeleton h={420} radius="sm" />
  if (!source.data) {
    return (
      <Text c="red" size="sm" role="alert">
        {t('Could not load the text')}
      </Text>
    )
  }
  return <LoadedForm id={id} source={source.data} author={author} />
}

/** Mounted once the source is in, so `useForm` starts from it. */
function LoadedForm({
  id,
  source,
  author,
}: {
  id: string
  source: ContentSource
  author: { name: string; avatarUrl?: string | null }
}) {
  const { t } = useTranslation('editing')
  const { close } = useEditableSection()
  const form = useForm<ContentFormValues>({
    initialValues: {
      title: source.title,
      difficulty: source.difficulty,
      visibility: source.visibility,
      license: source.license,
      rightsMuseum: source.rightsMuseum,
      price: source.price,
      bodyHTML: source.bodyHTML,
      object: null,
      // Declared when the content was created; not asked again on edits.
      rightsDeclared: true,
    },
    validate: contentFieldValidators(t),
  })
  const [cover, setCover] = useState<CoverChange>(null)
  const save = useSave(
    async ({
      bodyHTML,
      object: _object,
      rightsDeclared: _declared,
      ...values
    }: ContentFormValues) => {
      const title = values.title.trim()
      const coverId = cover && (await saveCover(cover, source.cover, 'contentImages', title))
      // Send only what the user changed against the loaded source: a tab opened
      // before another one (or a translation run) changed a field, e.g. made
      // the content private, must not write its stale snapshot of that field back.
      const changed = Object.fromEntries(
        Object.entries(values).filter(
          ([key, value]) => key !== 'title' && value !== source[key as keyof ContentSource],
        ),
      )
      return payloadSdk.update({
        collection: 'contents',
        id,
        locale: SOURCE_LOCALE,
        data: {
          ...changed,
          ...(title !== source.title && { title }),
          // Only a changed body goes back through the HTML → Lexical
          // conversion, so a metadata-only save never rewrites the text.
          ...(bodyHTML !== source.bodyHTML && { bodyHTML }),
          // The cover is the first picture: a new one takes its place, a removed
          // one leaves the others, which are kept as they are.
          ...(cover && {
            images: coverId ? [coverId, ...source.otherImages] : source.otherImages,
          }),
        },
      })
    },
    close,
  )

  useUnsavedWarning(!save.isSuccess && (form.isDirty() || cover !== null))

  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values), showFirstError)}>
      <Stack gap="sm">
        <ContentFields
          form={form}
          author={author}
          cover={{ current: source.cover, change: cover, onChange: setCover }}
        />
        <FormActions saving={save.isPending} />
      </Stack>
    </form>
  )
}
