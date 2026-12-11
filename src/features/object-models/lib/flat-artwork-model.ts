/**
 * Object 3D models: builds the glTF of a flat work (painting, fresco, tapestry)
 * from its picture, with no Mint and no credits. Pure server code (sharp, a
 * hand-written binary glTF); called by `flat-artwork.ts`, which saves the result.
 * Wall convention (+Z front, back on z = 0) must match `object-assets.ts`.
 */
import sharp from 'sharp'
import type { FlatSurface } from '@/features/subjects/lib/wikidata-artwork'

/**
 * The 3D model of a flat work (a painting, a fresco, a tapestry…), built
 * from its own picture instead of by Mint: Mint reads a painting's picture
 * as a scene and models the figures in it (The Night Watch came out as two
 * standing men). The model is the work as it hangs: its picture on the
 * front of a canvas, in a moulded gilded frame (`framed`), or on a thin slab
 * (`bare`: a fresco, a tapestry, a mosaic). It costs no credits, is ready at
 * once, and is exactly the work.
 *
 * Geometry is generated, not a stock frame stretched to fit, so the frame's
 * moulding keeps its width whatever the work's proportions. The file is a
 * hand-written binary glTF (a swept moulding, a box and one JPEG texture:
 * no exporter or DOM needed on the server).
 *
 * Pascal's wall-mounted convention (its own "Picture" item): +Y up, the
 * front facing +Z, the back on z = 0 (against the wall), centred on x and
 * y; the asset is lifted by half its height (`offset`) and `attachTo` is
 * `wall-side` (`src/features/object-models/lib/object-assets.ts`).
 */

/** The canvas' real height when Wikidata has no size: about an easel painting. */
const DEFAULT_HEIGHT = 0.8
/** Longest side of the texture: sharp enough up close, a few hundred KB. */
export const TEXTURE_SIZE = 2048
const FRAME_DEPTH = 0.05
const CANVAS_DEPTH = 0.03
const SLAB_DEPTH = 0.02

/**
 * The frame's cross-section, from the picture's edge outwards and back
 * round to the wall: `[inset, height, smooth]`, inset as a fraction of the
 * moulding's width from its outer edge (1 at the picture), height of the
 * frame's depth. A classic gilded moulding: a lip over the picture, a
 * step, a concave cove, and a rounded bead on the outside (smooth points
 * share their neighbours' normals, so the curves shade as curves).
 */
const FRAME_PROFILE: [number, number, boolean][] = [
  [1, 0, false],
  [1, 0.66, false],
  [0.93, 0.74, false],
  [0.85, 0.74, false],
  [0.84, 0.82, false],
  [0.76, 0.76, true],
  [0.66, 0.72, true],
  [0.56, 0.75, true],
  [0.48, 0.84, true],
  [0.4, 0.93, true],
  [0.3, 0.99, true],
  [0.2, 1, true],
  [0.1, 0.95, true],
  [0.03, 0.85, true],
  [0, 0.72, false],
  [0, 0, false],
]

export type FlatArtworkModel = {
  glb: Buffer
  /** A JPEG of the picture, for the object's thumbnail. */
  thumbnail: Buffer
  /** Width, height, depth in metres (Pascal's `dimensions`). */
  dimensions: [number, number, number]
}

/**
 * The work's model from its picture (JPEG, PNG or WebP bytes), at its real
 * size: Wikidata's height (or width) in metres, the picture's own
 * proportions for the other side, so the picture is never stretched (a
 * photo that includes the frame or crops the canvas only changes that side
 * a little).
 */
export async function buildFlatArtworkModel(
  picture: Buffer,
  {
    surface,
    height: realHeight,
    width: realWidth,
  }: { surface: FlatSurface; height?: number; width?: number },
): Promise<FlatArtworkModel> {
  const { data: texture, info } = await sharp(picture)
    .rotate() // honour EXIF orientation
    .resize(TEXTURE_SIZE, TEXTURE_SIZE, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true })
  const aspect = info.width / info.height
  const height = realHeight ?? (realWidth ? realWidth / aspect : DEFAULT_HEIGHT)
  const width = height * aspect

  const mesh = new MeshBuilder()
  let dimensions: [number, number, number]
  if (surface === 'framed') {
    // Moulding about 7% of the shorter side, within what frames really are.
    const moulding = Math.min(0.14, Math.max(0.04, Math.min(width, height) * 0.07))
    const [outerW, outerH] = [width + 2 * moulding, height + 2 * moulding]
    mesh.moulding(GOLD, outerW / 2, outerH / 2, moulding, FRAME_DEPTH)
    mesh.box(BACKING, [0, 0, CANVAS_DEPTH / 2], [width, height, CANVAS_DEPTH])
    mesh.picture(width, height, CANVAS_DEPTH + 0.0005)
    dimensions = [outerW, outerH, FRAME_DEPTH]
  } else {
    mesh.box(BACKING, [0, 0, SLAB_DEPTH / 2], [width, height, SLAB_DEPTH])
    mesh.picture(width, height, SLAB_DEPTH + 0.0005)
    dimensions = [width, height, SLAB_DEPTH]
  }
  const thumbnail = await sharp(texture)
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer()
  return { glb: mesh.toGlb(texture), thumbnail, dimensions: dimensions.map(round) as never }
}

