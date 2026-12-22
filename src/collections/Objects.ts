/**
 * Payload collections `objects` (works on exhibit), `objectsThumbnails` and
 * `objectsModels` (3D models). Carries the 3D-model generation endpoints
 * (`src/endpoints/objectModelGeneration.ts`), Wikidata links to subjects and the
 * museum-map cleanup when a work is deleted. Feature: Objects / Object 3D models.
 */

import { dropVariantsOfChangedObject } from '@/features/content-expansion/lib/stale-variants'
import { WORK_NAME_MAX_LENGTH } from '@/lib/text-limits'
import {
  anyMuseumStaff,
  anyone,
  authenticated,
  isSuperAdmin,
  superAdminOnly,
} from '@/access/museumRoles'
import { editorial } from '@/fields/editorial'
import { uniqueWikidataId, wikidataIdField } from '@/fields/wikidataId'
import { WIKIDATA_QUEUE } from '@/features/subjects/lib/wikidata'
import { refreshVisitableStopsOfContents } from '@/features/tour-navigation/lib/visitable-stops'
import {
  resyncSearchDocuments,
  resyncToursIncluding,
  searchSyncAfterChange,
  searchSyncAfterDelete,
} from '@/features/search/lib/sync'
import { relationshipIds } from '@/lib/relationship-ids'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'
import { OBJECT_ID } from '@/features/museums/lib/museum-cookie'
import { serializePerKey } from '@/lib/serialize-per-key'
import { withoutObjectNodes } from '@/features/object-models/lib/object-assets'
import { objectModelGenerationEndpoints } from '@/endpoints/objectModelGeneration'
import { queueAutomaticModelGeneration } from '@/features/object-models/lib/automatic-model-generation'
import { Object } from '@/payload-types'
import type {
  Access,
  Field,
  FieldAccess,
  PayloadRequest,
  RelationshipFieldValidation,
} from 'payload'
import { extractID, relationship } from 'payload/shared'
import { CollectionAfterChangeHook, CollectionConfig } from 'payload'
import { imageUpload } from '../fields/imageUpload'

/**
 * Objects live in the app catalog independently of any museum: a museum
 * exhibits an object when its map places it (`museums.objects`), and the same
 * object (or a copy of it) may be exhibited by several museums.
 *
 * Curators and directors create objects, and the creator (`createdBy`,
 * filled by the RBAC plugin's `targetCollections` hook) owns it: only the
 * owner edits its data (name, description, media, 3D model). How a museum
 * manages the object — placing, moving or removing it on its map — lives on
 * the museum document and is governed there, so exhibiting staff never need
 * write access to the object itself.
 *
 * Objects are never deleted by museum staff: the catalog doubles as a
 * long-lived database of objects, and an object no museum shows today may be
 * exhibited again. Taking it off a map only removes it from that museum
 * (`museums.objects` is recomputed); deletion is a super-admin operation.
 */
const ownerOrSuperAdmin: Access = ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  return { createdBy: { equals: String(req.user.id) } }
}

/**
 * A content is about exactly one object: it may appear in the `contents` of at
 * most one object (`contents.objects` is a single-object join, and navigation
 * routes a content to "its" object). Saving an object that lists a content
 * already attached elsewhere is rejected with the other object's name, so the
 * editor detaches it there first instead of silently moving it.
 */
const validateExclusiveContents: RelationshipFieldValidation = async (value, options) => {
  const base = await relationship(value, options)
  if (base !== true) return base
  const { req, id } = options
  const selected = [value ?? []]
    .flat()
    .map((entry) => String(extractID(entry as never)))
    .filter(Boolean)
  if (!selected.length || !req?.payload) return true
  const { docs } = await req.payload.find({
    collection: 'objects',
    where: {
      and: [{ contents: { in: selected } }, ...(id ? [{ id: { not_equals: id } }] : [])],
    },
    select: { name: true },
    depth: 0,
    limit: 1,
    req,
  })
  const other = docs[0]
  return other
    ? `A content can belong to one object only: one of these is already attached to "${other.name}".`
    : true
}

/**
 * A work's name and artist are part of the search documents of its contents
 * and of the tours that include them (`src/features/search/lib/documents.ts`), so
 * searching "Caravaggio" on the home finds the tours that show his works. The
 * relation is authored here, so this object's save refreshes those rows: for
 * the contents it has now and had before, so a detached content loses the work.
 */
