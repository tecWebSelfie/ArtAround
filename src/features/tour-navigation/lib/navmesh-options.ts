/**
 * Tour navigation: navcat build options for the two visitor profiles (pedestrian,
 * wheelchair). Shared by the map editor's save, `features/map/lib/utils.ts`, the
 * demo-museum seed script and test fixtures, so every navmesh is built the same way.
 */

import type { SoloNavMeshOptions } from 'navcat/blocks'

/** Metre-based visitor profiles used when the editor saves both route networks. */
const profiles = {
  pedestrian: { radius: 0.25, climb: 0.17, slope: 35 },
  // 4.8°, not 4.57°: an 8 % ramp (4.574°) must pass; stairs never count
  // (they are off-mesh connections, `floor-connections.ts`).
  wheelchair: { radius: 0.35, climb: 0.02, slope: 4.8 },
} as const

export type MuseumNavMeshProfile = keyof typeof profiles

function optionsFor(profile: MuseumNavMeshProfile): SoloNavMeshOptions {
  const { radius, climb, slope } = profiles[profile]
  const cellSize = 0.025
  // NavCat caps compact-span clearance at 255 voxels; 5 mm cannot represent
  // the required 2 m (400 voxels) and produces empty meshes. 1 cm can.
  const cellHeight = 0.01
  return {
    cellSize,
    cellHeight,
    walkableRadiusWorld: radius,
    walkableRadiusVoxels: Math.ceil(radius / cellSize),
    walkableClimbWorld: climb,
    walkableClimbVoxels: Math.ceil(climb / cellHeight),
    walkableHeightWorld: 2,
    walkableHeightVoxels: Math.ceil(2 / cellHeight),
    walkableSlopeAngleDegrees: slope,
    borderSize: 0,
    minRegionArea: 8,
    mergeRegionArea: 20,
    maxSimplificationError: 1.3,
    maxEdgeLength: 12,
    maxVerticesPerPoly: 5,
    detailSampleDistance: cellSize * 6,
    detailSampleMaxError: cellHeight,
  }
}

export const museumNavMeshOptions = optionsFor('pedestrian')
export const wheelchairNavMeshOptions = optionsFor('wheelchair')
