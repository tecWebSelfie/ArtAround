import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import type { Object as MuseumObject, ObjectsModel } from '@/payload-types'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireMongoDB } from '../helpers/mongodb'
import sharp from 'sharp'
import { ItemNode, LevelNode } from '@pascal-app/core'
import { createMuseumMap } from '@/mocks/museum.mock'
import { objectAsset } from '@/features/object-models/lib/object-assets'
import { mintPrompt } from '@/features/object-models/lib/model-generation'
import { buildFlatArtworkModel } from '@/features/object-models/lib/flat-artwork-model'

const CM = 'http://www.wikidata.org/entity/Q174728'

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
vi.mock('@/features/object-models/lib/mint/mint-server-client', () => ({ mintServerClient: {} }))
vi.mock('@/features/object-models/mint/client', async (original) => ({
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
    P2048: [{ mainsnak: { datavalue: { value: { amount: '+79.4', unit: CM } } } }],
    P2049: [{ mainsnak: { datavalue: { value: { amount: '+53.4', unit: CM } } } }],
  },
}
const NEFERTITI = {
  id: 'Q582172',
  labels: { en: { value: 'Bust of Queen Nefertiti' } },
  descriptions: { en: { value: 'bust from the Amarna Period' } },
  claims: {
    P31: [{ mainsnak: { datavalue: { value: { id: 'Q241045' } } } }],
    P18: [{ mainsnak: { datavalue: { value: 'Nefertiti.jpg' } } }],
  },
}
/** Two paintings named "Las Meninas", told apart by their painter (P170). */
const meninas = (id: string, creator: string) => ({
  id,
  labels: { en: { value: 'Las Meninas' } },
  claims: {
    P31: [{ mainsnak: { datavalue: { value: { id: 'Q3305213' } } } }],
    P18: [{ mainsnak: { datavalue: { value: `${id}.jpg` } } }],
    P170: [{ mainsnak: { datavalue: { value: { id: creator } } } }],
  },
})
const WORKS: Record<string, object> = {
  Q12418: MONA_LISA,
  Q582172: NEFERTITI,
  Q174705: meninas('Q174705', 'Q297'),
  Q2302468: meninas('Q2302468', 'Q5593'),
  Q297: { id: 'Q297', labels: { en: { value: 'Diego Velázquez' } } },
  Q5593: { id: 'Q5593', labels: { en: { value: 'Pablo Picasso' } } },
}
/** Wikidata and Commons as the workflow sees them: a painting and a bust. */
const fakeWikimedia = vi.fn(async (input: string | URL | Request) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  // An uploaded thumbnail, read back through Payload's file route on the
  // server's own origin: a real photo, landscape.
  if (url.pathname.startsWith('/api/objectsThumbnails/file/')) {
    const photo = await sharp({
      create: { width: 120, height: 80, channels: 3, background: '#4f6a7a' },
    })
      .jpeg()
      .toBuffer()
    return new Response(new Uint8Array(photo), { headers: { 'content-type': 'image/jpeg' } })
  }
  if (url.hostname === 'commons.wikimedia.org') {
    // A real (tiny) JPEG in the painting's proportions: the flat model reads it.
    const picture = await sharp({
      create: { width: 53, height: 79, channels: 3, background: '#7a6a4f' },
    })
      .jpeg()
      .toBuffer()
    return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/jpeg' } })
  }
  if (url.searchParams.get('action') === 'wbsearchentities') {
    const search = url.searchParams.get('search')
    const works = Object.values(WORKS).filter(
      (entity) => (entity as typeof MONA_LISA).labels.en.value === search,
    ) as (typeof MONA_LISA)[]
    return Response.json({
      search: works.map((work) => ({ id: work.id, label: search, match: { text: search } })),
    })
  }
  const ids = url.searchParams.get('ids')?.split('|') ?? []
  return Response.json({ entities: Object.fromEntries(ids.map((id) => [id, WORKS[id]])) })
})