const round = (value: number) => Math.round(value * 1000) / 1000

type Material = 0 | 1 | 2
const GOLD: Material = 0
const BACKING: Material = 1
const PICTURE: Material = 2

/** Triangles per material, written as one glTF mesh with a primitive each. */
class MeshBuilder {
  private parts = new Map<Material, { positions: number[]; normals: number[]; uvs: number[] }>()

  private part(material: Material) {
    let part = this.parts.get(material)
    if (!part) this.parts.set(material, (part = { positions: [], normals: [], uvs: [] }))
    return part
  }

  /**
   * One quad (two triangles), corners counter-clockwise seen from `normal`
   * (or from each corner's own normal, `normals`).
   */
  private quad(
    material: Material,
    corners: number[][],
    normal: number[],
    uvs?: number[][],
    normals?: number[][],
  ) {
    const part = this.part(material)
    for (const index of [0, 1, 2, 0, 2, 3]) {
      part.positions.push(...corners[index]!)
      part.normals.push(...(normals?.[index] ?? normal))
      if (uvs) part.uvs.push(...uvs[index]!)
    }
  }

  /**
   * A frame: `FRAME_PROFILE` swept round a rectangle (outer half-sizes
   * `halfW`, `halfH`), `width` wide and `depth` deep, back on z = 0. Each
   * profile point is a rectangle inset from the outer edge, so the four
   * sides meet in mitred corners by construction.
   */
  moulding(material: Material, halfW: number, halfH: number, width: number, depth: number) {
    // The profile in its own plane: u outwards (0 at the outer edge), z up.
    const points = FRAME_PROFILE.map(([inset, z, smooth]) => ({
      u: -inset * width,
      z: z * depth,
      smooth,
    }))
    // Walked inner-back, over the top, to outer-back: the outside is on the
    // left of each segment, its normal the tangent turned a quarter.
    const segmentNormals = points.slice(1).map((point, index) => {
      const [du, dz] = [point.u - points[index]!.u, point.z - points[index]!.z]
      const length = Math.hypot(du, dz)
      return [-dz / length, du / length]
    })
    const normalAt = (index: number, segment: number) => {
      const own = segmentNormals[segment]!
      const other = segmentNormals[index === segment ? segment - 1 : segment + 1]
      if (!points[index]!.smooth || !other) return own
      const [nu, nz] = [own[0]! + other[0]!, own[1]! + other[1]!]
      const length = Math.hypot(nu, nz)
      return [nu / length, nz / length]
    }
    // Each side: its outward direction and the direction along it.
    const sides = [
      { out: [0, 1], along: [1, 0], outHalf: halfH, alongHalf: halfW },
      { out: [1, 0], along: [0, -1], outHalf: halfW, alongHalf: halfH },
      { out: [0, -1], along: [-1, 0], outHalf: halfH, alongHalf: halfW },
      { out: [-1, 0], along: [0, 1], outHalf: halfW, alongHalf: halfH },
    ]
    for (const { out, along, outHalf, alongHalf } of sides) {
      const at = (u: number, z: number, end: 1 | -1) => [
        out[0]! * (outHalf + u) + end * along[0]! * (alongHalf + u),
        out[1]! * (outHalf + u) + end * along[1]! * (alongHalf + u),
        z,
      ]
      const turned = ([nu, nz]: number[]) => [out[0]! * nu!, out[1]! * nu!, nz!]
      for (let segment = 0; segment < points.length - 1; segment++) {
        const [a, b] = [points[segment]!, points[segment + 1]!]
        const [na, nb] = [
          turned(normalAt(segment, segment)),
          turned(normalAt(segment + 1, segment)),
        ]
        this.quad(
          material,
          [at(a.u, a.z, -1), at(a.u, a.z, 1), at(b.u, b.z, 1), at(b.u, b.z, -1)],
          turned(segmentNormals[segment]!),
          undefined,
          [na, na, nb, nb],
        )
      }
      // The back, against the wall.
      const [inner, outer] = [points[0]!, points.at(-1)!]
      this.quad(
        material,
        [at(outer.u, 0, -1), at(outer.u, 0, 1), at(inner.u, 0, 1), at(inner.u, 0, -1)],
        [0, 0, -1],
      )
    }
  }