async function refreshWorkSearchRows({
  req,
  doc,
  previousDoc,
}: {
  req: PayloadRequest
  doc: Object
  previousDoc?: Object | null
}) {
  const contentIds = [
    ...new Set([...relationshipIds(doc.contents), ...relationshipIds(previousDoc?.contents)]),
  ]
  if (!contentIds.length) return
  try {
    // One after the other: both write through `req`'s transaction, and a
    // MongoDB session does not take concurrent operations reliably.
    await resyncSearchDocuments({
      payload: req.payload,
      collection: 'contents',
      ids: contentIds,
      req,
    })
    await resyncToursIncluding({ payload: req.payload, contentIds, req })
  } catch (error) {
    // Search is derived data: never fail the object save over it.
    req.payload.logger.error({
      err: error,
      msg: `Could not refresh work search rows for ${doc.id}`,
    })
  }
}

/**
 * Serializes the museum-map cleanup of deleted works. Payload runs a bulk
 * delete's afterDelete hooks (and concurrent requests) in parallel, and each
 * would otherwise save its own copy of the map, the last write winning and
 * resurrecting the other works' nodes. Deletions of works are rare, so one
 * key for every museum is fine.
 */
const withMapCleanupLock = <T>(task: () => Promise<T>) =>
  serializePerKey('museum-map-cleanup', task)