let payload: Payload
const created: string[] = []
/** Models (and their thumbnails) the flat-work test saves. */
const createdModels: string[] = []
/** Photos the tests upload themselves (a model built from one keeps it). */
const createdThumbnails: string[] = []
const createdMuseums: string[] = []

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

/** A museum whose map hangs `asset` (the object's) on its level. */
async function museumHanging(objectId: string, asset: object) {
  const map = createMuseumMap(`flat_${objectId}`, { width: 12, depth: 8, partitions: [] })
  const level = LevelNode.parse(
    Object.values(map.nodes).find((node) => LevelNode.safeParse(node).success),
  )
  const item = ItemNode.parse({ parentId: level.id, position: [2, 1.5, 0], asset })
  const museum = await payload.create({
    collection: 'museums',
    data: {
      name: `Flat work museum ${objectId}`,
      accessibility: { isAccessible: false },
      shortDescription: 'Flat work spec',
      ticketInfo: { label: 'free' },
      location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
      map: { ...map, nodes: { ...map.nodes, [item.id]: item } },
    } as never,
    overrideAccess: true,
  })
  createdMuseums.push(String(museum.id))
  return museum
}

/** A curator's photo of a work, uploaded as an object thumbnail. */
async function uploadPhoto(alt: string) {
  const photo = await payload.create({
    collection: 'objectsThumbnails',
    data: { alt },
    file: {
      data: await sharp({ create: { width: 12, height: 8, channels: 3, background: '#888' } })
        .jpeg()
        .toBuffer(),
      mimetype: 'image/jpeg',
      name: 'photo.jpg',
      size: 1,
    },
    overrideAccess: true,
  })
  createdThumbnails.push(String(photo.id))
  return photo
}