  /** An axis-aligned box: centre and size. */
  box(material: Material, [cx, cy, cz]: number[], [sx, sy, sz]: number[]) {
    const [x0, x1, y0, y1, z0, z1] = [
      cx! - sx! / 2,
      cx! + sx! / 2,
      cy! - sy! / 2,
      cy! + sy! / 2,
      cz! - sz! / 2,
      cz! + sz! / 2,
    ]
    const faces: [number[][], number[]][] = [
      [
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        [0, 0, 1],
      ],
      [
        [
          [x1, y0, z0],
          [x0, y0, z0],
          [x0, y1, z0],
          [x1, y1, z0],
        ],
        [0, 0, -1],
      ],
      [
        [
          [x1, y0, z1],
          [x1, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
        ],
        [1, 0, 0],
      ],
      [
        [
          [x0, y0, z0],
          [x0, y0, z1],
          [x0, y1, z1],
          [x0, y1, z0],
        ],
        [-1, 0, 0],
      ],
      [
        [
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
        [0, 1, 0],
      ],
      [
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
          [x0, y0, z1],
        ],
        [0, -1, 0],
      ],
    ]
    for (const [corners, normal] of faces) this.quad(material, corners, normal)
  }

  /** The picture on a plane facing +Z at depth `z` (glTF UVs: v grows downwards). */
  picture(width: number, height: number, z: number) {
    const [x, y] = [width / 2, height / 2]
    this.quad(
      PICTURE,
      [
        [-x, -y, z],
        [x, -y, z],
        [x, y, z],
        [-x, y, z],
      ],
      [0, 0, 1],
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    )
  }

  /** The binary glTF: one node, one mesh, the JPEG embedded. */
  toGlb(jpeg: Buffer): Buffer {
    const chunks: Buffer[] = []
    let offset = 0
    const bufferViews: object[] = []
    const accessors: object[] = []
    const add = (bytes: Buffer, target?: number) => {
      const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)])
      bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target })
      chunks.push(padded)
      offset += padded.length
      return bufferViews.length - 1
    }
    const floats = (values: number[], type: 'VEC2' | 'VEC3', bounds = false) => {
      const size = type === 'VEC2' ? 2 : 3
      const view = add(Buffer.from(new Float32Array(values).buffer), 34962)
      const min = Array.from({ length: size }, (_, axis) =>
        Math.min(...values.filter((_, index) => index % size === axis)),
      )
      const max = Array.from({ length: size }, (_, axis) =>
        Math.max(...values.filter((_, index) => index % size === axis)),
      )
      accessors.push({
        bufferView: view,
        componentType: 5126,
        count: values.length / size,
        type,
        ...(bounds && { min, max }),
      })
      return accessors.length - 1
    }
    const primitives = [...this.parts].map(([material, part]) => ({
      material,
      attributes: {
        POSITION: floats(part.positions, 'VEC3', true),
        NORMAL: floats(part.normals, 'VEC3'),
        ...(part.uvs.length && { TEXCOORD_0: floats(part.uvs, 'VEC2') }),
      },
    }))
    const image = add(jpeg)
    const json = {
      asset: { version: '2.0', generator: 'ArtAround flat artwork model' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: 'artwork' }],
      meshes: [{ primitives }],
      materials: [
        {
          name: 'gilded frame',
          pbrMetallicRoughness: {
            baseColorFactor: [0.72, 0.55, 0.3, 1],
            // Moderately metallic: still gold under the viewer's plain lights.
            metallicFactor: 0.4,
            roughnessFactor: 0.45,
          },
        },
        {
          name: 'backing',
          pbrMetallicRoughness: {
            baseColorFactor: [0.35, 0.3, 0.25, 1],
            metallicFactor: 0,
            roughnessFactor: 0.9,
          },
        },
        {
          name: 'picture',
          pbrMetallicRoughness: {
            baseColorTexture: { index: 0 },
            metallicFactor: 0,
            roughnessFactor: 0.8,
          },
        },
      ],
      textures: [{ source: 0, sampler: 0 }],
      samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
      images: [{ bufferView: image, mimeType: 'image/jpeg' }],
      buffers: [{ byteLength: offset }],
      bufferViews,
      accessors,
    }
    const text = Buffer.from(JSON.stringify(json))
    const jsonChunk = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
    const binChunk = Buffer.concat(chunks)
    const header = Buffer.alloc(12)
    header.writeUInt32LE(0x46546c67, 0) // "glTF"
    header.writeUInt32LE(2, 4)
    header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)
    const chunkHeader = (length: number, type: number) => {
      const bytes = Buffer.alloc(8)
      bytes.writeUInt32LE(length, 0)
      bytes.writeUInt32LE(type, 4)
      return bytes
    }
    return Buffer.concat([
      header,
      chunkHeader(jsonChunk.length, 0x4e4f534a), // "JSON"
      jsonChunk,
      chunkHeader(binChunk.length, 0x004e4942), // "BIN"
      binChunk,
    ])
  }
}
