import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest, WorkflowHandler } from 'payload'
import { artworkById, commonsImageUrl, findArtwork, workPreview } from '@/lib/wikidata-artwork'
import { lookUpWikidataWork } from '@/components/pascal/actions'
import { withWikidataReference } from '@/lib/model-reference'
import { generateObjectModelWorkflow } from '@/jobs/generateObjectModelWorkflow'

const mint = vi.hoisted(() => ({
  uploadReferenceImage: vi.fn(),
  getReferenceImage: vi.fn(),
  getOperation: vi.fn(),
  getUsage: vi.fn(),
  estimatePricing: vi.fn(),
}))
vi.mock('@/lib/mint/mint-server-client', () => ({ mintServerClient: {} }))
vi.mock('@/lib/pascal/mint/client', () => mint)
const session = vi.hoisted(() => ({ getSession: vi.fn() }))
vi.mock('@/lib/session', () => session)

// A recorded slice of Wikidata: the painting, a film and an actress that
// share its name, and two paintings with the same generic title.
const entity = (id: string, label: string, p31: string, description?: string, image?: string) => ({
  id,
  labels: { en: { value: label } },
  descriptions: description ? { en: { value: description } } : {},
  claims: {
    P31: [{ mainsnak: { datavalue: { value: { id: p31 } } } }],
    ...(image ? { P18: [{ mainsnak: { datavalue: { value: image } } }] } : {}),
  },
})
const ENTITIES: Record<string, object> = {
  Q12418: entity(
    'Q12418',
    'Mona Lisa',
    'Q3305213',
    'oil painting by Leonardo da Vinci',
    'Mona Lisa.jpg',
  ),
  Q574057: entity('Q574057', 'Mona Lisa', 'Q11424', '1986 film'),
  Q6395568: entity('Q6395568', 'Mona Lisa', 'Q5', 'Filipino film actress'),
  Q1: entity('Q1', 'Madonna and Child', 'Q3305213'),
  Q2: entity('Q2', 'Madonna and Child', 'Q3305213'),
}
const SEARCH: Record<string, { id: string; label: string; match?: { text: string } }[]> = {
  'mona lisa': [
    { id: 'Q12418', label: 'Mona Lisa', match: { text: 'Mona Lisa' } },
    { id: 'Q6395568', label: 'Mona Lisa', match: { text: 'Mona Lisa' } },
    { id: 'Q574057', label: 'Mona Lisa', match: { text: 'Mona Lisa' } },
  ],
  'monna lisa': [{ id: 'Q12418', label: 'Mona Lisa', match: { text: 'Monna Lisa' } }],
  'madonna and child': [
    { id: 'Q1', label: 'Madonna and Child' },
    { id: 'Q2', label: 'Madonna and Child' },
  ],
  vaso: [{ id: 'Q191851', label: 'vase' }],
}
const fakeFetch = vi.fn(async (input: string | URL | Request) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.hostname === 'commons.wikimedia.org') {
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })
  }
  const action = url.searchParams.get('action')
  if (action === 'wbsearchentities') {
    return Response.json({ search: SEARCH[url.searchParams.get('search')!.toLowerCase()] ?? [] })
  }
  const ids = url.searchParams.get('ids')!.split('|')
  return Response.json({
    entities: Object.fromEntries(ids.map((id) => [id, ENTITIES[id] ?? { id, missing: '' }])),
  })
}) as unknown as typeof fetch

const req = {
  payload: { logger: { info: vi.fn(), warn: vi.fn() } },
} as unknown as PayloadRequest

beforeEach(() => {
  vi.clearAllMocks()
  mint.uploadReferenceImage.mockResolvedValue({
    data: { thumbnailUrl: 'https://mint.example/ref.jpg' },
  })
})

describe('finding a work on Wikidata', () => {
  it('takes the one work of art named exactly like the object', async () => {
    expect(await findArtwork('Mona Lisa', fakeFetch)).toMatchObject({
      id: 'Q12418',
      description: 'oil painting by Leonardo da Vinci',
      image: 'Mona Lisa.jpg',
    })
  })

  it('also matches an alias, in Italian', async () => {
    expect((await findArtwork('Monna Lisa', fakeFetch))?.id).toBe('Q12418')
  })

  it('uses nothing for a title many works share', async () => {
    expect(await findArtwork('Madonna and Child', fakeFetch)).toBeNull()
  })

  it('uses nothing when the name only matches something that is not a work of art', async () => {
    expect(await findArtwork('Vaso', fakeFetch)).toBeNull()
  })

  it('ignores a chosen item that is not a work of art', async () => {
    expect(await artworkById('Q574057', fakeFetch)).toBeNull()
  })

  it('scales the Commons picture to a standard width', () => {
    expect(commonsImageUrl('Mona Lisa, by Leonardo.jpg')).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Mona_Lisa%2C_by_Leonardo.jpg?width=1024',
    )
  })
})

