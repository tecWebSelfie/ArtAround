/**
 * Payload endpoints `/api/mint/v1/*`: a narrow, validated proxy to the Mint API
 * (operation status, model info, reference-image upload) so the browser never
 * holds the Mint key. Registered globally in `src/payload.config.ts`. Feature:
 * Object 3D models (docs/interactive-object-models.md); paid generation is decided
 * in `objectModelGeneration.ts`, not here.
 */

import type { Endpoint } from 'payload'
import { mintServerClient } from '@/features/object-models/mint/mint-server-client'
import { getModel, getOperation } from '@/features/object-models/mint/client'
import { uploadMintReferenceImage } from '@/features/object-models/mint/reference-image'
import {
  zGetModelPath,
  zGetOperationPath,
  zUploadReferenceImageBody,
} from '@/features/object-models/mint/client/zod.gen'

/**
 * A Mint id as the proxy forwards it: no control characters (a `%00` reached
 * the upstream URL and ended in a bare 500, N48), separators or query marks.
 */
// oxlint-disable-next-line no-control-regex -- control characters are what it refuses
const SAFE_ID = /^[^\x00-\x1f\x7f/\\?#%]{1,200}$/
const hasSafeIds = (params: Record<string, unknown> | undefined) =>
  Object.values(params ?? {}).every((value) => typeof value === 'string' && SAFE_ID.test(value))

/** Narrow SDK bridge. Paid generation decisions stay in the jobs endpoint. */
export const mintEndpoints: Endpoint[] = [
  {
    path: '/mint/v1/operations/:operationId',
    method: 'get',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      const path = zGetOperationPath.safeParse(req.routeParams)
      if (!path.success || !hasSafeIds(req.routeParams)) {
        return Response.json({ error: 'Invalid id' }, { status: 400 })
      }
      const { data } = await getOperation({
        client: mintServerClient,
        path: path.data,
        throwOnError: true,
      })
      return Response.json(data)
    },
  },
  {
    path: '/mint/v1/models/:modelId',
    method: 'get',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      const path = zGetModelPath.safeParse(req.routeParams)
      if (!path.success || !hasSafeIds(req.routeParams)) {
        return Response.json({ error: 'Invalid id' }, { status: 400 })
      }
      const { data } = await getModel({
        client: mintServerClient,
        path: path.data,
        throwOnError: true,
      })
      return Response.json(data)
    },
  },
  {
    path: '/mint/v1/reference-images',
    method: 'post',
    handler: async (req) => {
      if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      const parsed = zUploadReferenceImageBody.safeParse(await req.json?.().catch(() => undefined))
      if (!parsed.success) return Response.json({ error: parsed.error.message }, { status: 400 })
      const image = await uploadMintReferenceImage(
        parsed.data,
        req.headers.get('Idempotency-Key') ?? crypto.randomUUID(),
      )
      // The image as the SDK's `LibraryAsset` (Mint itself answers with an
      // operation: `uploadMintReferenceImage`).
      return Response.json(
        { object: 'asset', type: 'reference_image', id: image.id, thumbnailUrl: image.url },
        { status: 201 },
      )
    },
  },
]
