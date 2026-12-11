'use client'

import {
  createObjectOptions,
  mintOperationOptions,
  modelGenerationMutationOptions,
  modelGenerationOptions,
  modelObjectOptions,
  uploadModelReference,
} from '@/features/object-models/lib/model-generation-client'
import { modelErrorMessage } from '../lib/model-error'
import { canSteerObject, type EditorViewer } from '@/features/map-editor/lib/editor-viewer'
import { objectAsset } from '@/features/object-models/lib/object-assets'
import {
  zGenerateModelBody,
  zReviseOperationBody,
} from '@/features/object-models/mint/client/zod.gen'
import { isFinalModelJob, type ObjectModelJob } from '@/features/object-models/lib/model-generation'
import type { Object as MuseumObject } from '@/payload-types'
import type { AssetInput } from '@pascal-app/core'
import { payloadSdk } from '@/payload-sdk'
import { useForm, type UseFormReturnType } from '@mantine/form'
import { Button, Group, NumberInput, Radio, Stack, TextInput, Textarea } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './object-catalog.module.css'
import {
  useWikidataMatch,
  useWorkPreview,
  WikidataMatchField,
} from '@/features/subjects/components/WikidataMatchField'
import { CurrentModel, ReadyModel } from './SavedModel'
import { GenerationStatus, PreviewReview } from './GenerationSteps'

/** A size the curator typed, in cm, or nothing. */
function centimetres(key: 'height' | 'width', value: number | string) {
  return typeof value === 'number' && value > 0 ? { [key]: value } : {}
}

/** One reference image is the model's main view; several are its sources. */
function referenceGuidance(urls: string[]) {
  if (urls.length === 1) return { imageUrl: urls[0] }
  return urls.length > 1 ? { sourceImages: urls } : {}
}

/**
 * Where the observed job stands, and its Mint preview once ready to review
 * (the preview image comes from the live operation, else the job's output).
 */
function useJobState(job: ObjectModelJob | null | undefined) {
  const pending = Boolean(job && !job.completedAt && !job.hasError)
  const previewReady = Boolean(
    job?.completedAt && !job.hasError && job.workflowSlug === 'interactiveObjectModel',
  )
  const finished = Boolean(job?.completedAt && !job.hasError && isFinalModelJob(job))
  const previewTask = job?.taskStatus.pollMintModelOperation?.['wait-preview']?.output
  const operation = useQuery(
    mintOperationOptions(previewReady ? (previewTask?.mintOperationId ?? '') : ''),
  )
  const assets = operation.data?.assets ?? previewTask?.operation.assets
  const previewImage = assets?.previewImageUrl ?? assets?.thumbnailUrl
  return { job, pending, previewReady, finished, operation, previewImage }
}

/**
 * The generation's state and actions: the object (created on first submit),
 * the job the endpoint queued, its Mint preview, the form, and the two
 * actions (start a preview; approve or revise it).
 */
