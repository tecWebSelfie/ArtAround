/**
 * State and actions of the generation modal: queues the generation job, watches
 * it and its Mint preview, and handles approval/revision. Used only by
 * `ObjectModelGeneration`, which just renders it.
 */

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
import type { WorkKind } from '../lib/generation-values'
import type { Object as MuseumObject } from '@/payload-types'
import type { AssetInput } from '@pascal-app/core'
import { payloadSdk } from '@/payload-sdk'
import { useForm } from '@mantine/form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// State and actions of the model generation flow, split from
// `ObjectModelGeneration` (which only renders them).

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

/** The form's values and validation; `onChange` resets the request ids on any edit. */
function useGenerationValues({
  object,
  objectId,
  canSteer,
  onChange,
}: {
  object?: MuseumObject
  objectId: string
  canSteer: boolean
  onChange: () => void
}) {
  const { t } = useTranslation('map-editor')
  return useForm({
    initialValues: {
      name: object?.name ?? '',
      prompt: object?.description ?? object?.name ?? '',
      feedback: '',
      kind: 'object' as WorkKind,
      height: '' as number | string,
      width: '' as number | string,
    },
    onValuesChange: onChange,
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
}

/** Uploads a flat work's photo as the object's thumbnail; returns its id. */
async function createThumbnail(file: File, alt: string) {
  const { id } = await payloadSdk.create({ collection: 'objectsThumbnails', file, data: { alt } })
  return id
}

/** The preview job itself, or the one a finalize job was started from. */
function previewJobIdOf(job: NonNullable<ReturnType<typeof useJobState>['job']>) {
  if (job.workflowSlug === 'interactiveObjectModel') return String(job.id)
  return 'previewJobId' in job.input ? String(job.input.previewJobId) : ''
}

/**
 * The generation's state and actions: the object (created on first submit),
 * the job the endpoint queued, its Mint preview, the form, and the two
 * actions (start a preview; approve or revise it).
 */
export function useModelGeneration({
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
  const form = useGenerationValues({
    object,
    objectId,
    canSteer,
    onChange: () => {
      submissionId.current = crypto.randomUUID()
      revisionId.current = crypto.randomUUID()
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
      const thumbnail = photo ? await createThumbnail(photo, values.name.trim()) : undefined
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
      const previewJobId = previewJobIdOf(job)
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
