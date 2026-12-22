import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import {
  buildFlatArtworkModel,
  TEXTURE_SIZE,
} from '@/features/object-models/lib/flat-artwork-model'
import { flatArtworkOf } from '@/features/object-models/lib/flat-artwork'
import { recordedWikidataFetch } from '@/features/subjects/lib/wikidata'
import { downloadCommonsImage, workPreview } from '@/features/subjects/lib/wikidata-artwork'
import { objectAsset, upgradeDefaultModelNode } from '@/features/object-models/lib/object-assets'
import { createObject } from '@/mocks/object.mock'

/**
 * Flat works (a painting, a fresco…) get a model built from their own
 * picture (`src/features/object-models/lib/flat-artwork*.ts`), hung on a wall by Pascal
 * (`objectAsset`). The workflows using it: automaticModelGenerationFlow and
 * objectModelEndpoints.
 */

const CM = 'http://www.wikidata.org/entity/Q174728'
const claim = (value: unknown, rank = 'normal') => ({ mainsnak: { datavalue: { value } }, rank })
const entity = (id: string, classes: string[], claims: Record<string, unknown[]> = {}) => ({
  id,
  labels: { en: { value: id } },
  claims: {
    P31: classes.map((value) => claim({ id: value })),
    P18: [claim(`${id}.jpg`)],
    ...claims,
  },
})
const wikidata = recordedWikidataFetch({
  // A painting, 79.4 × 53.4 cm, with a deprecated (wrong) height first.
  Q12418: entity('Q12418', ['Q3305213'], {
    P2048: [
      claim({ amount: '+7.94', unit: CM }, 'deprecated'),
      claim({ amount: '+79.4', unit: CM }),
    ],
    P2049: [claim({ amount: '+53.4', unit: CM })],
  }),
  Q1: entity('Q1', ['Q134194']), // a fresco, no size
  Q2: entity('Q2', ['Q179700']), // a statue
  Q3: entity('Q3', ['Q3305213', 'Q860861']), // a painted sculpture: solid wins
})

describe('flat works on Wikidata', () => {
  it('reads a painting as framed, with its real size in metres', async () => {
    await expect(
      flatArtworkOf({ name: '', wikidataId: 'Q12418' }, { fetchImpl: wikidata }),
    ).resolves.toMatchObject({ surface: 'framed', height: 0.794, width: 0.534 })
  })
  it('reads a fresco as a bare surface, and leaves solid works to Mint', async () => {
    await expect(
      flatArtworkOf({ name: '', wikidataId: 'Q1' }, { fetchImpl: wikidata }),
    ).resolves.toMatchObject({ surface: 'bare' })
    for (const id of ['Q2', 'Q3']) {
      await expect(
        flatArtworkOf({ name: '', wikidataId: id }, { fetchImpl: wikidata }),
      ).resolves.toBeNull()
    }
  })
  it('takes a painting its curator marked, with their size, from its Wikidata picture or else its photo', async () => {
    const marked = { surface: 'framed' as const, height: 120 }
    // Unknown to Wikidata: its own photo, its own size.
    await expect(
      flatArtworkOf({ name: 'Portrait of a lady', thumbnail: 't1', flatWork: marked }),
    ).resolves.toEqual({
      surface: 'framed',
      height: 1.2,
      width: undefined,
      label: 'Portrait of a lady',
      thumbnailId: 't1',
    })
    // A chosen item: its picture, but the curator's size wins.
    await expect(
      flatArtworkOf(
        { name: '', wikidataId: 'Q12418', thumbnail: 't1', flatWork: marked },
        { fetchImpl: wikidata },
      ),
    ).resolves.toMatchObject({ wikidataId: 'Q12418', image: 'Q12418.jpg', height: 1.2 })
    // Marked flat over Wikidata's statue.
    await expect(
      flatArtworkOf(
        { name: '', wikidataId: 'Q2', flatWork: { surface: 'bare' } },
        { fetchImpl: wikidata },
      ),
    ).resolves.toMatchObject({ surface: 'bare', wikidataId: 'Q2' })
    // No photo yet: still flat (never Mint's), with nothing to build from.
    await expect(
      flatArtworkOf({ name: 'Portrait of a lady', flatWork: marked }),
    ).resolves.toMatchObject({ thumbnailId: undefined })
    await expect(flatArtworkOf({ name: 'Portrait of a lady', thumbnail: 't1' })).resolves.toBeNull()
  })
  it('tells the creation modal that a painting is built from its picture', async () => {
    await expect(workPreview('Q12418', 'en', wikidata)).resolves.toMatchObject({ flat: true })
    await expect(workPreview('Q2', 'en', wikidata)).resolves.not.toHaveProperty('flat')
  })
  // Regression: Commons answers with the untouched original when it is no
  // wider than the texture. Raphael's Saint Cecilia weighs 5.9 MB, over the
  // limit meant for Mint's references, so it never got its model.
  it('takes a heavy original for the texture, not for a Mint reference', async () => {
    const heavy = (async () =>
      new Response(new Uint8Array(6 * 1024 * 1024), {
        headers: { 'Content-Type': 'image/jpeg' },
      })) as typeof fetch
    await expect(downloadCommonsImage('a.jpg', heavy, TEXTURE_SIZE)).resolves.not.toBeNull()
    await expect(downloadCommonsImage('a.jpg', heavy)).resolves.toBeNull()
  })
})

