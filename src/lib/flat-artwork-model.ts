import sharp from 'sharp'
import type { FlatSurface } from '@/lib/wikidata-artwork'

/**
 * The 3D model of a flat work (a painting, a fresco, a tapestry…), built
 * from its own picture instead of by Mint: Mint reads a painting's picture
 * as a scene and models the figures in it (The Night Watch came out as two
 * standing men). The model is the work as it hangs: its picture on the
 * front of a canvas, in a gilded frame (`framed`), or on a thin slab
 * (`bare`: a fresco, a tapestry, a mosaic). It costs no credits, is ready at
 * once, and is exactly the work.
 *
 * Geometry is generated, not a stock frame stretched to fit, so the frame's
 * moulding keeps its width whatever the work's proportions. The file is a
 * hand-written binary glTF (a few boxes and one JPEG texture: no exporter
 * or DOM needed on the server).
 *
 * Pascal's wall-mounted convention (its own "Picture" item): +Y up, the
 * front facing +Z, the back on z = 0 (against the wall), centred on x and
 * y; the asset is lifted by half its height (`offset`) and `attachTo` is
 * `wall-side` (`src/lib/pascal/object-assets.ts`).
 */

/** The canvas' real height when Wikidata has no size: about an easel painting. */
const DEFAULT_HEIGHT = 0.8
/** Longest side of the texture: sharp enough up close, a few hundred KB. */
export const TEXTURE_SIZE = 2048
const FRAME_DEPTH = 0.05
const CANVAS_DEPTH = 0.03
const SLAB_DEPTH = 0.02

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
    const x = (outerW - moulding) / 2
    const y = (outerH - moulding) / 2
    // Top and bottom span the corners; the sides fit between them.
    mesh.box(GOLD, [0, y, FRAME_DEPTH / 2], [outerW, moulding, FRAME_DEPTH])
    mesh.box(GOLD, [0, -y, FRAME_DEPTH / 2], [outerW, moulding, FRAME_DEPTH])
    mesh.box(GOLD, [-x, 0, FRAME_DEPTH / 2], [moulding, height, FRAME_DEPTH])
    mesh.box(GOLD, [x, 0, FRAME_DEPTH / 2], [moulding, height, FRAME_DEPTH])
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

  /** One quad (two triangles), corners counter-clockwise seen from `normal`. */
  private quad(material: Material, corners: number[][], normal: number[], uvs?: number[][]) {
    const part = this.part(material)
    for (const index of [0, 1, 2, 0, 2, 3]) {
      part.positions.push(...corners[index]!)
      part.normals.push(...normal)
      if (uvs) part.uvs.push(...uvs[index]!)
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
