/**
 * Tour navigation: the compact form in which the map editor sends a museum's
 * walkable triangles (`collectNavGeometry`, read from the scene Pascal has
 * mounted) to the server, where the `buildMuseumNavMeshes` job turns them
 * into the two visitor navmeshes. The browser can collect the triangles in a
 * moment, but building the meshes takes 10-19 s and over 1.5 GB on a
 * multi-floor map, so it runs on the server, off the editor's autosave.
 *
 * Positions travel as float32 (Three's own precision, far finer than the
 * navmesh's centimetre cells) and indices as uint32, both base64: a fraction
 * of their JSON size. `hash` names a geometry, so an autosave that changed no
 * walkable surface (a label, a service, a camera move) sends nothing and
 * queues nothing. Isomorphic: Web Crypto, `btoa` and `atob` exist in browsers
 * and in Node.
 */

import type { SoloNavMeshInput } from 'navcat/blocks'

/** Walkable triangles as the editor sends them and the server stores them. */
export type EncodedNavGeometry = {
  /** Base64 of a float32 array: x, y, z of each vertex, world space. */
  positions: string
  /** Base64 of a uint32 array: three vertex indices per triangle. */
  indices: string
}

/** The base64 of `bytes`, chunked: `String.fromCharCode` takes no huge spread. */
function toBase64(bytes: Uint8Array) {
  let binary = ''
  const CHUNK = 0x8000
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK))
  }
  return btoa(binary)
}

function fromBase64(text: string) {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function encodeNavGeometry({ positions, indices }: SoloNavMeshInput): EncodedNavGeometry {
  const floats = Float32Array.from(positions)
  const ints = Uint32Array.from(indices)
  return {
    positions: toBase64(new Uint8Array(floats.buffer)),
    indices: toBase64(new Uint8Array(ints.buffer)),
  }
}

/**
 * The triangles back, or null when the payload is not a well-formed geometry
 * (the server never trusts the client's shape: a truncated array, an index
 * past the last vertex).
 */
export function decodeNavGeometry(encoded: unknown): SoloNavMeshInput | null {
  if (!isEncodedNavGeometry(encoded)) return null
  let positionBytes: Uint8Array
  let indexBytes: Uint8Array
  try {
    positionBytes = fromBase64(encoded.positions)
    indexBytes = fromBase64(encoded.indices)
  } catch {
    return null
  }
  // Whole vertices (3 floats of 4 bytes) and whole triangles (3 uint32).
  if (positionBytes.length % 12 !== 0 || indexBytes.length % 12 !== 0) return null
  const positions = new Float32Array(positionBytes.buffer)
  const indices = new Uint32Array(indexBytes.buffer)
  const vertices = positions.length / 3
  for (const index of indices) if (index >= vertices) return null
  for (const value of positions) if (!Number.isFinite(value)) return null
  return { positions, indices }
}

export function isEncodedNavGeometry(value: unknown): value is EncodedNavGeometry {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as EncodedNavGeometry).positions === 'string' &&
    typeof (value as EncodedNavGeometry).indices === 'string'
  )
}

/** A name for a geometry: SHA-256 (hex) of its encoded arrays. */
export async function navGeometryHash({ positions, indices }: EncodedNavGeometry) {
  const bytes = new TextEncoder().encode(`${positions}:${indices}`)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