/** The binary glTF's JSON chunk. */
function gltfJson(glb: Buffer) {
  expect(glb.readUInt32LE(0)).toBe(0x46546c67)
  expect(glb.readUInt32LE(8)).toBe(glb.length)
  const length = glb.readUInt32LE(12)
  return JSON.parse(glb.subarray(20, 20 + length).toString()) as {
    accessors: { min?: number[]; max?: number[] }[]
    images: { mimeType: string }[]
    meshes: { primitives: { material: number }[] }[]
  }
}
/** The model's bounding box, from its POSITION accessors. */
function bounds(json: ReturnType<typeof gltfJson>) {
  const boxes = json.accessors.filter((accessor) => accessor.min)
  return [0, 1, 2].map((axis) => [
    Math.min(...boxes.map((box) => box.min![axis]!)),
    Math.max(...boxes.map((box) => box.max![axis]!)),
  ])
}
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#7a6a4f' } })
    .png()
    .toBuffer()

describe('flat work model', () => {
  it('frames the picture at its real height, in its own proportions, on Pascal’s wall convention', async () => {
    const model = await buildFlatArtworkModel(await picture(534, 794), {
      surface: 'framed',
      height: 0.794,
      width: 0.534,
    })
    const json = gltfJson(model.glb)
    expect(json.images).toEqual([expect.objectContaining({ mimeType: 'image/jpeg' })])
    // Frame, backing and picture.
    expect(
      json.meshes[0]!.primitives.map((primitive) => primitive.material).sort((a, b) => a - b),
    ).toEqual([0, 1, 2])
    const [x, y, z] = bounds(json)
    // Centred on x and y, back against the wall (z = 0), facing +Z.
    expect(x![0]).toBeCloseTo(-x![1]!, 5)
    expect(y![0]).toBeCloseTo(-y![1]!, 5)
    expect(z).toEqual([0, expect.closeTo(0.05, 5)])
    const [width, height, depth] = model.dimensions
    expect(width).toBeCloseTo(x![1]! - x![0]!, 2)
    expect(height).toBeCloseTo(y![1]! - y![0]!, 2)
    expect(depth).toBe(0.05)
    // 79.4 cm of canvas plus the moulding above and below (7% of 53.4 cm is
    // under the 4 cm a frame has at least).
    expect(height).toBeCloseTo(0.794 + 2 * 0.04, 3)
    await expect(sharp(model.thumbnail).metadata()).resolves.toMatchObject({ format: 'jpeg' })
  })
  // The moulding is swept from a profile: a face wound the wrong way is
  // culled by the viewer, and the frame shows its inside out.
  it('builds every face of the frame facing the way it shades', async () => {
    const { glb } = await buildFlatArtworkModel(await picture(300, 400), { surface: 'framed' })
    const length = glb.readUInt32LE(12)
    const json = JSON.parse(glb.subarray(20, 20 + length).toString())
    const bin = glb.subarray(20 + length + 8)
    const floats = (index: number) => {
      const view = json.bufferViews[json.accessors[index].bufferView]
      return new Float32Array(
        bin.buffer.slice(
          bin.byteOffset + view.byteOffset,
          bin.byteOffset + view.byteOffset + view.byteLength,
        ),
      )
    }
    let faces = 0
    for (const { attributes } of json.meshes[0].primitives) {
      const [positions, normals] = [floats(attributes.POSITION), floats(attributes.NORMAL)]
      for (let offset = 0; offset < positions.length; offset += 9) {
        const corner = (i: number) => [0, 1, 2].map((axis) => positions[offset + i * 3 + axis]!)
        const [a, b, c] = [corner(0), corner(1), corner(2)]
        const [u, v] = [
          b.map((value, axis) => value - a[axis]!),
          c.map((value, axis) => value - a[axis]!),
        ]
        const facing = [
          u[1]! * v[2]! - u[2]! * v[1]!,
          u[2]! * v[0]! - u[0]! * v[2]!,
          u[0]! * v[1]! - u[1]! * v[0]!,
        ]
        const shading = [0, 1, 2].map(
          (axis) =>
            normals[offset + axis]! + normals[offset + 3 + axis]! + normals[offset + 6 + axis]!,
        )
        expect(
          facing.reduce((sum, value, axis) => sum + value * shading[axis]!, 0),
        ).toBeGreaterThan(0)
        faces++
      }
    }
    // A moulded profile, not four boxes.
    expect(faces).toBeGreaterThan(100)
  })
  it('keeps the picture unstretched when Wikidata has only a width, or no size', async () => {
    const wide = await buildFlatArtworkModel(await picture(400, 200), {
      surface: 'bare',
      width: 2,
    })
    expect(wide.dimensions).toEqual([2, 1, 0.02])
    const unknown = await buildFlatArtworkModel(await picture(400, 200), { surface: 'bare' })
    expect(unknown.dimensions).toEqual([1.6, 0.8, 0.02])
  })
})

