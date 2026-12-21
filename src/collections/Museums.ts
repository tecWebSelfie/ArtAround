/**
 * Payload collections `museums`, `museumThumbnails` and `museumMaps`. A museum holds
 * its Pascal map, staff, opening hours and location; hooks keep its objects index,
 * palette, tours' visitable stops and search rows in step with map saves. Feature:
 * Museums / Museum map editor; see docs/permissions-and-editing.md and docs/museum-location.md.
 */

import { MUSEUM_NAME_MAX_LENGTH } from '@/lib/text-limits'
import { LISTED_TOURS } from '@/features/permissions/lib/visibility'
import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionAfterDeleteHook,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type Field,
  type FieldAccess,
  type JSONField,
  type PayloadRequest,
} from 'payload'
import { fieldAffectsData } from 'payload/shared'
import { OpeningHours } from '../fields/OpeningHours'
import { TicketInfo } from '../fields/TicketInfo'

import {
  anyone,
  asId,
  authenticated,
  forgetMuseumRoles,
  hasRank,
  isSuperAdmin,
  museumScoped,
  rankIn,
  superAdminOnly,
} from '@/access/museumRoles'
import { editorial } from '@/fields/editorial'
import { MUSEUM_FUNCTION_CURATOR, MUSEUM_FUNCTION_DIRECTOR } from '@/fields/MuseumFunction'
import { richTextFromHtml, richTextHtmlInput } from '@/fields/richTextHtml'
import { SocialLinks } from '@/fields/SocialLinks'
import { curatorForbiddenChanges } from '@/features/map-editor/lib/map-permissions'
import { mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import {
  hangsOnWall,
  upgradeDefaultModelNode,
  usesDefaultModel,
} from '@/features/object-models/lib/object-assets'
import { HEX } from '@/features/museums/lib/museum-color'
import {
  museumPalette,
  nearestAllowed,
  reservedHue,
  type ReservedHue,
} from '@/features/museums/lib/museum-palette'
import { relationshipIds } from '@/lib/relationship-ids'
import {
  resyncSearchDocuments,
  searchSyncAfterChange,
  searchSyncAfterDelete,
} from '@/features/search/lib/sync'
// Import attribute: native ESM (Playwright's loader for e2e helpers that
// import the Payload config) refuses a JSON module without it.
import navMeshSchema from '@/features/tour-navigation/lib/navmesh.schema.json' with { type: 'json' }
import { museumObjectId, museumPlacedObjects } from '@/features/tour-navigation/lib/tour-navigation'
import {
  decodeNavGeometry,
  isEncodedNavGeometry,
  navBuildKey,
} from '@/features/tour-navigation/lib/nav-geometry-codec'
import { NAVMESH_QUEUE } from '@/features/tour-navigation/lib/visitor-navmeshes'
import { validateBuildJson } from '@pascal-app/core'
import { refreshVisitableStops } from '@/features/tour-navigation/lib/visitable-stops'
import type { Museum } from '@/payload-types'
import { phoneNumberField } from 'payload-phone-number-plugin'
import { imageUpload } from '../fields/imageUpload'

/**
 * Museums are run by one director and their curators (per-museum roles in
 * `user-museum-memberships`):
 * - a super admin opens a museum (and is its director until appointing
 *   one): museums are not self-service, see `access.create`;
 * - the director edits everything about it;
 * - curators edit only the map, and inside it only the placement of catalog
 *   objects: the map fields are open to curators (every other field is
 *   director-only) and `guardCuratorMapEdits` rejects any other scene change
 *   (services, entrances/exits, structure are the director's).
 */

const directorOfThisMuseum: FieldAccess<Museum> = async ({ req, id, doc }) =>
  isSuperAdmin(req) || hasRank(await rankIn(req, String(doc?.id ?? id)), MUSEUM_FUNCTION_DIRECTOR)

/** Lock a metadata field to the museum's director (create is governed by collection access). */
const directorOnly = <T extends Field>(field: T): T =>
  fieldAffectsData(field)
    ? ({ ...field, access: { ...field.access, update: directorOfThisMuseum } } as T)
    : field

// Mongo ObjectIds only: placeholder ids from fixtures must not reach a relationship query.
const OBJECT_ID = /^[a-f\d]{24}$/i

/**
 * `brandColor` is the director's one input for the museum's theme; `palette`
 * (10 shades, `lib/museum-palette.ts`) is derived from it here, once per save,
 * so visitors never pay for the color math and the stored result stays
 * stable. A save that does not touch `brandColor` (a curator placing objects,
 * a metadata edit) keeps the stored palette, and a client-written palette is
 * never accepted.
 */
const syncMuseumPalette: CollectionBeforeChangeHook<Museum> = ({ data, originalDoc }) => {
  const brand = data.brandColor?.trim().toLowerCase()
  // Untouched or unchanged (the admin form resends every field): keep the
  // stored palette instead of recomputing it.
  if (data.brandColor === undefined || (brand || null) === (originalDoc?.brandColor ?? null)) {
    delete data.palette
    return data
  }
  data.brandColor = brand || null
  // `validate` on the field already rejected a malformed or reserved color.
  data.palette = brand ? museumPalette(brand).palette : []
  return data
}

/** Field `validate`: a #rrggbb color the app can give to its buttons. */
const validateBrandColor = (value: string | null | undefined) => {
  if (!value) return true
  if (!HEX.test(value)) return 'Use a six-digit hex color such as #1b2a4a.'
  const reserved = reservedHue(value)
  return reserved ? `${RESERVED_MESSAGE[reserved]} Try ${nearestAllowed(value)}.` : true
}

const RESERVED_MESSAGE: Record<ReservedHue, string> = {
  destructive: 'Red marks the actions that delete something, so it cannot be a museum color.',
  paid: 'Orange marks paid contents, so it cannot be a museum color.',
}

/**
 * `objects` is a derived index of the Pascal map: an object is exhibited by a
 * museum when the saved scene places its catalog asset. Keeping it as a real
 * relationship makes "museums of an object" queryable for access control and
 * the `objects.museums` join, while the map stays the single source of truth.
 */
const syncMuseumObjects: CollectionBeforeChangeHook<Museum> = async ({ data, req }) => {
  if (data.map === undefined) {
    // Never accept a client-written index: only a map save recomputes it.
    delete data.objects
    return data
  }
  const nodes = (data.map as { nodes?: Record<string, unknown> } | null)?.nodes ?? {}
  const placed = [
    ...new Set(
      Object.values(nodes)
        .map(museumObjectId)
        .filter((id): id is string => !!id),
    ),
  ].filter((id) => OBJECT_ID.test(id))
  // Objects placed with the default standee (no Mint model at placement time)
  // or hung on a wall (a flat work, whose model may have changed since) need
  // their model populated so the current one can replace it.
  const pendingDefault = Object.values(nodes).some((node) => {
    const asset = museumObjectId(node)
      ? (node as { asset?: { src?: unknown; attachTo?: unknown } }).asset
      : null
    return asset ? usesDefaultModel(asset) || hangsOnWall(asset) : false
  })
  const { docs } = placed.length
    ? await req.payload.find({
        collection: 'objects',
        where: { id: { in: placed } },
        select: pendingDefault ? { name: true, model: true, thumbnail: true } : {},
        depth: pendingDefault ? 1 : 0,
        pagination: false,
        req,
      })
    : { docs: [] }
  data.objects = docs.map((object) => String(object.id))
  if (pendingDefault) {
    // Swap the current model into standee and wall nodes; position, rotation and the
    // object ID are kept, so tours and the derived index are unaffected.
    // Runs after `guardCuratorMapEdits`, and only touches museum-object nodes,
    // which curators may change anyway.
    const byId = new Map(docs.map((object) => [String(object.id), object]))
    for (const [nodeId, node] of Object.entries(nodes)) {
      const object = byId.get(museumObjectId(node) ?? '')
      if (object)
        nodes[nodeId] = upgradeDefaultModelNode(node as { asset?: Record<string, unknown> }, object)
    }
  }
  return data
}

/**
 * Curators may save the map only to place, move or remove catalog objects.
 * Runs before `syncMuseumObjects` so a rejected save never reindexes.
 */
const guardCuratorMapEdits: CollectionBeforeChangeHook<Museum> = async ({
  data,
  req,
  originalDoc,
}) => {
  if (data.map === undefined || !originalDoc || !req.user || isSuperAdmin(req)) return data
  if (hasRank(await rankIn(req, String(originalDoc.id)), MUSEUM_FUNCTION_DIRECTOR)) return data
  const forbidden = curatorForbiddenChanges(originalDoc.map, data.map)
  if (forbidden.length) {
    throw new APIError(
      'Curators can only place, move or remove objects on the map. Services, entrances, exits and the building are managed by the director.',
      403,
      { nodes: forbidden },
    )
  }
  return data
}

/** A map validation issue as text: a message, or a schema issue with its node and path. */
function describeMapIssue(
  issue: string | { nodeId: string; path: string; message: string } | undefined,
) {
  if (!issue) return ''
  if (typeof issue === 'string') return issue
  return `${issue.nodeId} ${issue.path}: ${issue.message}`
}

/**
 * A map the navigation can't read is refused on save (N66): one door with,
 * say, `swingAngle: "abc"` made `validateBuildJson` reject the whole scene,
 * and the 3D map, the plan and the route vanished for every visitor. The
 * editor never writes such values; REST and imported configurations can.
 * Checked only when the map changes, so a museum whose stored map predates a
 * schema change can still save its other fields.
 */
const validateChangedMap: CollectionBeforeChangeHook<Museum> = ({ data, originalDoc, req }) => {
  // Trusted server code (seed, boot tasks, specs that simulate a map an older
  // schema stored) writes through the Local API, like the request type guard.
  if (req.payloadAPI === 'local') return data
  if (data.map === undefined || data.map === null) return data
  if (originalDoc && JSON.stringify(data.map) === JSON.stringify(originalDoc.map)) return data
  const result = validateBuildJson(data.map)
  if (result.parsed) return data
  const issue = result.errors[0]?.message ?? result.schemaIssues[0]
  const detail = describeMapIssue(issue)
  const sentence = detail ? `: ${detail.replace(/\.$/, '')}` : ''
  throw new APIError(`The map is not valid${sentence}.`, 400, null, true)
}

/** The creator of a museum becomes its (single) director. */
const appointCreatorAsDirector: CollectionAfterChangeHook<Museum> = async ({
  doc,
  req,
  operation,
}) => {
  if (operation !== 'create' || !req.user) return doc
  // Trusted Local API write (bypasses membership access, which never grants
  // the director seat).
  await req.payload.create({
    collection: 'user-museum-memberships',
    data: { user: req.user.id, museum: doc.id, role: MUSEUM_FUNCTION_DIRECTOR },
    req,
  })
  forgetMuseumRoles(req)
  return doc
}

/**
 * The contents of `objectIds` and those contents' authors: one batched read
 * of the objects, then one of their contents (search rows to refresh).
 */
async function contentsAndAuthorsOf(req: PayloadRequest, objectIds: string[]) {
  if (!objectIds.length) return { contentIds: [], authorIds: [] }
  const objects = await req.payload.find({
    collection: 'objects',
    where: { id: { in: objectIds } },
    select: { contents: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const contentIds = [
    ...new Set(objects.docs.flatMap((object) => relationshipIds(object.contents))),
  ]
  if (!contentIds.length) return { contentIds, authorIds: [] }
  const contents = await req.payload.find({
    collection: 'contents',
    where: { id: { in: contentIds } },
    select: { author: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const authorIds = [...new Set(contents.docs.flatMap((content) => asId(content.author) ?? []))]
  return { contentIds, authorIds }
}

/**
 * Refreshes the search documents of a museum's tours, objects, the contents of
 * the objects whose placement changed and those contents' authors (docs/search.md):
 * the museum has its own document, but its name and city are also part of the
 * search text of its tours and exhibited objects. Tours point at their museum
 * (`tours.museum`), so they are looked up; objects come from the map-derived
 * `museums.objects`, old and new values together so an object removed from the
 * map loses the museum's city too.
 */
async function refreshMuseumDependents({
  doc,
  previousDoc,
  req,
}: {
  doc: Museum
  previousDoc?: Museum
  req: PayloadRequest
}) {
  try {
    const tours = await req.payload.find({
      collection: 'tours',
      where: { museum: { equals: doc.id } },
      select: {},
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
    const objectIds = [...relationshipIds(doc.objects), ...relationshipIds(previousDoc?.objects)]
    // Contents (and their authors' user rows) take `museum_id`/`museum_name`
    // from the museums that exhibit their object, so they follow the objects
    // whose placement changed (added or removed); a rename or a delete
    // changes the museum's text on every one of its objects.
    const before = new Set(relationshipIds(previousDoc?.objects))
    const after = new Set(relationshipIds(doc.objects))
    const renamed =
      !previousDoc ||
      previousDoc.name !== doc.name ||
      previousDoc.location?.city !== doc.location?.city
    const contentObjectIds = renamed
      ? objectIds
      : objectIds.filter((id) => before.has(id) !== after.has(id))
    const { contentIds, authorIds } = await contentsAndAuthorsOf(req, contentObjectIds)
    await Promise.all([
      resyncSearchDocuments({
        payload: req.payload,
        collection: 'tours',
        ids: tours.docs.map((tour) => String(tour.id)),
        req,
      }),
      resyncSearchDocuments({ payload: req.payload, collection: 'objects', ids: objectIds, req }),
      resyncSearchDocuments({
        payload: req.payload,
        collection: 'contents',
        ids: contentIds,
        req,
      }),
      resyncSearchDocuments({
        payload: req.payload,
        collection: 'users',
        ids: authorIds,
        req,
      }),
    ])
  } catch (error) {
    // Search is derived data: a failure here must not roll back the museum save.
    req.payload.logger.error({
      err: error,
      msg: `Could not refresh dependent search rows for museum ${doc.id}`,
    })
  }
}

/**
 * A museum's map decides which tour stops are visitable (a stop whose object
 * is off the map is unavailable), so when the placed objects change its tours
 * recompute their stored `visitableStops` (src/features/tour-navigation/lib/visitable-stops.ts). Only
 * when the placement actually changed (a rename or an opening-hours save
 * costs nothing), and before `refreshSearchAfterChange` so the search rows it
 * rebuilds already know which tours became (un)listed. Derived data: a
 * failure is logged, never fails the museum save.
 */
const refreshToursVisitableStops: CollectionAfterChangeHook<Museum> = async ({
  data,
  doc,
  previousDoc,
  operation,
  req,
}) => {
  // Cheap first: a save that doesn't send the map (a rename, opening hours)
  // can't change the placement. A map save is parsed even when the derived
  // `objects` index is unchanged: a map that no longer parses keeps the same
  // index (`syncMuseumObjects` reads the raw nodes) but leaves no placement
  // to check (`museumPlacedObjects` returns null: every stop counts as
  // visitable, as with no map), and back.
  if (operation === 'create' || data.map === undefined) return doc
  const before = museumPlacedObjects(previousDoc)
  const after = museumPlacedObjects(doc)
  const same =
    before === after ||
    (before !== null &&
      after !== null &&
      before.size === after.size &&
      [...before].every((id) => after.has(id)))
  if (same) return doc
  try {
    await refreshVisitableStops({
      payload: req.payload,
      req,
      where: { museum: { equals: String(doc.id) } },
    })
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Could not refresh the visitable stops of the tours of museum ${doc.id}`,
    })
  }
  return doc
}

const refreshSearchAfterChange: CollectionAfterChangeHook<Museum> = async (args) => {
  await refreshMuseumDependents(args)
  return args.doc
}

const refreshSearchAfterDelete: CollectionAfterDeleteHook<Museum> = async ({ doc, req }) => {
  await refreshMuseumDependents({ doc, req })
  return doc
}

/** An afterDelete hook that deletes the deleted museum's rows of `collection`. */
const deleteRowsOfDeletedMuseum =
  (
    collection: 'tours' | 'user-museum-memberships' | 'museum-nav-geometries',
  ): CollectionAfterDeleteHook<Museum> =>
  async ({ id, req }) => {
    await req.payload.delete({
      collection,
      where: { museum: { equals: String(id) } },
      req,
      overrideAccess: true,
    })
  }

/**
 * A tour belongs to one museum (`tours.museum`, required) and only makes
 * sense inside it: its stops are that museum's works, its route that
 * museum's map. Deleting a museum deletes its tours too, in the same
 * request (their own `afterDelete` removes their quiz questions), so no
 * tour is left pointing at nothing, which broke its page.
 */
const deleteToursOfDeletedMuseum = deleteRowsOfDeletedMuseum('tours')

/**
 * Staff rows (`user-museum-memberships`) only make sense inside their museum:
 * left behind they kept giving the ex-staff a Curator/Director badge
 * (`highestStatus`, `curatorOf`, joins computed from these rows) and passing
 * `anyMuseumStaff` for a museum that no longer exists. They go with it, in the
 * same request; the membership collection's own `afterDelete` drops the cached
 * roles. Rows orphaned by earlier deletes are not cleaned up here.
 */
const deleteMembershipsOfDeletedMuseum = deleteRowsOfDeletedMuseum('user-museum-memberships')

/**
 * Encoded walkable triangles past this many characters are refused: their
 * document must stay under MongoDB's 16 MB, and a museum's real geometry is a
 * small fraction of it.
 */
const MAX_NAV_GEOMETRY_CHARS = 12_000_000

/**
 * A build `processing` for longer than this was left by a server that died
 * mid-build (a build takes 10-20 s): Payload never takes it back, so it no
 * longer counts as waiting and the next save replaces it.
 */
const STALE_BUILD_MS = 10 * 60_000

/** Triangles a save brought, checked and keyed, for `queueNavMeshBuild`. */
type AcceptedNavGeometry = { encoded: { positions: string; indices: string }; hash: string }
const ACCEPTED_NAV_GEOMETRY = 'acceptedNavGeometry'

/**
 * The map editor sends the walkable triangles of the map it saves
 * (`navGeometry`, virtual: never stored on the museum). Checked and keyed
 * here (`navBuildKey`), before the museum is written; stored and built by
 * `queueNavMeshBuild` once the write succeeded. Runs after
 * `guardCuratorMapEdits`: a curator may send them with an object placement,
 * as the editor always does.
 */
const acceptNavGeometry: CollectionBeforeChangeHook<Museum> = async ({
  data,
  originalDoc,
  req,
}) => {
  const encoded = (data as { navGeometry?: unknown }).navGeometry
  delete (data as { navGeometry?: unknown }).navGeometry
  if (encoded === undefined || encoded === null || !originalDoc) return data
  const malformed = () =>
    new APIError('The navigation geometry sent with the map is malformed.', 400)
  if (!isEncodedNavGeometry(encoded)) throw malformed()
  if (encoded.positions.length + encoded.indices.length > MAX_NAV_GEOMETRY_CHARS) {
    throw new APIError('The map is too large to build its visitor routes.', 413)
  }
  const geometry = decodeNavGeometry(encoded)
  if (!geometry) throw malformed()
  // The stairs and lifts the build joins floors with: the map being saved.
  const hash = await navBuildKey(geometry, mapNodes(data.map ?? originalDoc.map) ?? {})
  req.context[ACCEPTED_NAV_GEOMETRY] = {
    encoded: { positions: encoded.positions, indices: encoded.indices },
    hash,
  } satisfies AcceptedNavGeometry
  return data
}

/**
 * Stores the triangles `acceptNavGeometry` accepted (`museum-nav-geometries`)
 * and queues a `buildMuseumNavMeshes` job, after the museum write succeeded:
 * a save that fails (validation runs after the beforeChange hooks) keeps the
 * previous triangles and build. Nothing is built when the museum's navmeshes
 * and the stored triangles both come from this build key, or when a build of
 * it is still waiting or running. Otherwise the builds still waiting for this
 * museum are dropped (only the latest save counts), in the same request.
 * A failed build is queued again by the next save that sends the triangles.
 */
const queueNavMeshBuild: CollectionAfterChangeHook<Museum> = async ({ doc, req }) => {
  const accepted = req.context[ACCEPTED_NAV_GEOMETRY] as AcceptedNavGeometry | undefined
  if (!accepted) return doc
  delete req.context[ACCEPTED_NAV_GEOMETRY]
  const { encoded, hash } = accepted
  const museum = String(doc.id)
  const builds = {
    taskSlug: { equals: 'buildMuseumNavMeshes' },
    'input.museumId': { equals: museum },
  }
  const staleBefore = new Date(Date.now() - STALE_BUILD_MS).toISOString()
  const [{ docs: stored }, { totalDocs: waiting }] = await Promise.all([
    req.payload.find({
      collection: 'museum-nav-geometries',
      where: { museum: { equals: museum } },
      limit: 1,
      depth: 0,
      select: { hash: true },
      overrideAccess: true,
      req,
    }),
    req.payload.count({
      collection: 'payload-jobs',
      where: {
        and: [
          builds,
          { completedAt: { exists: false } },
          { hasError: { not_equals: true } },
          // Queued, or running on a live server.
          {
            or: [
              { processing: { not_equals: true } },
              { updatedAt: { greater_than: staleBefore } },
            ],
          },
        ],
      },
      overrideAccess: true,
      req,
    }),
  ])
  const storedHash = stored[0]?.hash
  // An undo while the previous change still builds: the stored triangles
  // are that change's, so the saved map must be built again.
  if (storedHash === hash && (doc.navMeshSource === hash || waiting > 0)) return doc
  const write = { data: { museum, ...encoded, hash }, depth: 0, overrideAccess: true, req }
  await (stored[0]
    ? req.payload.update({ collection: 'museum-nav-geometries', id: stored[0].id, ...write })
    : req.payload.create({ collection: 'museum-nav-geometries', ...write }))
  // Only the latest save counts: the builds still queued, and any left
  // running by a dead server, go (one running now finishes, then this one
  // builds the latest triangles). Done here rather than with Payload's
  // `supersedes`, which deletes outside the request's transaction.
  await req.payload.delete({
    collection: 'payload-jobs',
    where: {
      and: [
        builds,
        { completedAt: { exists: false } },
        { or: [{ processing: { not_equals: true } }, { updatedAt: { less_than: staleBefore } }] },
      ],
    },
    overrideAccess: true,
    req,
  })
  await req.payload.jobs.queue({
    task: 'buildMuseumNavMeshes',
    input: { museumId: museum },
    queue: NAVMESH_QUEUE,
    req,
  })
  return doc
}

/** An afterChange hook skipped when only the navmesh job wrote (`navMeshBuild`). */
const unlessNavMeshBuild =
  (hook: CollectionAfterChangeHook<Museum>): CollectionAfterChangeHook<Museum> =>
  (args) =>
    args.req.context.navMeshBuild ? args.doc : hook(args)

/** A deleted museum's walkable triangles go with it. */
const deleteNavGeometryOfDeletedMuseum = deleteRowsOfDeletedMuseum('museum-nav-geometries')

export const Museums: CollectionConfig = {
  slug: 'museums',
  access: {
    // The catalog is public; editing follows the per-museum hierarchy.
    read: anyone,
    // Only super admins open a museum (then appoint its director). A museum
    // makes its staff curators of every work placed on its map, and the
    // works are shared by all museums: a self-made museum gave anyone
    // moderation and paid-body access over other authors' contents (N15),
    // and staff rights over the global subjects (N44).
    create: superAdminOnly,
    // Curators pass collection-level update; field access narrows them to the map.
    update: museumScoped(MUSEUM_FUNCTION_CURATOR),
    delete: museumScoped(MUSEUM_FUNCTION_DIRECTOR),
  },
  hooks: {
    beforeValidate: [richTextFromHtml(['description'])],
    // Who may change what first (403), then whether the new map is readable (400).
    beforeChange: [
      guardCuratorMapEdits,
      validateChangedMap,
      acceptNavGeometry,
      syncMuseumObjects,
      syncMuseumPalette,
    ],
    afterChange: [
      appointCreatorAsDirector,
      queueNavMeshBuild,
      refreshToursVisitableStops,
      // The museum's own row, then its tours and objects (name and city are
      // part of their search text). Nothing of that changes when the
      // navmesh job stores its result.
      unlessNavMeshBuild(searchSyncAfterChange('museums') as CollectionAfterChangeHook<Museum>),
      unlessNavMeshBuild(refreshSearchAfterChange),
    ],
    afterDelete: [
      searchSyncAfterDelete('museums'),
      refreshSearchAfterDelete,
      deleteToursOfDeletedMuseum,
      deleteMembershipsOfDeletedMuseum,
      deleteNavGeometryOfDeletedMuseum,
    ],
  },
  fields: [
    ...[
      {
        name: 'name',
        type: 'text',
        required: true,
        maxLength: MUSEUM_NAME_MAX_LENGTH,
      } satisfies Field,
      editorial({ name: 'description', type: 'richText', required: false }),
      richTextHtmlInput('description'),
      editorial({ name: 'shortDescription', type: 'text', required: true, maxLength: 100 }),
      {
        // Accessibility is one block: a single flag used for catalog filters
        // plus the features shown on the museum page and the wheelchair route
        // (`navMeshWheelchair`). The old virtual checkbox persisted nothing, so
        // `accessibility.isAccessible` is the source of truth.
        name: 'accessibility',
        type: 'group',
        required: false,
        admin: {
          description: 'Step-free access and the services available to visitors with disabilities.',
        },
        fields: [
          {
            name: 'isAccessible',
            type: 'checkbox',
            required: true,
            defaultValue: false,
            index: true,
            admin: {
              description: 'Step-free access to the main visit route (used for catalog filters).',
            },
          },
          { name: 'stepFreeEntrance', type: 'checkbox', defaultValue: false },
          { name: 'elevator', type: 'checkbox', defaultValue: false },
          { name: 'accessibleBathrooms', type: 'checkbox', defaultValue: false },
          { name: 'tactilePaths', type: 'checkbox', defaultValue: false },
          { name: 'audioGuides', type: 'checkbox', defaultValue: false },
          { name: 'signLanguage', type: 'checkbox', defaultValue: false },
          { name: 'serviceAnimals', type: 'checkbox', defaultValue: false },
          editorial({ name: 'notes', type: 'textarea', required: false, maxLength: 500 }),
        ],
      } satisfies Field,
      phoneNumberField({
        name: 'phone',
        required: false,
      }),
      {
        name: 'email',
        type: 'email',
        required: false,
      } satisfies Field,
      SocialLinks,
      {
        name: 'news',
        type: 'array',
        required: false,
        fields: [
          editorial({ name: 'title', type: 'text', required: true }),
          editorial({ name: 'content', type: 'textarea', required: true }),
          {
            name: 'date',
            type: 'date',
            required: true,
          },
        ],
      } satisfies Field,
      {
        name: 'thumbnails',
        type: 'upload',
        relationTo: 'museumThumbnails',
        hasMany: true,
        required: false,
        minRows: 1,
        maxRows: 6,
      } satisfies Field,
      OpeningHours,
      TicketInfo,
      {
        name: 'location',
        type: 'group',
        required: true,
        fields: [
          {
            name: 'address',
            type: 'text',
            required: true,
          },
          {
            name: 'city',
            type: 'text',
            required: true,
            index: true,
          },
          {
            name: 'region',
            type: 'text',
            required: false,
          },
          {
            name: 'postalCode',
            type: 'text',
            required: false,
          },
          {
            name: 'country',
            type: 'text',
            required: false,
            defaultValue: 'IT',
            admin: { description: 'ISO 3166-1 alpha-2 code, e.g. "IT".' },
          },
          {
            name: 'latlng',
            type: 'point',
            // Public museum coordinates must survive Payload reads; hide only the admin control.
            admin: { hidden: true },
            required: true,
          },
        ],
      } satisfies Field,
      {
        name: 'categories',
        type: 'relationship',
        relationTo: 'museumCategories',
        hasMany: true,
        required: false,
        index: true,
        admin: {
          description: 'Taxonomy tags used to group and filter the museum catalog.',
        },
      } satisfies Field,
      {
        // The museum's theme (DESIGN.md → The Museum Primary Rule). One
        // color: `syncMuseumPalette` derives the scale from it, and the
        // frontend form (`MuseumAppearanceForm`) previews the result.
        name: 'brandColor',
        type: 'text',
        required: false,
        validate: validateBrandColor,
        admin: {
          description:
            'The museum color as #rrggbb. Buttons, links and highlights use it while visitors are in this museum; very light colors are darkened to stay readable.',
        },
      } satisfies Field,
    ].map(directorOnly),
    {
      // Derived from `map` by `syncMuseumObjects`; read-only everywhere else.
      name: 'objects',
      type: 'relationship',
      relationTo: 'objects',
      hasMany: true,
      required: false,
      index: true,
      admin: { readOnly: true },
    },
    {
      // Derived from `brandColor` by `syncMuseumPalette`; read-only everywhere
      // else. Ten hex shades, light to dark, read by the frontend theme.
      name: 'palette',
      type: 'text',
      hasMany: true,
      required: false,
      admin: { readOnly: true },
    },
    {
      // Reverse of `tours.museum`: the tours the museum page offers, without
      // one visitor's own tours (`LISTED_TOURS`: planned visits, visit copies),
      // which would fill the list with everyone's "30 minutes, only the highlights".
      name: 'tours',
      type: 'join',
      collection: 'tours',
      on: 'museum',
      where: LISTED_TOURS,
      // Payload populates a join's docs at most 1 level deep by default, so
      // the tours' covers stayed bare ids in the museum page's tour deck. The
      // page narrows the tours to `TOUR_CARD_POPULATE` (src/features/tours/lib/tour-summary.ts).
      maxDepth: 2,
    },
    {
      // Director, curators and verified creators of this museum.
      name: 'staff',
      type: 'join',
      collection: 'user-museum-memberships',
      on: 'museum',
    },
    {
      name: 'map',
      type: 'json', // it is a pascal-editor json map representation
      required: false,
    },
    {
      // Write-only input of the map editor's save: the map's walkable
      // triangles (`acceptNavGeometry`), never stored here.
      name: 'navGeometry',
      type: 'json',
      virtual: true,
      admin: { hidden: true },
      access: { read: () => false },
    },
    {
      // The build key (`navBuildKey`) the stored navmeshes come from,
      // written by the `buildMuseumNavMeshes` job; the editor compares it
      // with what it sent to show whether visitors' routes are up to date.
      name: 'navMeshSource',
      type: 'text',
      admin: { readOnly: true },
      access: { create: () => false, update: () => false },
    },
    {
      // Built on the server (`buildMuseumNavMeshes`) or by the seed, never
      // sent by a client.
      name: 'navMesh',
      type: 'json',
      required: false,
      access: { create: () => false, update: () => false },
      jsonSchema: {
        fileMatch: ['*'],
        uri: 'https://artaround.local/schemas/navmesh.json',
        schema: navMeshSchema as NonNullable<JSONField['jsonSchema']>['schema'],
      },
    },
    {
      // Older maps have only the walking mesh until they are saved again.
      name: 'navMeshWheelchair',
      type: 'json',
      required: false,
      access: { create: () => false, update: () => false },
      jsonSchema: {
        fileMatch: ['*'],
        uri: 'https://artaround.local/schemas/navmesh-wheelchair.json',
        schema: navMeshSchema as NonNullable<JSONField['jsonSchema']>['schema'],
      },
    },
  ],
}

export const MuseumThumbnails: CollectionConfig = {
  slug: 'museumThumbnails',
  // Card and cover widths derived on upload (src/fields/imageUpload.ts).
  upload: imageUpload,
  access: {
    read: anyone,
    create: authenticated,
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  fields: [
    // No default: on a localized field Payload returns the default for every
    // language without a translation yet, so the Italian museum page named its
    // cover "Museum thumbnail image". Every upload sends its own alt.
    editorial({
      name: 'alt',
      type: 'text',
      required: true,
    }),
  ],
}

export const MuseumMaps: CollectionConfig = {
  slug: 'museumMaps',
  // Exactly what the map-creation toolbar's file input offers (floor plan
  // as SVG or raster); Payload validates SVG content when mimeTypes is set (N36).
  upload: {
    mimeTypes: ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'],
  },
  access: {
    read: anyone,
    create: authenticated,
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  fields: [],
}
