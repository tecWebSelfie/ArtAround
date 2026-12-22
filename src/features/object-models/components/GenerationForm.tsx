/**
 * Form that starts a 3D model generation (new object or existing one): the
 * fields and reference-image dropzone. Rendered only by `ObjectModelGeneration`,
 * which owns the flow; values shape in `lib/generation-values.ts`.
 */

import { showFirstError } from '@/lib/show-first-error'
import { type GenerationValues, type WorkKind } from '../lib/generation-values'
import { Button, Group, NumberInput, Radio, Stack, TextInput, Textarea } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { type UseFormReturnType } from '@mantine/form'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './object-catalog.module.css'
import {
  useWikidataMatch,
  useWorkPreview,
  WikidataMatchField,
} from '@/features/subjects/components/WikidataMatchField'

// The form that starts a model generation (new object or existing one),
// split from `ObjectModelGeneration` to keep that file about the flow.

/** The owner's own description and reference images for the generation. */
function SteeringFields({
  prompt,
  references,
  disabled,
  onDrop,
  onReject,
}: {
  prompt: ReactNode
  references: { file: File; requestId: string }[]
  disabled: boolean
  onDrop: (files: File[]) => void
  onReject: () => void
}) {
  const { t } = useTranslation('map-editor')
  return (
    <>
      {prompt}
      <Dropzone
        aria-label={t('Reference images (optional)')}
        accept={['image/png', 'image/jpeg', 'image/webp']}
        maxSize={5 * 1024 * 1024}
        maxFiles={8}
        disabled={disabled}
        onDrop={onDrop}
        onReject={onReject}
      >
        <p>{t('Drop reference images here or click to choose files')}</p>
      </Dropzone>
      {references.length > 0 ? (
        <ul>
          {references.map(({ file, requestId }) => (
            <li key={requestId}>{file.name}</li>
          ))}
        </ul>
      ) : null}
      <p className={styles.hint}>{t('PNG, JPEG or WebP. Up to 8 images, 5 MB each.')}</p>
    </>
  )
}

/**
 * What a new object is, and for a flat work its size: its model is then its
 * photo (or a blank canvas) at that size, hung on a wall.
 */
function WorkKindField({
  idPrefix,
  form,
  onChange,
}: {
  idPrefix: string
  form: UseFormReturnType<GenerationValues>
  onChange: () => void
}) {
  const { t } = useTranslation('map-editor')
  const kind = form.values.kind
  return (
    <>
      <Radio.Group
        id={`${idPrefix}-kind`}
        label={t('What is it?')}
        value={kind}
        onChange={(value) => {
          form.setFieldValue('kind', value as WorkKind)
          onChange()
        }}
      >
        <Stack gap="sm" mt="xs">
          <Radio
            value="object"
            label={t('An object or a sculpture')}
            description={t('Its 3D model is generated from your description and pictures.')}
          />
          <Radio
            value="framed"
            label={t('A painting, drawing or print')}
            description={t('Built from its photo, in a frame, to hang on a wall.')}
          />
          <Radio
            value="bare"
            label={t('A fresco, tapestry or mosaic')}
            description={t('Built from its photo, without a frame, to hang on a wall.')}
          />
        </Stack>
      </Radio.Group>
      {kind !== 'object' ? (
        <Stack gap={6}>
          <Group grow align="flex-start">
            <NumberInput
              id={`${idPrefix}-height`}
              label={t('Height')}
              suffix=" cm"
              min={1}
              max={5000}
              allowNegative={false}
              hideControls
              {...form.getInputProps('height')}
            />
            <NumberInput
              id={`${idPrefix}-width`}
              label={t('Width')}
              suffix=" cm"
              min={1}
              max={5000}
              allowNegative={false}
              hideControls
              {...form.getInputProps('width')}
            />
          </Group>
          <p className={styles.hint}>
            {t(
              'Without the frame. If you leave them empty, it hangs 80 cm high, in its photo’s proportions.',
            )}
          </p>
        </Stack>
      ) : null}
    </>
  )
}

/**
 * A flat work's photo, which becomes the object's picture and its model.
 * Optional: without one, a blank canvas hangs until a photo is added.
 */
function PhotoField({
  photo,
  disabled,
  onDrop,
  onReject,
}: {
  photo: File | undefined
  disabled: boolean
  onDrop: (files: File[]) => void
  onReject: () => void
}) {
  const { t } = useTranslation('map-editor')
  return (
    <>
      <Dropzone
        aria-label={t('Photo of the work (optional)')}
        accept={['image/png', 'image/jpeg', 'image/webp']}
        maxSize={10 * 1024 * 1024}
        maxFiles={1}
        disabled={disabled}
        onDrop={onDrop}
        onReject={onReject}
      >
        <p>{photo ? photo.name : t('Drop a photo of the work here or click to choose one')}</p>
      </Dropzone>
      <p className={styles.hint}>
        {t(
          'Without a photo, a blank canvas hangs in its place; add a photo later and it becomes the work.',
        )}
      </p>
    </>
  )
}