describe('flat work on the map', () => {
  const painting = createObject({
    model: {
      id: 'framed',
      userGenerated: false,
      url: '/api/objectsModels/file/framed.glb',
      mounting: { attachTo: 'wall-side', width: 0.61, height: 0.87, depth: 0.05 },
      createdAt: '2026-12-04',
      updatedAt: '2026-12-04',
    },
  })
  it('hangs on a wall at its real size', () => {
    expect(objectAsset(painting)).toMatchObject({
      attachTo: 'wall-side',
      dimensions: [0.61, 0.87, 0.05],
      offset: [0, 0.435, 0],
    })
  })
  it('does not take the place of a standee that stands on the floor', () => {
    const node = { asset: { src: 'http://localhost:3000/models/default-standee.glb' } }
    expect(upgradeDefaultModelNode(node, painting)).toBe(node)
  })
  // A blank canvas hung while the painting had no photo: once the photo's
  // model replaces it, the hung work follows, where it hangs.
  it('re-points a work hung on a wall at its new model, keeping its place', () => {
    const node = {
      id: 'item_1',
      position: [2, 1.5, 0],
      asset: {
        src: 'http://localhost:3000/api/objectsModels/file/object-1-blank-canvas.glb',
        attachTo: 'wall-side',
        dimensions: [0.53, 0.68, 0.05],
        offset: [0, 0.34, 0],
      },
    }
    expect(upgradeDefaultModelNode(node, painting)).toEqual({
      id: 'item_1',
      position: [2, 1.5, 0],
      asset: {
        src: expect.stringMatching(/\/api\/objectsModels\/file\/framed\.glb$/),
        thumbnail: expect.any(String),
        attachTo: 'wall-side',
        dimensions: [0.61, 0.87, 0.05],
        offset: [0, 0.435, 0],
      },
    })
    // Already its current model (on whatever origin): unchanged.
    const current = {
      asset: { ...node.asset, src: 'https://museum.example/api/objectsModels/file/framed.glb' },
    }
    expect(upgradeDefaultModelNode(current, painting)).toBe(current)
  })
})

// Regression: the jobs read rule listed the Mint workflows by hand, so the
// browser never saw a flat work's job finish and the modal kept waiting
// (the model was saved in 20 s).
// The whole Payload config (every collection and plugin) is imported here: a
// cold import took over Vitest's 5 s on CI.
describe('model jobs the requester may read', { timeout: 60_000 }, () => {
  it('include every model workflow, the flat work’s too', async () => {
    const { MODEL_WORKFLOWS } = await import('@/features/object-models/lib/model-generation')
    const jobs = (await (await import('@/payload.config')).default).collections.find(
      (collection) => collection.slug === 'payload-jobs',
    )!
    const rule = await (jobs.access.read as (args: unknown) => unknown)({
      req: { user: { id: 'user' } },
    })
    expect(rule).toEqual({
      and: [
        { workflowSlug: { in: [...MODEL_WORKFLOWS] } },
        { 'input.requestedBy': { equals: 'user' } },
      ],
    })
  })
})