export const Objects: CollectionConfig = {
  slug: 'objects',
  access: {
    read: anyone,
    create: anyMuseumStaff,
    update: ownerOrSuperAdmin,
    delete: superAdminOnly,
  },
  fields: [
    editorial({ name: 'name', type: 'text', required: true, maxLength: WORK_NAME_MAX_LENGTH }),
    editorial({ name: 'description', type: 'textarea', required: false, maxLength: 500 }),
    {
      // Reverse of the map-derived `museums.objects` index.
      name: 'museums',
      type: 'join',
      collection: 'museums',
      on: 'objects',
      // Two levels: the object page's museum row needs the museum's
      // `thumbnails` populated (`loadObjectRelated` reads it at depth 2). A
      // join's default (1) left them bare ids, so the row showed no picture.
      maxDepth: 2,
    },
    editorial({ name: 'artist', type: 'text', required: false, maxLength: 120 }),
    // Universal identifier of the work (src/features/subjects/lib/wikidata.ts). Setting it
    // links the work to its author, movement and events (`importWikidataSubjects`).
    wikidataIdField('Wikidata item of the work, e.g. Q1103801. Fills author, movement and events.'),
    {
      // The museum's own inventory number: local to the museum, not universal.
      name: 'inventoryNumber',
      type: 'text',
      required: false,
      maxLength: 60,
    },
    ...(
      [
        ['creators', 'person', 'Who made the work.'],
        ['movements', 'movement', 'Movement or style the work belongs to.'],
        ['events', 'event', 'Events the work took part in.'],
      ] as const
    ).map(([name, kind, description]): Field => ({
      name,
      type: 'relationship',
      relationTo: 'subjects',
      hasMany: true,
      required: false,
      // Only subjects of the matching kind (`subjects.kind`).
      filterOptions: { kind: { equals: kind } },
      admin: { description },
    })),
    editorial({
      name: 'dating',
      type: 'text',
      required: false,
      maxLength: 80,
      admin: { description: 'Free-form date or period, e.g. "c. 1510" or "16th century".' },
    }),
    editorial({
      name: 'provenance',
      type: 'textarea',
      required: false,
      maxLength: 1000,
      admin: { description: 'Ownership history, excavations, donations.' },
    }),
    {
      // Conservation state lives in one block so the (public) state and the
      // internal notes never drift apart.
      name: 'condition',
      type: 'group',
      required: false,
      admin: { description: 'Conservation state and restoration notes for this object.' },
      fields: [
        {
          name: 'state',
          type: 'select',
          required: false,
          options: [
            { label: 'Excellent', value: 'excellent' },
            { label: 'Good', value: 'good' },
            { label: 'Fair', value: 'fair' },
            { label: 'Poor', value: 'poor' },
            { label: 'Under restoration', value: 'restoration' },
          ],
        },
        editorial({
          name: 'notes',
          type: 'textarea',
          required: false,
          maxLength: 500,
          admin: { description: 'Damage, past restorations, handling requirements.' },
        }),
      ],
    },
    editorial({ name: 'creditLine', type: 'text', required: false, maxLength: 200 }),
    {
      name: 'rights',
      type: 'text',
      required: false,
      admin: {
        description:
          'Licence or rights statement for images and reproductions, e.g. "CC BY-SA 4.0".',
      },
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'museumCategories',
      hasMany: true,
      required: false,
      index: true,
    },
    {
      // The authored object → content relation (ordered). Exclusive per
      // content: see `validateExclusiveContents`. May be empty: deleting a
      // work's last content leaves the work without any (N81).
      name: 'contents',
      type: 'relationship',
      relationTo: 'contents',
      hasMany: true,
      required: false,
      validate: validateExclusiveContents,
    },
    {
      name: 'thumbnail',
      type: 'upload',
      relationTo: 'objectsThumbnails',
      required: false,
    },
    {
      // A painting or other flat work, marked by its curator: its 3D model is
      // then built from its picture and hung on a wall, never generated by
      // Mint (`src/features/object-models/lib/flat-artwork.ts`). Wikidata finds most famous works
      // by itself; this covers the rest (a local painter, a generic title),
      // with the thumbnail as the picture, or a blank canvas until there is
      // one. The size, when given, wins over Wikidata's.
      name: 'flatWork',
      type: 'group',
      admin: {
        description:
          'For a painting or another flat work: its 3D model is its picture (from Wikidata, or else the thumbnail) at its real size, hung on a wall.',
      },
      fields: [
        {
          name: 'surface',
          type: 'select',
          required: false,
          options: [
            { label: 'Painting, drawing or print, in a frame', value: 'framed' },
            { label: 'Without a frame: fresco, tapestry, mosaic', value: 'bare' },
          ],
        },
        {
          name: 'height',
          type: 'number',
          min: 1,
          admin: { description: 'Centimetres, without the frame.' },
        },
        {
          name: 'width',
          type: 'number',
          min: 1,
          admin: { description: 'Centimetres, without the frame.' },
        },
      ],
    },
    {
      name: 'model',
      type: 'upload',
      relationTo: 'objectsModels',
      required: false,
    },
  ],
  hooks: {
    beforeValidate: [uniqueWikidataId('objects')],
    afterChange: [
      // Which contents the work lists decides whether a tour's stop is about
      // an object at all: the tours of the contents added or removed
      // recompute their visitable stops (src/features/tour-navigation/lib/visitable-stops.ts).
      async ({ req, doc, previousDoc }) => {
        const before = relationshipIds(previousDoc?.contents)
        const after = relationshipIds(doc.contents)
        if (before.length === after.length && before.every((id) => after.includes(id))) return
        await refreshVisitableStopsOfContents({
          payload: req.payload,
          req,
          // Only the added or removed contents can change a tour's stops.
          contentIds: [
            ...before.filter((id) => !after.includes(id)),
            ...after.filter((id) => !before.includes(id)),
          ],
        })
      },
      // The saved "Tell me more" texts were written from the old description.
      dropVariantsOfChangedObject,
      // Only what the rows embed: the name, the artist and the contents.
      async ({ req, doc, previousDoc }) => {
        if (
          doc.name === previousDoc?.name &&
          doc.artist === previousDoc?.artist &&
          relationshipIds(doc.contents).join() === relationshipIds(previousDoc?.contents).join()
        ) {
          return
        }
        await refreshWorkSearchRows({ req, doc, previousDoc })
      },
      // A new or changed Wikidata id: link the author, movement and events.
      async ({ req, doc, previousDoc, context }) => {
        if (context.skipWikidataImport || !doc.wikidataId) return
        if (doc.wikidataId === previousDoc?.wikidataId) return
        await req.payload.jobs.queue({
          task: 'importWikidataSubjects',
          input: { objectId: String(doc.id) },
          queue: WIKIDATA_QUEUE,
          req,
        })
      },
      // The automatic 3D model, generated once (src/features/object-models/lib/automatic-model-generation.ts).
      queueAutomaticModelGeneration,
      // Indexes the work (name, artist, description, the museums showing it).
      searchSyncAfterChange('objects'),
    ] satisfies CollectionAfterChangeHook<Object>[],
    // A deleted work leaves its contents' and tours' rows: the work's own
    // document goes (its name is part of their text too).
    afterDelete: [
      // Its contents are about no object any more: their tours drop those stops.
      ({ req, doc }) =>
        refreshVisitableStopsOfContents({
          payload: req.payload,
          req,
          contentIds: relationshipIds(doc.contents),
        }),
      // Its nodes leave the museum maps that placed it: the derived
      // `museums.objects` index finds them, and the map save recomputes the
      // index, the tours' visitable stops and the search rows as any edit does.
      ({ req, doc }) =>
        withMapCleanupLock(async () => {
          // The lookup and the saves all run inside the lock, so a concurrent
          // delete of another work has already saved its map (and the index)
          // by the time this one reads it.
          const { docs } = await req.payload.find({
            collection: 'museums',
            where: { objects: { contains: doc.id } },
            select: { map: true },
            depth: 0,
            pagination: false,
            req,
          })
          for (const museum of docs) {
            const map = museum.map as { nodes?: Record<string, unknown> } | null
            if (!map?.nodes) continue
            // Also drop the nodes of every other work that is already gone:
            // saving this map recomputes `museums.objects` from the works that
            // still exist, so a sibling deleted in the same bulk request is
            // no longer in the index and its own hook would not find the map.
            const placed = [
              ...new Set(
                // `Object` is the imported payload type here, hence globalThis.
                globalThis.Object.values(map.nodes)
                  .map(museumObjectId)
                  .filter((id): id is string => !!id && OBJECT_ID.test(id)),
              ),
            ]
            const { docs: existing } = await req.payload.find({
              collection: 'objects',
              where: { id: { in: placed } },
              select: {},
              depth: 0,
              pagination: false,
              req,
            })
            const alive = new Set(existing.map((object) => String(object.id)))
            let next = { ...map, nodes: map.nodes }
            for (const id of new Set([String(doc.id), ...placed.filter((id) => !alive.has(id))]))
              next = withoutObjectNodes(next, id)
            if (next.nodes === map.nodes) continue
            await req.payload.update({
              collection: 'museums',
              id: museum.id,
              data: { map: next },
              depth: 0,
              req,
            })
          }
        }),
      searchSyncAfterDelete('objects'),
      ({ req, doc }) =>
        refreshWorkSearchRows({ req, doc: { ...doc, contents: [] }, previousDoc: doc }),
    ],
  },
  endpoints: objectModelGenerationEndpoints,
}

