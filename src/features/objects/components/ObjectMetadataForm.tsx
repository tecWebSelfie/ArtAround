'use client'

/**
 * Objects: edit form for an object's name, photo, description, Wikidata id and
 * inventory number, shown on the object page to whoever may update it
 * (`objects.update`). Rendered inside `EditableSection`; save helpers in `features/editing`.
 */

import { showFirstError } from '@/lib/show-first-error'
import { WORK_NAME_MAX_LENGTH } from '@/lib/text-limits'
import { payloadSdk } from '@/payload-sdk'
import type { Object as MuseumObject } from '@/payload-types'
import { Stack, TextInput, Textarea } from '@mantine/core'
import { useForm } from '@mantine/form'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CoverImageInput,
  saveCover,
  type CoverChange,
  type CurrentImage,
} from '@/features/editing/components/CoverImageInput'
import { useEditableSection } from '@/features/editing/components/EditableSection'
import { FormActions } from '@/features/editing/components/FormActions'
import { WikidataInput } from '@/features/subjects/components/WikidataInput'
import { WIKIDATA_ID } from '@/features/subjects/lib/wikidata'
import { SOURCE_LOCALE, useSave } from '@/features/editing/lib/saving'

/**
 * Object name, photo, description and identifiers, owner only
 * (`objects.update`). Values are the source-locale text; translations refresh
 * lazily after the save. A new photo is uploaded on save (`saveCover`), named
 * after the object. The Wikidata id is the work's universal identifier; the
 * inventory number is the museum's own.
 */
export function ObjectMetadataForm({
  object,
  thumbnail,
}: {
  object: Pick<MuseumObject, 'id' | 'name' | 'description' | 'wikidataId' | 'inventoryNumber'>
  /** The stored photo, for the preview and to keep it when unchanged. */
  thumbnail: CurrentImage | null
}) {
  const { t } = useTranslation('editing')
  const { close } = useEditableSection()
  const form = useForm({
    initialValues: {
      name: object.name,
      description: object.description ?? '',
      wikidataId: object.wikidataId ?? '',
      inventoryNumber: object.inventoryNumber ?? '',
    },
    validate: {
      name: (value) => (value.trim() ? null : t('Required')),
      wikidataId: (value) =>
        !value.trim() || WIKIDATA_ID.test(value.trim()) ? null : t('Choose an item from the list'),
    },
  })
  const [cover, setCover] = useState<CoverChange>(null)
  const save = useSave(async (values: typeof form.values) => {
    const name = values.name.trim()
    return payloadSdk.update({
      collection: 'objects',
      id: object.id,
      locale: SOURCE_LOCALE,
      data: {
        name,
        description: values.description,
        wikidataId: values.wikidataId.trim() || null,
        inventoryNumber: values.inventoryNumber.trim() || null,
        thumbnail: await saveCover(cover, thumbnail, 'objectsThumbnails', name),
      },
    })
  }, close)

  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values), showFirstError)}>
      <Stack gap="sm">
        <TextInput
          label={t('Name')}
          required
          maxLength={WORK_NAME_MAX_LENGTH}
          {...form.getInputProps('name')}
        />
        <CoverImageInput current={thumbnail} change={cover} onChange={setCover} />
        <Textarea label={t('Description')} maxLength={500} {...form.getInputProps('description')} />
        <WikidataInput
          value={form.values.wikidataId}
          onChange={(value) => form.setFieldValue('wikidataId', value)}
          error={form.errors.wikidataId}
        />
        <TextInput
          label={t('Inventory number')}
          maxLength={60}
          {...form.getInputProps('inventoryNumber')}
        />
        <FormActions saving={save.isPending} />
      </Stack>
    </form>
  )
}