describe("the creation modal's work lookup", () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fakeFetch)
    session.getSession.mockResolvedValue({ user: { id: 'curator' } })
  })

  it('preselects the exact work, with the same rule as the automatic flow', async () => {
    const lookup = await lookUpWikidataWork('Mona Lisa', 'en')
    expect(lookup.match).toBe('Q12418')
    expect(lookup.results.map((result) => result.id)).toContain('Q12418')
  })

  it('preselects nothing for an ambiguous title', async () => {
    const lookup = await lookUpWikidataWork('Madonna and Child', 'en')
    expect(lookup).toMatchObject({ match: null, results: [{ id: 'Q1' }, { id: 'Q2' }] })
  })

  it('reaches Wikidata only for signed-in users', async () => {
    session.getSession.mockResolvedValue({ user: null })
    expect(await lookUpWikidataWork('Mona Lisa', 'en')).toEqual({ results: [], match: null })
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('shows the chosen item with a small Commons picture', async () => {
    expect(await workPreview('Q12418', 'it', fakeFetch)).toEqual({
      id: 'Q12418',
      label: 'Mona Lisa',
      description: 'oil painting by Leonardo da Vinci',
      // Regression: the `Special:FilePath` redirect answers browsers 429; the
      // direct thumbnail (hashed path, standard width) loads.
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Mona_Lisa.jpg/250px-Mona_Lisa.jpg',
      // A painting: its model is built from the picture (flatArtwork spec).
      flat: true,
    })
    expect((await workPreview('Q574057', 'en', fakeFetch))?.imageUrl).toBeUndefined()
  })
})

describe('Wikidata reference of a generation', () => {
  it("adds the work's description to the prompt and its picture as reference", async () => {
    const { generation } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa' },
      { prompt: 'Mona Lisa.' },
      { search: true, fetchImpl: fakeFetch },
    )
    expect(generation.prompt).toBe(
      'Mona Lisa.\nArtwork: Mona Lisa, oil painting by Leonardo da Vinci.',
    )
    expect(generation.imageUrl).toBe('https://mint.example/ref.jpg')
  })

  // Regression: Mint answers an upload with an operation whose resource is
  // the image, not with the image itself, so `thumbnailUrl` was missing and
  // the picture was silently left out of both real generations.
  it('reads the uploaded picture from the operation Mint answers with', async () => {
    mint.uploadReferenceImage.mockResolvedValue({
      data: {
        object: 'operation',
        id: 'op-upload',
        type: 'reference_image_upload',
        status: 'succeeded',
        resource: { type: 'reference_image', id: 'ref-1' },
      },
    })
    mint.getReferenceImage.mockResolvedValue({
      data: {
        object: 'asset',
        type: 'reference_image',
        id: 'ref-1',
        url: 'https://cdn.mint.example/ref-1',
        thumbnailUrl: 'https://cdn.mint.example/ref-1',
      },
    })
    const { generation } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa' },
      { prompt: 'Mona Lisa.' },
      { search: true, fetchImpl: fakeFetch },
    )
    expect(mint.getReferenceImage).toHaveBeenCalledWith(
      expect.objectContaining({ path: { referenceImageId: 'ref-1' } }),
    )
    expect(generation.imageUrl).toBe('https://cdn.mint.example/ref-1')
  })

  // Regression: Mint refuses some works' pictures (a classical nude, as
  // Venus de Milo's: a 422 content-policy problem), and the whole reference
  // was dropped, the work's Wikidata description with it.
  it("keeps the work's description when Mint refuses its picture", async () => {
    mint.uploadReferenceImage.mockRejectedValue({
      type: 'https://api.mint.gg/problems/content-policy-blocked',
      status: 422,
    })
    const { generation, wikidataId } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa' },
      { prompt: 'Mona Lisa.' },
      { search: true, fetchImpl: fakeFetch },
    )
    expect(generation.prompt).toBe(
      'Mona Lisa.\nArtwork: Mona Lisa, oil painting by Leonardo da Vinci.',
    )
    expect(generation.imageUrl).toBeUndefined()
    expect(wikidataId).toBe('Q12418')
  })

  it('does not search unless asked (the interactive flow uses only a chosen item)', async () => {
    const { generation } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa' },
      { prompt: 'Mona Lisa.' },
      { fetchImpl: fakeFetch },
    )
    expect(generation).toEqual({ prompt: 'Mona Lisa.' })
  })

  it("keeps the owner's own reference images", async () => {
    const { generation } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa', wikidataId: 'Q12418' },
      { prompt: 'Mona Lisa.', imageUrl: 'https://mint.example/mine.jpg' },
      { fetchImpl: fakeFetch },
    )
    expect(generation.imageUrl).toBe('https://mint.example/mine.jpg')
    expect(mint.uploadReferenceImage).not.toHaveBeenCalled()
  })

  it('generates from the text alone when Wikidata is unreachable', async () => {
    const down = vi.fn(async () => new Response('', { status: 500 })) as unknown as typeof fetch
    const { generation } = await withWikidataReference(
      req,
      { id: 'o', name: 'Mona Lisa' },
      { prompt: 'Mona Lisa.' },
      { search: true, fetchImpl: down },
    )
    expect(generation).toEqual({ prompt: 'Mona Lisa.' })
  })
})