function useModelGeneration({
  object,
  viewer,
  regenerate: startRegenerating = false,
}: {
  object?: MuseumObject
  viewer: EditorViewer
  regenerate?: boolean
}) {
  const { t } = useTranslation('map-editor')
  const client = useQueryClient()
  const [objectId, setObjectId] = useState(object?.id ?? '')
  const [jobId, setJobId] = useState<string>()
  const [references, setReferences] = useState<Array<{ file: File; requestId: string }>>([])
  // The owner asked to replace the saved model: the form shows again.
  const [regenerating, setRegenerating] = useState(startRegenerating)
  const submissionId = useRef(crypto.randomUUID())
  const revisionId = useRef(crypto.randomUUID())
  const create = useMutation(createObjectOptions(client))
  const command = useMutation(modelGenerationMutationOptions(client))
  const currentObject = useQuery(modelObjectOptions(objectId))
  const generation = useQuery(modelGenerationOptions(objectId, client, jobId))
  const { job, pending, previewReady, finished, operation, previewImage } = useJobState(
    generation.data,
  )
  const savedObject = currentObject.data ?? object
  // A brand-new object is created by (hence owned by) the viewer.
  const canSteer = !objectId || canSteerObject(viewer, savedObject?.createdBy)
  const asset = savedObject ? objectAsset(savedObject) : null
  const form = useForm({
    initialValues: {
      name: object?.name ?? '',
      prompt: object?.description ?? object?.name ?? '',
      feedback: '',
      kind: 'object' as WorkKind,
      height: '' as number | string,
      width: '' as number | string,
    },
    onValuesChange: () => {
      submissionId.current = crypto.randomUUID()
      revisionId.current = crypto.randomUUID()
    },
    validate: {
      name: (name) => (!objectId && !name.trim() ? t('Enter an object title') : null),
      prompt: (prompt, values) => {
        // Non-owners send no prompt: the server derives it from the object.
        // A flat work is built from its photo: its description is optional.
        if (!canSteer || values.kind !== 'object') return null
        const parsed = zGenerateModelBody.safeParse({ prompt })
        return parsed.success ? null : parsed.error.issues[0]?.message
      },
    },
  })

  // New reference images make a new request (a new id for the endpoint's dedupe).
  const chooseReferences = (files: File[]) => {
    setReferences(files.map((file) => ({ file, requestId: crypto.randomUUID() })))
    submissionId.current = crypto.randomUUID()
  }

  // `wikidataId`: a new object's item, from `WikidataMatchField`.
  async function submit(values: typeof form.values, wikidataId = '') {
    // A new flat work: its one image is its photo (the object's thumbnail),
    // not a Mint reference; Mint gets nothing.
    const flat = values.kind !== 'object'
    try {
      const photo = !objectId && flat ? references[0]?.file : undefined
      const thumbnail = photo
        ? (
            await payloadSdk.create({
              collection: 'objectsThumbnails',
              file: photo,
              data: { alt: values.name.trim() },
            })
          ).id
        : undefined
      const created = objectId
        ? null
        : await create.mutateAsync({
            name: values.name.trim(),
            description: values.prompt.slice(0, 500),
            ...(wikidataId ? { wikidataId } : {}),
            ...(flat && {
              flatWork: {
                surface: values.kind as Exclude<WorkKind, 'object'>,
                ...centimetres('height', values.height),
                ...centimetres('width', values.width),
              },
            }),
            ...(thumbnail && { thumbnail: String(thumbnail) }),
          })
      const targetId = objectId || created!.id
      if (created) {
        setObjectId(created.id)
        client.setQueryData(['model-object', created.id], created)
      }
      const urls =
        canSteer && !flat
          ? await Promise.all(
              references.map(({ file, requestId }) => uploadModelReference(file, requestId)),
            )
          : []
      const guidance = referenceGuidance(urls)
      const queued = await command.mutateAsync({
        objectId: targetId,
        command: {
          action: 'start',
          requestId: submissionId.current,
          generation:
            canSteer && !flat
              ? zGenerateModelBody.parse({ prompt: values.prompt, ...guidance })
              : undefined,
        },
      })
      setJobId(String(queued.id))
      setRegenerating(false)
    } catch (error) {
      form.setFieldError('prompt', modelErrorMessage(t, error))
    }
  }

  async function review(action: 'approve' | 'revise') {
    if (!job) return
    try {
      // The preview job itself, or the one a finalize job was started from.
      let previewJobId = ''
      if (job.workflowSlug === 'interactiveObjectModel') previewJobId = String(job.id)
      else if ('previewJobId' in job.input) previewJobId = String(job.input.previewJobId)
      const next = await command.mutateAsync({
        objectId,
        command:
          action === 'approve'
            ? { action, previewJobId, requestId: revisionId.current }
            : {
                action,
                previewJobId,
                requestId: revisionId.current,
                revision: zReviseOperationBody.parse({ feedback: form.values.feedback }),
              },
      })
      setJobId(String(next.id))
      revisionId.current = crypto.randomUUID()
      form.setFieldValue('feedback', '')
    } catch (error) {
      form.setFieldError('feedback', modelErrorMessage(t, error))
    }
  }

  const view = generationView({
    asset,
    job,
    pending,
    previewReady,
    finished,
    regenerating,
    commandPending: command.isPending,
    existingName: objectId ? (currentObject.data?.name ?? object?.name ?? '') : null,
    // Only those who manage the object replace its model, and never one
    // uploaded by hand (the server refuses both too).
    canRegenerate: Boolean(canSteer && asset && !uploadedModel(savedObject)),
  })

  return {
    view,
    replacing: view.replacing,
    objectId,
    generation,
    job,
    pending,
    previewReady,
    operation,
    previewImage,
    canSteer,
    form,
    command,
    references,
    chooseReferences,
    submit,
    review,
    startRegeneration: () => setRegenerating(true),
    cancelRegeneration: () => setRegenerating(false),
  }
}

/**
 * Which part of the flow shows: the saved model, the preview to review, a
 * retry for a failed save, or the form that starts a generation.
 */
function generationView({
  asset,
  job,
  pending,
  previewReady,
  finished,
  regenerating,
  commandPending,
  existingName,
  canRegenerate,
}: {
  asset: AssetInput | null
  job: { hasError?: boolean | null; workflowSlug?: string | null } | null | undefined
  pending: boolean
  previewReady: boolean
  finished: boolean
  regenerating: boolean
  commandPending: boolean
  existingName: string | null
  canRegenerate: boolean
}) {
  const finalizing = job?.workflowSlug === 'finalizeObjectModel'
  // A new model is on its way for an object that has one: the saved model
  // stays in place (and on the map) until the new one is approved, so it
  // shows only as "Current model", without actions, beside the form or the
  // preview. Derived from the job, so reopening the window mid-review shows
  // the same thing.
  const replacing = Boolean(asset) && (regenerating || pending || previewReady)
  return {
    replacing,
    asset: asset && !replacing ? asset : null,
    current: replacing ? asset : null,
    savingModel: finished && !asset,
    retrySave: Boolean(job?.hasError && finalizing),
    // A failed or finished earlier job doesn't block a regeneration.
    form:
      (!asset && !pending && !previewReady && !finalizing) ||
      (regenerating && !pending && !previewReady && !commandPending),
    existingName,
    canRegenerate,
  }
}

