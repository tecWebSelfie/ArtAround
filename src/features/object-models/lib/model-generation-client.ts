/**
 * Object 3D models: browser-side TanStack Query options (object library, model
 * generation command/polling, Mint operations, reference-image upload) over the
 * Payload SDK and the Mint browser client. Used by `use-model-generation.ts` and
 * the catalog/actions components; the server half is `src/endpoints/objectModelGeneration.ts`.
 */
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query'
import { nameSearch } from '@/lib/name-search'
import { payloadSdk } from '@/payload-sdk'
import { mintBrowserClient } from '@/features/object-models/mint/mint-browser-client'
import { getOperationOptions } from '@/features/object-models/mint/client/@tanstack/react-query.gen'
import { uploadReferenceImage } from '@/features/object-models/mint/client'
import { zUploadReferenceImageBody } from '@/features/object-models/mint/client/zod.gen'
import {
  INTERACTIVE_MODEL_QUEUE,
  isFinalModelJob,
  MODEL_WORKFLOWS,
  modelGenerationCommand,
  type ModelGenerationCommand,
  type ObjectModelJob,
} from './model-generation'
import type { Object as MuseumObject } from '@/payload-types'

export const objectLibraryKey = ['object-library'] as const
const objectModelJobKey = (objectId: string) => ['object-model-job', objectId] as const
/** Prefix of `startedModelJobsOptions`: a new generation command refreshes it. */
const startedModelJobsKey = ['started-model-jobs'] as const

export function objectLibraryOptions(search = '', page = 1) {
  return queryOptions({
    queryKey: [...objectLibraryKey, { search, page }],
    queryFn: ({ signal }) =>
      payloadSdk.find(
        {
          collection: 'objects',
          depth: 2,
          limit: 24,
          page,
          locale: 'en',
          sort: 'name',
          where: { and: nameSearch(search) },
        },
        { signal },
      ),
  })
}

export function modelObjectOptions(objectId: string) {
  return queryOptions({
    queryKey: ['model-object', objectId],
    enabled: Boolean(objectId),
    queryFn: ({ signal }) =>
      payloadSdk.findByID({ collection: 'objects', id: objectId, depth: 2 }, { signal }),
  })
}

export function createObjectOptions(queryClient: QueryClient) {
  return mutationOptions({
    mutationKey: ['create-object-for-model'],
    mutationFn: async (data: {
      name: string
      description?: string
      wikidataId?: string
      /** A flat work (`objects.flatWork`) and its photo, the object's thumbnail. */
      flatWork?: { surface: 'framed' | 'bare'; height?: number; width?: number }
      thumbnail?: string
    }) => {
      const response = await payloadSdk.request({
        method: 'POST',
        path: '/objects/create-for-model',
        json: data,
      })
      return response.json() as Promise<MuseumObject>
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: objectLibraryKey }),
  })
}

/** Native Payload reads: an explicit ID polls that job; no ID restores the latest. */
export function modelGenerationOptions(objectId: string, queryClient: QueryClient, jobId?: string) {
  return queryOptions({
    queryKey: [...objectModelJobKey(objectId), jobId],
    enabled: Boolean(objectId),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const job = jobId
        ? await payloadSdk.findByID({ collection: 'payload-jobs', id: jobId, depth: 0 }, { signal })
        : ((
            await payloadSdk.find(
              {
                collection: 'payload-jobs',
                depth: 0,
                limit: 1,
                sort: '-createdAt',
                where: {
                  and: [
                    { workflowSlug: { in: [...MODEL_WORKFLOWS] } },
                    { 'input.objectId': { equals: objectId } },
                  ],
                },
              },
              { signal },
            )
          ).docs[0] ?? null)
      // Filtered job collection reads have our workflow input/taskStatus contracts.
      const typedJob = job as ObjectModelJob | null
      if (isFinalModelJob(typedJob) && typedJob?.completedAt && !typedJob?.hasError) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: objectLibraryKey }),
          queryClient.invalidateQueries({ queryKey: ['model-object', objectId] }),
        ])
      }
      return typedJob
    },
    refetchInterval: (query) => {
      const job = query.state.data
      return job && !job.completedAt && !job.hasError ? 2_000 : false
    },
  })
}

/**
 * The signed-in user's model jobs still running or changed since `since`,
 * for `ModelGenerationNotifier` (running ones include generations started
 * before a reload). Payload only returns the requester's own interactive
 * jobs. Polled while one is still running; idle otherwise, until a new
 * command (`modelGenerationMutationOptions`) refreshes it.
 */
export function startedModelJobsOptions(since: string) {
  return queryOptions({
    queryKey: [...startedModelJobsKey, since],
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (
        await payloadSdk.find(
          {
            collection: 'payload-jobs',
            depth: 0,
            limit: 20,
            sort: '-createdAt',
            where: {
              and: [
                { workflowSlug: { in: [...MODEL_WORKFLOWS] } },
                {
                  or: [
                    {
                      and: [{ completedAt: { exists: false } }, { hasError: { not_equals: true } }],
                    },
                    { updatedAt: { greater_than_equal: since } },
                  ],
                },
              ],
            },
          },
          { signal },
        )
      ).docs as ObjectModelJob[],
    refetchInterval: (query) =>
      query.state.data?.some((job) => !job.completedAt && !job.hasError) ? 3_000 : false,
  })
}

export function modelGenerationMutationOptions(queryClient: QueryClient) {
  return mutationOptions({
    mutationKey: ['object-model-generation'],
    retry: false,
    mutationFn: async ({
      objectId,
      command,
    }: {
      objectId: string
      command: ModelGenerationCommand
    }) => {
      const response = await payloadSdk.request({
        method: 'POST',
        path: `/objects/${encodeURIComponent(objectId)}/generate-model`,
        json: modelGenerationCommand.parse(command),
      })
      return response.json() as Promise<ObjectModelJob>
    },
    onSuccess: (job) => {
      queryClient.setQueryData([...objectModelJobKey(job.input.objectId), undefined], job)
      queryClient.setQueryData([...objectModelJobKey(job.input.objectId), String(job.id)], job)
      void queryClient.invalidateQueries({ queryKey: startedModelJobsKey })
      // Built-in runner starts queued work now; autoRun is the server-side backup.
      // Its HTTP response waits for execution, so don't await it in the mutation.
      void payloadSdk
        .request({
          method: 'GET',
          path: `/payload-jobs/run?queue=${INTERACTIVE_MODEL_QUEUE}&limit=1&disableScheduling=true`,
        })
        .catch(() => undefined)
    },
  })
}

export function mintOperationOptions(operationId: string) {
  return queryOptions({
    ...getOperationOptions({ client: mintBrowserClient, path: { operationId } }),
    enabled: Boolean(operationId),
    staleTime: 0,
  })
}

export async function uploadModelReference(file: File, requestId: string) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Reference images must be at most 5 MB')
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    // readAsDataURL always yields a string: `data:<type>;base64,<data>`.
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '')
    reader.readAsDataURL(file)
  })
  const { data } = await uploadReferenceImage({
    client: mintBrowserClient,
    headers: { 'Idempotency-Key': requestId },
    body: zUploadReferenceImageBody.parse({
      base64Data,
      fileName: file.name,
      contentType: file.type,
    }),
    throwOnError: true,
  })
  if (!data.thumbnailUrl) throw new Error('Mint returned no usable reference image URL')
  return data.thumbnailUrl
}
