/**
 * Payload collection `subjects`: people, movements and events a work relates to,
 * usually imported from Wikidata by the `importWikidataSubjects` task. Changes
 * refresh the search rows that use them. Feature: Subjects and Wikidata
 * (docs/subjects-and-wikidata.md).
 */

import { anyMuseumStaff, superAdminOnly } from '@/access/museumRoles'
import { editorial } from '@/fields/editorial'
import { uniqueWikidataId, wikidataIdField } from '@/fields/wikidataId'
import { relationshipIds } from '@/lib/relationship-ids'
import { resyncSearchDocuments, resyncToursIncluding } from '@/features/search/lib/sync'
import type { Subject } from '@/payload-types'
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
} from 'payload'

/**
 * What a work is related to without being a thing on the map: the people who
 * made it, the movement or style it belongs to, the events it took part in
 * (requirement 5 of `docs/plan/requisiti-18-33.md`). Kept apart from
 * `objects`, which are physical pieces placed on a museum map, so map,
 * navigation and QR code never meet a painter.
 *
 * Works link here through `objects.creators`, `movements` and `events`;
 * contents can be about a subject too (`subjects.contents`, read back on
 * contents as the `subjects` join), e.g. an item about Parmigianino.
 * Subjects with a Wikidata id are usually created by the
 * `importWikidataSubjects` task when a work gets its own id.
 */

/**
 * Refreshes the search rows that depend on this relation.
 *
 * `subject_ids` in the index (`src/features/search/lib/documents.ts`) is read backwards
 * from `subjects.contents`, so linking or unlinking a content must rebuild that
 * content's row and the tours that stop at it — otherwise `?subject=` would keep
 * listing a content the subject no longer mentions.
 */
const refreshSearchAfterChange: CollectionAfterChangeHook<Subject> = async ({
  doc,
  previousDoc,
  req,
}) => {
  const contentIds = [
    ...new Set([...relationshipIds(doc.contents), ...relationshipIds(previousDoc?.contents)]),
  ]
  if (contentIds.length > 0) {
    await Promise.all([
      resyncSearchDocuments({ payload: req.payload, collection: 'contents', ids: contentIds, req }),
      resyncToursIncluding({ payload: req.payload, contentIds, req }),
    ])
  }
  return doc
}

const refreshSearchAfterDelete: CollectionAfterDeleteHook<Subject> = async ({ doc, req }) => {
  const contentIds = relationshipIds(doc.contents)
  if (contentIds.length > 0) {
    await Promise.all([
      resyncSearchDocuments({ payload: req.payload, collection: 'contents', ids: contentIds, req }),
      resyncToursIncluding({ payload: req.payload, contentIds, req }),
    ])
  }
  return doc
}

export const Subjects: CollectionConfig = {
  slug: 'subjects',
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'kind', 'wikidataId'] },
  access: {
    read: () => true,
    // Museum staff add subjects when linking works; subjects are shared by
    // every museum, so only super admins change one (N44). The Wikidata
    // import writes with `overrideAccess`.
    create: anyMuseumStaff,
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  hooks: {
    beforeValidate: [uniqueWikidataId('subjects')],
    afterChange: [refreshSearchAfterChange],
    afterDelete: [refreshSearchAfterDelete],
  },
  fields: [
    {
      name: 'kind',
      type: 'select',
      required: true,
      options: [
        { label: 'Person', value: 'person' },
        { label: 'Movement or style', value: 'movement' },
        { label: 'Event', value: 'event' },
      ],
    },
    editorial({ name: 'name', type: 'text', required: true }),
    editorial({ name: 'description', type: 'textarea', required: false, maxLength: 500 }),
    // Universal identifier; the current id when Wikidata merged the item.
    wikidataIdField('Wikidata item, e.g. Q5597 for Raphael.'),
    {
      // A Commons file name, not an upload: shown from Commons through
      // next/image with its attribution (src/lib/commons.ts).
      name: 'image',
      type: 'text',
      required: false,
      admin: {
        description:
          'Wikimedia Commons file name, e.g. "Raffaello Sanzio.jpg". Filled from Wikidata (P18) on import.',
      },
    },
    {
      // Contents about this subject (an item about an artist, a style…).
      name: 'contents',
      type: 'relationship',
      relationTo: 'contents',
      hasMany: true,
      required: false,
    },
    {
      // Metadata only: names and descriptions came from Wikidata.
      name: 'importedFromWikidata',
      type: 'checkbox',
      defaultValue: false,
      admin: { readOnly: true },
    },
  ],
}
