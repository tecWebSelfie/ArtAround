import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * The automatic 3D model end to end on the real Payload (development
 * MongoDB): the `objects` hook queues the workflow once, and the workflow
 * stands down without the credits for a whole model or starts Mint with the work's
 * Wikidata reference. Mint and Wikidata are faked: no credits are spent
 * and no network is reached. Every document it makes is removed after.
 */
const mint = vi.hoisted(() => ({
  getUsage: vi.fn(),
  estimatePricing: vi.fn(),
  generateModel: vi.fn(),
  uploadReferenceImage: vi.fn(),
  getOperation: vi.fn(),
}))
vi.mock('@/lib/mint/mint-server-client', () => ({ mintServerClient: {} }))
vi.mock('@/lib/pascal/mint/client', async (original) => ({
  ...(await original<object>()),
  ...mint,
}))

const MONA_LISA = {
  id: 'Q12418',
  labels: { en: { value: 'Mona Lisa' } },
  descriptions: { en: { value: 'oil painting by Leonardo da Vinci' } },
  claims: {
    P31: [{ mainsnak: { datavalue: { value: { id: 'Q3305213' } } } }],
    P18: [{ mainsnak: { datavalue: { value: 'Mona Lisa.jpg' } } }],
  },
}
/** Wikidata and Commons as the workflow sees them: just the painting. */
const fakeWikimedia = vi.fn(async (input: string | URL | Request) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.hostname === 'commons.wikimedia.org') {
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })
  }
  if (url.searchParams.get('action') === 'wbsearchentities') {
    return Response.json({
      search: [{ id: 'Q12418', label: 'Mona Lisa', match: { text: 'Mona Lisa' } }],
    })
  }
  return Response.json({ entities: { Q12418: MONA_LISA } })
})

let payload: Payload
const created: string[] = []

async function automaticJobs(objectId: string) {
  const { docs } = await payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { workflowSlug: { equals: 'generateObjectModel' } },
        { 'input.objectId': { equals: objectId } },
      ],
    },
    depth: 0,
    limit: 10,
  })
  return docs
}

async function newObject(name: string) {
  const object = await payload.create({
    collection: 'objects',
    data: { name, description: 'A portrait.' },
    overrideAccess: true,
  })
  created.push(String(object.id))
  return object
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
})

afterAll(async () => {
  for (const id of created) {
    await payload.delete({
      collection: 'payload-jobs',
      where: { 'input.objectId': { equals: id } },
      overrideAccess: true,
    })
    await payload.delete({ collection: 'objects', id, overrideAccess: true })
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  // Mint's real estimate for an `auto` standard model (2026-12).
  mint.estimatePricing.mockResolvedValue({
    data: { credits: { requiredToStart: 173, estimatedTotal: 798 } },
  })
  mint.uploadReferenceImage.mockResolvedValue({
    data: { thumbnailUrl: 'https://mint.example/mona-lisa.jpg' },
  })
  // Stops the run right after Mint is asked to start: nothing to poll.
  mint.generateModel.mockRejectedValue(new Error('stop: Mint start captured'))
  vi.stubGlobal('fetch', fakeWikimedia)
})

describe('automatic model generation on Payload', () => {
  it('queues one generation for a new object, none for later edits', async () => {
    const object = await newObject('Automatic flow vase')
    expect(await automaticJobs(String(object.id))).toHaveLength(1)
    await payload.update({
      collection: 'objects',
      id: object.id,
      data: { description: 'A blue portrait.' },
      overrideAccess: true,
    })
    expect(await automaticJobs(String(object.id))).toHaveLength(1)
  })

  it('stands down without the credits for a whole model, without failing the job', async () => {
    const object = await newObject('Automatic flow credits')
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 600 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    const done = await payload.findByID({ collection: 'payload-jobs', id: job!.id })
    expect(done.completedAt).toBeTruthy()
    expect(done.hasError).toBeFalsy()
    expect(mint.generateModel).not.toHaveBeenCalled()
  })

  it("starts Mint with the work's Wikidata description and picture", async () => {
    const object = await newObject('Mona Lisa')
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 1966 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          prompt: 'Mona Lisa. A portrait.\nArtwork: Mona Lisa, oil painting by Leonardo da Vinci.',
          imageUrl: 'https://mint.example/mona-lisa.jpg',
          generationMode: 'auto',
        }),
      }),
    )
    // The match only steered the model: the object keeps no Wikidata id.
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 0 })
    expect(saved.wikidataId ?? null).toBeNull()
  })
})
