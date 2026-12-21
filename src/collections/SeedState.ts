import type { CollectionConfig } from 'payload'

/**
 * The protected seed's per-museum marker (`scripts/seed-map-state.ts`): the
 * version and hashes of the map the seed last wrote. The seed alone reads and
 * writes it, through the Local API; nobody reaches it from the admin or REST,
 * and a map saved from the editor never updates it -- that is what protects
 * staff edits from the next seed run.
 */
export const SeedState: CollectionConfig = {
  slug: 'seedState',
  admin: { hidden: true, useAsTitle: 'museumKey' },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    {
      name: 'museumKey',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'The seed key of the museum (borghese, demo_pinacoteca, …).' },
    },
    { name: 'mapVersion', type: 'number', required: true },
    { name: 'structureHash', type: 'text', required: true },
    { name: 'placementsHash', type: 'text', required: true },
  ],
}