// Uploads: public assets of a public catalog, created by any logged-in editor.
const uploadAccess = {
  read: anyone,
  create: authenticated,
  update: superAdminOnly,
  delete: superAdminOnly,
}

export const ObjectsThumbnails: CollectionConfig = {
  slug: 'objectsThumbnails',
  // Card and cover widths derived on upload (src/fields/imageUpload.ts).
  upload: imageUpload,
  access: uploadAccess,
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
}

/**
 * Fields only the server writes: the model jobs (`flat-artwork.ts`, the Mint
 * tasks) go through the Local API, which skips field access. Over REST a
 * placeholder flag or hanging measures would be copied onto the wall nodes of
 * every museum map exhibiting the object at its next save (N84).
 */
const superAdminField: FieldAccess = ({ req }) => isSuperAdmin(req)
const serverWritten = { create: superAdminField, update: superAdminField }
/** Largest hanging measure accepted, in metres: no wall work comes near it. */
const MAX_MOUNTING_METRES = 20

export const ObjectsModels: CollectionConfig = {
  slug: 'objectsModels',
  upload: {
    mimeTypes: ['model/gltf-binary'],
  },
  access: uploadAccess,
  fields: [
    {
      name: 'userGenerated',
      type: 'checkbox',
      required: true,
      // Manual uploads are human by definition; the Mint workflow sets
      // `false` explicitly on the docs it creates.
      defaultValue: true,
    },
    {
      name: 'mintModelId',
      type: 'text',
      // Accounting trail: which Mint asset produced this file.
      required: false,
    },
    {
      name: 'mintOperationId',
      type: 'text',
      // Accounting trail: which Mint operation (and thus which poll/log entry)
      // generated it.
      required: false,
    },
    {
      name: 'thumbnail',
      type: 'relationship',
      relationTo: 'objectsThumbnails',
    },
    {
      // A flat work's model, built from this item's picture
      // (`src/features/object-models/lib/flat-artwork.ts`): its trail, and what rebuilds are matched
      // on. Empty when built from the object's own thumbnail.
      name: 'wikidataId',
      type: 'text',
      required: false,
    },
    {
      // A flat work's blank canvas, built while it has no picture
      // (`src/features/object-models/lib/flat-artwork.ts`): the automatic flow replaces it once a
      // photo is added.
      name: 'placeholder',
      type: 'checkbox',
      defaultValue: false,
      access: serverWritten,
      admin: { readOnly: true },
    },
    {
      // How Pascal places the model (`objectAsset`): set for a flat work,
      // which hangs on a wall at its real size. Mint models have none and
      // stand on the floor.
      name: 'mounting',
      type: 'group',
      access: serverWritten,
      fields: [
        { name: 'attachTo', type: 'select', options: ['wall-side'] },
        ...(['width', 'height', 'depth'] as const).map((name) => ({
          name,
          type: 'number' as const,
          min: 0,
          max: MAX_MOUNTING_METRES,
          admin: { description: 'Metres' },
        })),
      ],
    },
  ],
}
