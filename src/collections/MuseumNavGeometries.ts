import type { CollectionConfig } from 'payload'

/**
 * The walkable triangles of each museum's map, as the map editor last sent
 * them (`nav-geometry-codec.ts`), one document per museum: the input of the
 * `buildMuseumNavMeshes` job, which turns them into the museum's two visitor
 * navmeshes. Kept out of the museum document, which already carries the map
 * and both navmeshes (up to 5 MB of MongoDB's 16 MB limit) and is read by
 * every visitor. Written by the museum's `acceptNavGeometry` hook and read by
 * the job, both through the Local API: nobody reaches it from the admin or
 * REST.
 */
export const MuseumNavGeometries: CollectionConfig = {
  slug: 'museum-nav-geometries',
  admin: { hidden: true },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    {
      name: 'museum',
      type: 'relationship',
      relationTo: 'museums',
      required: true,
      unique: true,
      index: true,
    },
    // Base64 float32 x, y, z per vertex and uint32 triangle indices. Not
    // required: a map with nothing to walk on stores empty strings, which
    // Payload's required check would refuse.
    { name: 'positions', type: 'textarea' },
    { name: 'indices', type: 'textarea' },
    // `navBuildKey` of these triangles and the map's stairs and lifts: the
    // museum's `navMeshSource` once built.
    { name: 'hash', type: 'text', required: true },
  ],
}
