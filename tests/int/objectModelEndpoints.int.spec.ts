import { describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { objectModelGenerationEndpoints } from '@/endpoints/objectModelGeneration'
import { canUpdateDoc } from '@/features/permissions/lib/doc-access'

// Only the object's owner (whoever may update it, `canUpdateDoc`) steers a
// generation. Tests run as the owner unless they say otherwise; the rule
// itself is covered by `objectsAccess.int.spec.ts`.
vi.mock('@/features/permissions/lib/doc-access', () => ({ canUpdateDoc: vi.fn(async () => true) }))
const asNonOwner = () => vi.mocked(canUpdateDoc).mockResolvedValueOnce(false)
// Which works are flat is Wikidata's (flatArtwork spec); here only the outcome.
const flat = vi.hoisted(() => ({ flatArtworkOf: vi.fn(async () => null as object | null) }))
vi.mock('@/features/object-models/lib/flat-artwork', () => flat)
// Mint's SDK, and the object's photo file as Payload serves it.
const mint = vi.hoisted(() => ({
  uploadReferenceImage: vi.fn(),
  getReferenceImage: vi.fn(),
  getOperation: vi.fn(),
}))
vi.mock('@/features/object-models/lib/mint/mint-server-client', () => ({ mintServerClient: {} }))
vi.mock('@/features/object-models/mint/client', () => mint)
const photo = vi.hoisted(() => ({
  objectThumbnailFile: vi.fn(async () => ({
    thumbnail: { id: 'photo', filename: 'vase.jpg', mimeType: 'image/jpeg' },
    bytes: Buffer.from([1, 2, 3]),
  })),
}))
vi.mock('@/features/objects/lib/object-thumbnail', () => photo)

const requestId = '1537177e-c7a4-4c6a-bb24-0102284b5e48'
function request(body: unknown) {
  return {
    user: { id: 'user' },
    routeParams: { id: 'object' },
    json: async () => body,
    payload: {
      find: vi.fn().mockResolvedValue({ docs: [] }),
      // No model's render among the object's pictures.
      count: vi.fn().mockResolvedValue({ totalDocs: 0 }),
      findByID: vi.fn().mockResolvedValue({ id: 'object', name: 'A vase', description: 'Blue.' }),
      create: vi.fn().mockResolvedValue({ id: 'object' }),
      jobs: { queue: vi.fn().mockResolvedValue({ id: 'queued-job' }), run: vi.fn() },
    },
  }
}
async function call(req: ReturnType<typeof request>, path = '/:id/generate-model') {
  return objectModelGenerationEndpoints
    .find((endpoint) => endpoint.path === path)!
    .handler(req as unknown as PayloadRequest) as Promise<Response>
}
describe('thin generation command endpoint', () => {
  it('queues a preview job and returns its ID without waiting for the runner', async () => {
    const req = request({ action: 'start', requestId })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        workflow: 'interactiveObjectModel',
        input: expect.objectContaining({ objectId: 'object', requestedBy: 'user', requestId }),
      }),
    )
    expect(req.payload.jobs.run).not.toHaveBeenCalled()
  })
  it('reuses pending/repeated submissions instead of creating another job', async () => {
    const req = request({ action: 'start', requestId })
    req.payload.find.mockResolvedValue({ docs: [{ id: 'existing-job' }] })
    expect(await (await call(req)).json()).toEqual({ id: 'existing-job' })
    expect(req.payload.jobs.queue).not.toHaveBeenCalled()
  })
  it('takes the operation ID from the completed preview job, never from browser input', async () => {
    const req = request({
      action: 'approve',
      requestId,
      previewJobId: 'preview-job',
      operationId: 'browser-value',
    })
    req.payload.findByID.mockResolvedValueOnce({ id: 'object' }).mockResolvedValueOnce({
      id: 'preview-job',
      workflowSlug: 'interactiveObjectModel',
      completedAt: '2026-10-17T10:00:00Z',
      input: { objectId: 'object' },
      taskStatus: {
        pollMintModelOperation: {
          'wait-preview': { output: { mintOperationId: 'server-operation' } },
        },
      },
    })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        workflow: 'finalizeObjectModel',
        input: expect.objectContaining({ operationId: 'server-operation' }),
      }),
    )
  })
  it('rejects approval before the preview job completes', async () => {
    const req = request({ action: 'approve', requestId, previewJobId: 'preview-job' })
    req.payload.findByID.mockResolvedValueOnce({ id: 'object' }).mockResolvedValueOnce({
      workflowSlug: 'interactiveObjectModel',
      input: { objectId: 'object' },
    })
    expect((await call(req)).status).toBe(409)
    expect(req.payload.jobs.queue).not.toHaveBeenCalled()
  })
  it('suppresses automatic generation when creating an interactive object', async () => {
    const req = request({ name: 'A vase' })
    expect((await call(req, '/create-for-model')).status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        context: { skipMintModelGeneration: true },
        overrideAccess: false,
      }),
    )
  })
  it('rejects malformed Mint bodies through the generated schema', async () => {
    const req = request({
      action: 'start',
      requestId,
      generation: { prompt: 'A vase', imageUrl: 'invalid' },
    })
    expect((await call(req)).status).toBe(400)
    expect(req.payload.jobs.queue).not.toHaveBeenCalled()
  })
  it('refuses revisions from anyone but the owner', async () => {
    asNonOwner()
    const req = request({
      action: 'revise',
      requestId,
      previewJobId: 'preview-job',
      revision: { feedback: 'Make it a dragon' },
    })
    expect((await call(req)).status).toBe(403)
    expect(req.payload.jobs.queue).not.toHaveBeenCalled()
  })
  it("builds a non-owner's generation from the object, ignoring their prompt", async () => {
    asNonOwner()
    const req = request({ action: 'start', requestId, generation: { prompt: 'A dragon' } })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          prompt: 'A vase. Blue.',
          generation: expect.objectContaining({ prompt: 'A vase. Blue.' }),
        }),
      }),
    )
  })
  // Regression: Mint answers an upload with an operation whose resource is
  // the image, and its `thumbnailUrl` was read from that answer: always
  // missing, so a non-owner's generation never got the object's photo.
  it("gives a non-owner's generation the object's photo as reference", async () => {
    asNonOwner()
    mint.uploadReferenceImage.mockResolvedValueOnce({
      data: {
        object: 'operation',
        id: 'op-upload',
        status: 'succeeded',
        resource: { type: 'reference_image', id: 'ref-1' },
      },
    })
    mint.getReferenceImage.mockResolvedValueOnce({
      data: { id: 'ref-1', url: 'https://cdn.mint.example/ref-1' },
    })
    const req = request({ action: 'start', requestId })
    req.payload.findByID.mockResolvedValueOnce({
      id: 'object',
      name: 'A vase',
      description: 'Blue.',
      thumbnail: 'photo',
    })
    Object.assign(req.payload, { logger: { info: vi.fn(), warn: vi.fn() } })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          generation: expect.objectContaining({ imageUrl: 'https://cdn.mint.example/ref-1' }),
        }),
      }),
    )
  })
  it("lets only the object's managers regenerate a model it already has", async () => {
    asNonOwner()
    const req = request({ action: 'start', requestId })
    req.payload.findByID.mockResolvedValueOnce({ id: 'object', name: 'A vase', model: 'model' })
    expect((await call(req)).status).toBe(403)
    expect(req.payload.jobs.queue).not.toHaveBeenCalled()
  })
  it('lets the owner regenerate a model the object already has', async () => {
    const req = request({ action: 'start', requestId, generation: { prompt: 'A blue vase' } })
    req.payload.findByID.mockResolvedValueOnce({ id: 'object', name: 'A vase', model: 'model' })
    expect((await call(req)).status).toBe(202)
  })
  it('saves the Wikidata item chosen while creating an object', async () => {
    const req = request({ name: 'Mona Lisa', description: 'A portrait.', wikidataId: 'Q12418' })
    expect((await call(req, '/create-for-model')).status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ wikidataId: 'Q12418' }) }),
    )
  })
  it('saves what a new object is, a painting of a given size with its photo', async () => {
    const flatWork = { surface: 'framed', height: 60, width: 45 }
    const req = request({ name: 'Portrait of a lady', flatWork, thumbnail: 'photo' })
    expect((await call(req, '/create-for-model')).status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ flatWork, thumbnail: 'photo' }) }),
    )
    const wrong = request({ name: 'Portrait', flatWork: { surface: 'framed', height: -1 } })
    expect((await call(wrong, '/create-for-model')).status).toBe(400)
  })
  // A painting's picture is its model: no Mint preview to review.
  it('builds a flat work from its picture instead of queuing a Mint preview', async () => {
    flat.flatArtworkOf.mockResolvedValueOnce({ id: 'Q12418', surface: 'framed' })
    const req = request({ action: 'start', requestId })
    req.payload.findByID.mockResolvedValueOnce({
      id: 'object',
      name: 'Mona Lisa',
      wikidataId: 'Q12418',
    })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledTimes(1)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({
        workflow: 'flatArtworkModel',
        input: { objectId: 'object', requestedBy: 'user', requestId },
      }),
    )
  })
  it('leaves a work to Mint when Wikidata cannot say whether it is flat', async () => {
    flat.flatArtworkOf.mockRejectedValueOnce(new Error('Wikidata answered 503'))
    const req = request({ action: 'start', requestId })
    req.payload.findByID.mockResolvedValueOnce({
      id: 'object',
      name: 'Mona Lisa',
      wikidataId: 'Q12418',
    })
    Object.assign(req.payload, { logger: { warn: vi.fn() } })
    expect((await call(req)).status).toBe(202)
    expect(req.payload.jobs.queue).toHaveBeenCalledWith(
      expect.objectContaining({ workflow: 'interactiveObjectModel' }),
    )
  })
  // A painting Wikidata doesn't know, marked by its curator: its photo is
  // its model, even when Wikidata can't be asked.
  it('builds a painting its curator marked from its photo, Wikidata or not', async () => {
    for (const wikidata of ['answers', 'fails'] as const) {
      if (wikidata === 'answers') {
        flat.flatArtworkOf.mockResolvedValueOnce({ surface: 'framed', thumbnailId: 't1' })
      } else {
        flat.flatArtworkOf.mockRejectedValueOnce(new Error('Wikidata answered 503'))
      }
      const req = request({ action: 'start', requestId })
      req.payload.findByID.mockResolvedValueOnce({
        id: 'object',
        name: 'Portrait of a lady',
        thumbnail: 't1',
        flatWork: { surface: 'framed' },
      })
      Object.assign(req.payload, { logger: { warn: vi.fn() } })
      expect((await call(req)).status).toBe(202)
      expect(req.payload.jobs.queue).toHaveBeenCalledWith(
        expect.objectContaining({ workflow: 'flatArtworkModel' }),
      )
    }
  })
  it('rejects a malformed Wikidata id on creation', async () => {
    const req = request({ name: 'Mona Lisa', wikidataId: 'https://wikidata.org/x' })
    expect((await call(req, '/create-for-model')).status).toBe(400)
  })
})