/**
 * The description and pictures a generation takes: a flat work's optional
 * description and photo, the owner's own description and reference images,
 * or for anyone else a note that the model comes from the object's data.
 */
function PromptFields({
  idPrefix,
  form,
  kind,
  canSteer,
  references,
  onReferences,
}: {
  idPrefix: string
  form: UseFormReturnType<GenerationValues>
  kind: WorkKind
  canSteer: boolean
  references: { file: File; requestId: string }[]
  onReferences: (files: File[]) => void
}) {
  const { t } = useTranslation('map-editor')
  if (kind !== 'object') {
    return (
      <>
        <Textarea
          id={`${idPrefix}-prompt`}
          label={t('Description (optional)')}
          maxLength={500}
          {...form.getInputProps('prompt')}
        />
        <PhotoField
          photo={references[0]?.file}
          disabled={form.submitting}
          onDrop={onReferences}
          onReject={() =>
            form.setFieldError('prompt', t('Choose one image, no larger than 10 MB.'))
          }
        />
      </>
    )
  }
  if (!canSteer) {
    return (
      <p className={styles.hint}>
        {t(
          "The model will be generated from the object's name, description and image. Only the object's owner can describe it differently.",
        )}
      </p>
    )
  }
  return (
    <SteeringFields
      prompt={
        <Textarea
          id={`${idPrefix}-prompt`}
          label={t('Describe the object')}
          required
          maxLength={8000}
          {...form.getInputProps('prompt')}
        />
      }
      references={references}
      disabled={form.submitting}
      onDrop={onReferences}
      onReject={() =>
        form.setFieldError('prompt', t('Choose up to 8 images, each no larger than 5 MB.'))
      }
    />
  )
}

export function GenerationForm({
  idPrefix,
  existingName,
  canSteer,
  form,
  onSubmit,
  references,
  onReferences,
  busy,
  onCancel,
  wikidataId,
  markedFlat,
}: {
  idPrefix: string
  /** The object's name, or null for a new object (its title is asked). */
  existingName: string | null
  canSteer: boolean
  form: UseFormReturnType<GenerationValues>
  onSubmit: (values: GenerationValues, wikidataId: string) => Promise<void>
  references: { file: File; requestId: string }[]
  onReferences: (files: File[]) => void
  busy: boolean
  /** Back to the saved model, when this form replaces it. */
  onCancel?: () => void
  /** The existing object's Wikidata item ('' for none, or a new object). */
  wikidataId: string
  /** Its curator marked the existing object a painting or other flat work. */
  markedFlat: boolean
}) {
  const { t } = useTranslation('map-editor')
  const work = useWikidataMatch(existingName === null ? form.values.name : '')
  // A flat work (a painting…), as Wikidata or its curator says, is built
  // from its picture straight away: no preview to review
  // (src/features/object-models/lib/flat-artwork.ts).
  const preview = useWorkPreview(existingName === null ? work.id : wikidataId)
  // Wikidata already says what the chosen work is: the kind isn't asked.
  const askKind = existingName === null && !preview.data?.flat
  const kind = askKind ? form.values.kind : 'object'
  const flat = markedFlat || preview.data?.flat || kind !== 'object'
  useEffect(() => {
    if (!askKind && form.values.kind !== 'object') form.setFieldValue('kind', 'object')
  }, [askKind, form])
  return (
    <details open>
      <summary>{existingName === null ? t('Create a new object') : t('Generate a model')}</summary>
      <form
        className={styles.form}
        onSubmit={(event) =>
          form.onSubmit((values) => onSubmit(values, work.id), showFirstError)(event)
        }
      >
        {existingName === null ? (
          <>
            <TextInput
              id={`${idPrefix}-name`}
              label={t('Object title')}
              required
              maxLength={200}
              {...form.getInputProps('name')}
            />
            <WikidataMatchField match={work} />
            {askKind ? (
              <WorkKindField idPrefix={idPrefix} form={form} onChange={() => onReferences([])} />
            ) : null}
          </>
        ) : (
          <strong>{existingName}</strong>
        )}
        <PromptFields
          idPrefix={idPrefix}
          form={form}
          kind={kind}
          canSteer={canSteer}
          references={references}
          onReferences={onReferences}
        />
        <div className={styles.actions}>
          <Button loading={busy} type="submit">
            {flat ? t('Create the model') : t('Generate preview')}
          </Button>
          {onCancel ? (
            <Button variant="default" onClick={onCancel} type="button">
              {t('Keep the current model')}
            </Button>
          ) : null}
        </div>
      </form>
    </details>
  )
}