async function newObject(name: string, artist?: string, extra: Partial<MuseumObject> = {}) {
  const object = await payload.create({
    collection: 'objects',
    data: { name, artist, description: 'A portrait.', ...extra },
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
  for (const id of createdMuseums) {
    await payload.delete({ collection: 'museums', id, overrideAccess: true })
  }
  for (const id of created) {
    await payload.delete({
      collection: 'payload-jobs',
      where: { 'input.objectId': { equals: id } },
      overrideAccess: true,
    })
    await payload.delete({ collection: 'objects', id, overrideAccess: true })
  }
  for (const id of createdModels) {
    const model = await payload.findByID({ collection: 'objectsModels', id, depth: 0 })
    await payload.delete({ collection: 'objectsModels', id, overrideAccess: true })
    // Depth 0: the thumbnail is its id.
    const thumbnail = typeof model.thumbnail === 'object' ? model.thumbnail?.id : model.thumbnail
    if (thumbnail && !createdThumbnails.includes(thumbnail)) {
      await payload.delete({
        collection: 'objectsThumbnails',
        id: thumbnail,
        overrideAccess: true,
      })
    }
  }
  for (const id of createdThumbnails) {
    await payload.delete({ collection: 'objectsThumbnails', id, overrideAccess: true })
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  // Mint's real estimate for an `auto` fast model (2026-12).
  mint.estimatePricing.mockResolvedValue({
    data: { credits: { requiredToStart: 123, estimatedTotal: 248 } },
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
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 200 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    const done = await payload.findByID({ collection: 'payload-jobs', id: job!.id })
    expect(done.completedAt).toBeTruthy()
    expect(done.hasError).toBeFalsy()
    expect(mint.generateModel).not.toHaveBeenCalled()
  })

  it("starts Mint with the work's Wikidata description and picture", async () => {
    const object = await newObject('Bust of Queen Nefertiti')
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 1966 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          // After the preamble every generation leads with.
          prompt: mintPrompt(
            'Bust of Queen Nefertiti. A portrait.\nArtwork: Bust of Queen Nefertiti, bust from the Amarna Period.',
          ),
          imageUrl: 'https://mint.example/mona-lisa.jpg',
          generationMode: 'auto',
        }),
      }),
    )
    // The match only steered the model: the object keeps no Wikidata id.
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 0 })
    expect(saved.wikidataId ?? null).toBeNull()
  })

  // The curator's photo of this very piece comes before Wikidata's picture
  // of the work; a model's render that took the thumbnail's place does not.
  it("references the object's own photo, never a model's render", async () => {
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 1966 } } })
    mint.uploadReferenceImage.mockImplementation(async ({ headers }) => ({
      data: { thumbnailUrl: `https://mint.example/${headers['Idempotency-Key']}.jpg` },
    }))
    const photo = await uploadPhoto('Bust of Queen Nefertiti, in the museum')
    const object = await newObject('Bust of Queen Nefertiti', undefined, { thumbnail: photo.id })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          imageUrl: `https://mint.example/object-thumbnail:${object.id}:${photo.id}.jpg`,
          // Wikidata still names the work.
          prompt: expect.stringContaining('Artwork: Bust of Queen Nefertiti'),
        }),
      }),
    )

    // The same photo, once it is a Mint model's render (a model since deleted).
    const { glb } = await buildFlatArtworkModel(
      await sharp({ create: { width: 4, height: 4, channels: 3, background: '#888' } })
        .png()
        .toBuffer(),
      { surface: 'bare' },
    )
    const render = await payload.create({
      collection: 'objectsModels',
      data: { userGenerated: false, mintModelId: 'mint-model', thumbnail: photo.id },
      file: { data: glb, mimetype: 'model/gltf-binary', name: 'render.glb', size: glb.length },
      overrideAccess: true,
    })
    createdModels.push(String(render.id))
    mint.generateModel.mockClear()
    const again = await newObject('Bust of Queen Nefertiti', undefined, { thumbnail: photo.id })
    const [second] = await automaticJobs(String(again.id))
    await payload.jobs.runByID({ id: second!.id })
    expect(mint.generateModel).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          imageUrl: 'https://mint.example/wikidata:Q582172:Nefertiti.jpg.jpg',
        }),
      }),
    )
  })

  // Regression: Mint reads a painting's picture as a scene and models the
  // figures in it (The Night Watch came out as two standing men). A flat
  // work's model is its picture in a frame, at its real size, for free.
  it('builds a painting from its picture, in a frame at its real size, without Mint', async () => {
    const object = await newObject('Mona Lisa')
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 0 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).not.toHaveBeenCalled()
    expect(mint.uploadReferenceImage).not.toHaveBeenCalled()
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 1 })
    const model = saved.model as ObjectsModel
    createdModels.push(String(model.id))
    expect(model).toMatchObject({
      userGenerated: false,
      wikidataId: 'Q12418',
      mimeType: 'model/gltf-binary',
      mounting: { attachTo: 'wall-side', depth: 0.05 },
    })
    // The canvas is 79.4 cm high; the frame adds its moulding on each side.
    expect(model.mounting?.height).toBeGreaterThan(0.794)
    expect(model.mounting?.height).toBeLessThan(0.794 + 0.1)
    expect(saved.thumbnail).toBeTruthy()
  })

  // Same-named works used to leave the automatic flow with nothing (Mint
  // modelled the title as any object): the object's artist picks the work.
  it('tells same-named paintings apart by the object’s artist', async () => {
    const object = await newObject('Las Meninas', 'Velazquez')
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 0 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).not.toHaveBeenCalled()
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 1 })
    const model = saved.model as ObjectsModel
    createdModels.push(String(model.id))
    expect(model).toMatchObject({ wikidataId: 'Q174705', mounting: { attachTo: 'wall-side' } })
  })
  // A painting Wikidata doesn't know (a local painter, a generic title)
  // went to Mint, which models its figures: marked by its curator, it is
  // built from its own photo, which stays its thumbnail.
  it('builds a painting its curator marked from its photo, at the size they gave', async () => {
    const photo = await uploadPhoto('Portrait of a lady')
    const object = await newObject('Portrait of a lady', undefined, {
      thumbnail: photo.id,
      flatWork: { surface: 'framed', height: 60 },
    })
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 2000 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).not.toHaveBeenCalled()
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 1 })
    const model = saved.model as ObjectsModel
    createdModels.push(String(model.id))
    expect(model.wikidataId ?? null).toBeNull()
    // 60 × 90 cm of canvas (the photo's 3:2), plus a 4.2 cm moulding (7%) each side.
    expect(model.mounting).toMatchObject({ attachTo: 'wall-side', height: 0.684, width: 0.984 })
    expect((saved.thumbnail as { id: string }).id).toBe(photo.id)
  })

  // A painting with no photo yet couldn't be hung at all: it is a blank
  // canvas at its size, which its photo replaces once added.
  it('hangs a blank canvas for a marked painting without a photo, until its photo arrives', async () => {
    const object = await newObject('Portrait of a gentleman', undefined, {
      flatWork: { surface: 'framed', height: 60, width: 45 },
    })
    mint.getUsage.mockResolvedValue({ data: { credits: { totalAvailable: 2000 } } })
    const [job] = await automaticJobs(String(object.id))
    await payload.jobs.runByID({ id: job!.id })
    expect(mint.generateModel).not.toHaveBeenCalled()
    const blank = await payload.findByID({ collection: 'objects', id: object.id, depth: 1 })
    const canvas = blank.model as ObjectsModel
    createdModels.push(String(canvas.id))
    expect(canvas).toMatchObject({ placeholder: true, mounting: { attachTo: 'wall-side' } })
    // 60 × 45 cm, in the given proportions, plus the 4 cm moulding (the least a frame has).
    expect(canvas.mounting?.height).toBeCloseTo(0.68, 3)
    expect(canvas.mounting?.width).toBeCloseTo(0.53, 3)
    expect(blank.thumbnail ?? null).toBeNull()
    // Hung on a museum's wall as the blank canvas.
    const museum = await museumHanging(String(object.id), objectAsset(blank)!)

    const photo = await uploadPhoto('Portrait of a gentleman')
    await payload.update({
      collection: 'objects',
      id: object.id,
      data: { thumbnail: photo.id },
      overrideAccess: true,
    })
    const pending = (await automaticJobs(String(object.id))).filter((queued) => !queued.completedAt)
    expect(pending).toHaveLength(1)
    await payload.jobs.runByID({ id: pending[0]!.id })
    const saved = await payload.findByID({ collection: 'objects', id: object.id, depth: 1 })
    const model = saved.model as ObjectsModel
    createdModels.push(String(model.id))
    expect(model.id).not.toBe(canvas.id)
    expect(model.placeholder).toBe(false)
    expect(model.thumbnail).toBe(photo.id)
    expect((saved.thumbnail as { id: string }).id).toBe(photo.id)
    // Its height stays the curator's 60 cm; the width follows the 3:2 photo
    // (never stretched), so the moulding is 7% of 60 cm.
    expect(model.mounting?.height).toBeCloseTo(0.6 + 2 * 0.042, 3)
    expect(model.mounting?.width).toBeCloseTo(0.9 + 2 * 0.042, 3)
    // The hung canvas became the painting, where it hangs.
    const map = (await payload.findByID({ collection: 'museums', id: museum.id, depth: 0 }))
      .map as {
      nodes: Record<string, { asset?: { id?: string; src?: string; dimensions?: number[] } }>
    }
    const hung = Object.values(map.nodes).find((node) => node.asset?.id === String(object.id))
    expect(hung?.asset?.src).toMatch(new RegExp(`${model.filename}$`))
    expect(hung?.asset?.dimensions).toEqual([model.mounting?.width, model.mounting?.height, 0.05])
  })
})