describe('automatic generation workflow', () => {
  function harness(object: { name: string; model?: string }) {
    const tasks = {
      loadObjectGenerationContext: vi.fn().mockResolvedValue({ prompt: `${object.name}.` }),
      startMintModelGeneration: vi.fn().mockResolvedValue({ mintOperationId: 'operation' }),
      pollMintModelOperation: vi
        .fn()
        .mockResolvedValue({ mintModelId: 'model', mintOperationId: 'operation' }),
      persistMintModelAssets: vi.fn().mockResolvedValue({}),
    }
    const args = {
      job: { id: 'job', input: { objectId: 'o' } },
      req: {
        payload: {
          logger: { info: vi.fn(), warn: vi.fn() },
          findByID: vi.fn().mockResolvedValue({ id: 'o', ...object }),
        },
      },
      tasks,
      inlineTask: async (_id: string, options: { task: () => Promise<{ output: unknown }> }) =>
        (await options.task()).output,
    }
    return { args, tasks }
  }
  async function run(h: ReturnType<typeof harness>) {
    const handler = generateObjectModelWorkflow.handler as WorkflowHandler<'generateObjectModel'>
    await handler(h.args as unknown as Parameters<typeof handler>[0])
  }
  // Mint's real estimate for an `auto` fast model: a small sum to start,
  // the whole cost by the end.
  const credits = (available: number) => {
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: available } } })
    mint.estimatePricing.mockResolvedValue({
      data: { credits: { requiredToStart: 123, estimatedTotal: 248 } },
    })
  }

  // Regression: credits were checked against the sum needed to start,
  // so a generation that cost its whole estimate started and Mint paused it halfway
  // ("billing_required"), failing a curator's approval too.
  it('stands down, without failing, when the credits cover the start but not the model', async () => {
    credits(200)
    const h = harness({ name: 'A vase' })
    await run(h)
    expect(h.tasks.startMintModelGeneration).not.toHaveBeenCalled()
  })

  // No reserve is kept back: the credits for one whole model are enough.
  it('starts when the credits just cover the whole model', async () => {
    credits(250)
    const h = harness({ name: 'A vase' })
    await run(h)
    expect(h.tasks.startMintModelGeneration).toHaveBeenCalledTimes(1)
  })

  it('never overwrites a model that arrived after it was queued', async () => {
    credits(2000)
    const h = harness({ name: 'A vase', model: 'uploaded' })
    await run(h)
    expect(h.tasks.startMintModelGeneration).not.toHaveBeenCalled()
  })

  it('starts with the prompt it was given when credits cover the model', async () => {
    credits(2000)
    // No Wikidata here: the network is not reached in tests.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ search: [] })),
    )
    const h = harness({ name: 'A vase' })
    await run(h)
    vi.unstubAllGlobals()
    expect(h.tasks.startMintModelGeneration).toHaveBeenCalledWith(
      'start-mint',
      expect.objectContaining({
        input: expect.objectContaining({ prompt: 'A vase.' }),
      }),
    )
    expect(h.tasks.persistMintModelAssets).toHaveBeenCalled()
  })
})