/** Whether the object's model was uploaded by hand (it is never regenerated). */
function uploadedModel(object: MuseumObject | undefined) {
  return typeof object?.model === 'object' && Boolean(object.model?.userGenerated)
}

/**
 * The UI observes Payload jobs; server workflows own all generation and saving.
 *
 * Anyone may generate a missing model, but only the object's owner steers it
 * (prompt, reference images, revision feedback). For everyone else the form
 * offers a plain "generate from the object's data" action; the endpoint
 * enforces the same rule (`src/endpoints/objectModelGeneration.ts`).
 */
export function ObjectModelGeneration({
  object,
  onPosition,
  viewer,
  regenerate,
}: {
  object?: MuseumObject
  /** Puts the saved model in hand (the map editor); omitted elsewhere. */
  onPosition?: (asset: AssetInput) => void
  viewer: EditorViewer
  /** Opens on the form that replaces the saved model ("Regenerate" entry points). */
  regenerate?: boolean
}) {
  const id = useId()
  const { t } = useTranslation('map-editor')
  const {
    view,
    replacing,
    objectId,
    generation,
    job,
    pending,
    previewReady,
    operation,
    previewImage,
    canSteer,
    form,
    command,
    references,
    chooseReferences,
    submit,
    review,
    startRegeneration,
    cancelRegeneration,
  } = useModelGeneration({ object, viewer, regenerate })
  return (
    <div className={styles.form}>
      <GenerationStatus
        loading={generation.isLoading && Boolean(objectId)}
        failed={generation.isError}
        onRetry={() => generation.refetch()}
        job={job}
        pending={pending}
      />

      {view.asset && (
        <ReadyModel
          asset={view.asset}
          onPosition={onPosition}
          onRegenerate={view.canRegenerate ? startRegeneration : undefined}
        />
      )}

      {view.current && <CurrentModel asset={view.current} />}

      {previewReady ? (
        <PreviewReview
          replacing={replacing}
          image={previewImage}
          imageFailed={operation.isError}
          feedback={
            canSteer ? (
              <Textarea
                id={`${id}-feedback`}
                label={t('What would you like to change?')}
                maxLength={2000}
                {...form.getInputProps('feedback')}
              />
            ) : null
          }
          busy={command.isPending}
          onApprove={() => review('approve')}
          onRevise={canSteer ? () => review('revise') : undefined}
          canRevise={Boolean(form.values.feedback.trim())}
        />
      ) : null}

      {view.savingModel && <p role="status">{t('Loading saved model…')}</p>}
      {view.retrySave ? (
        <Button
          variant="default"
          loading={command.isPending}
          onClick={() => review('approve')}
          type="button"
        >
          {t('Retry saving model')}
        </Button>
      ) : null}
      {view.form ? (
        <GenerationForm
          idPrefix={id}
          existingName={view.existingName}
          wikidataId={object?.wikidataId ?? ''}
          markedFlat={Boolean(object?.flatWork?.surface)}
          canSteer={canSteer}
          form={form}
          onSubmit={submit}
          references={references}
          onReferences={chooseReferences}
          busy={form.submitting || command.isPending}
          onCancel={view.canRegenerate ? cancelRegeneration : undefined}
        />
      ) : null}
      {Object.entries({
        prompt: form.errors.prompt,
        feedback: form.errors.feedback,
        command: command.error && modelErrorMessage(t, command.error),
      }).map(([slot, message]) =>
        message ? (
          <p key={slot} className={styles.error} role="alert">
            {message}
          </p>
        ) : null,
      )}
    </div>
  )
}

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
 * What a new object is: a solid object, modelled by Mint, or a flat work
 * (`flatWork.surface`), built from its photo and hung on a wall.
 */
type WorkKind = 'object' | 'framed' | 'bare'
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

type GenerationValues = {
  name: string
  prompt: string
  feedback: string
  kind: WorkKind
  /** A flat work's size in cm, without the frame ('' when unknown). */
  height: number | string
  width: number | string
}

/**
 * Starts a generation: a new object's title (or the existing object's name),
 * then the owner's description and reference images, or for anyone else a
 * note that the model comes from the object's own data.
 */
function GenerationForm({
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
        onSubmit={(event) => form.onSubmit((values) => onSubmit(values, work.id))(event)}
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
        {kind !== 'object' ? (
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
        ) : canSteer ? (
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
        ) : (
          <p className={styles.hint}>
            {t(
              "The model will be generated from the object's name, description and image. Only the object's owner can describe it differently.",
            )}
          </p>
        )}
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
