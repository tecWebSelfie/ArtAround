/**
 * Payload collections `tours` (exported as `Tour`) and `toursThumbnails`. A tour is an
 * ordered list of contents with visibility, route logistics and an optional quiz;
 * hooks guard stops, rights and visibility and keep search and visitable stops in
 * step. Feature: Tours / Tour navigation; see docs/permissions-and-editing.md.
 */

import { TITLE_MAX_LENGTH } from '@/lib/text-limits'
import { trimText } from '@/fields/trimmed'
import {
  anyone,
  asId,
  authenticated,
  isSuperAdmin,
  museumsWithRank,
  superAdminOnly,
} from '@/access/museumRoles'
import { MUSEUM_FUNCTION_DIRECTOR } from '@/fields/MuseumFunction'
import { minStopsFor } from '@/features/tour-navigation/lib/tour-stops'
import { requestLanguage } from '@/features/translation/lib/request-language'
import { relationship } from 'payload/shared'
import type { Tour as TourType } from '@/payload-types'
import {
  APIError,
  type Access,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type RelationshipFieldValidation,
  type Where,
} from 'payload'
import { nonCommercialConflicts } from '@/features/contents/lib/content-rights'
import { readTours, VISIBILITY_OPTIONS } from '@/features/permissions/lib/visibility'
import { keptDirections } from '@/features/tour-navigation/lib/tour-logistics'
import { isPlacedEntrance } from '@/features/tour-navigation/lib/tour-entrance'
import { mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import {
  computeVisitableContentIds,
  visitableFields,
} from '@/features/tour-navigation/lib/visitable-stops'
import { searchSyncAfterChange, searchSyncAfterDelete } from '@/features/search/lib/sync'
import {
  deleteAttemptsOfDeletedTour,
  deleteQuestionsOfDeletedTour,
  deleteQuestionsRemovedFromQuiz,
  quizQuestionFilterOptions,
  validateQuizQuestions,
} from '@/features/quiz/lib/quiz-ownership'

import { keepRouteFigures } from '@/hooks/keepRouteFigures'
import { docExists } from '@/features/permissions/lib/doc-exists'
import { editorial } from '@/fields/editorial'
import { imageUpload } from '../fields/imageUpload'

const TOURS_COLLECTION_SLUG = 'tours'

/**
 * Tours are user-generated like contents: any logged-in user builds one for a
 * museum, only the author edits it, and the museum's director may remove it.
 * Its price is not stored: it is the sum of the contents the viewer doesn't
 * own yet (`src/features/checkout/lib/price.ts`), so it is computed per viewer.
 */

/**
 * A tour composed by hand needs `MIN_TOUR_STOPS` stops; a planned visit or a
 * visit copy may keep one (`minStopsFor`, `src/features/tour-navigation/lib/tour-stops.ts`). Payload's
 * own relationship checks (required, `minRows`, ids) run first. `data` is
 * the whole tour on update too, so its personal flags are always there.
 *
 * Tours saved before the rule may hold a single stop. Payload validates the
 * whole document on every update (a stored translation, a quiz question's
 * cleanup, a title fix), so the rule only refuses a save that creates such a
 * tour or removes stops from one; an update that leaves the stops as they
 * were goes through, and the editor asks for the second stop next time.
 */
const validateTourStops: RelationshipFieldValidation = async (value, options) => {
  const base = await relationship(value, options)
  if (base !== true) return base
  const stops = Array.isArray(value) ? value.length : 0
  const min = minStopsFor(options.data)
  if (stops >= min) return true
  const before = Array.isArray(options.previousValue) ? options.previousValue.length : 0
  if (options.operation === 'update' && stops >= before) return true
  // In the visitor's language, with the form's own message (`editing`).
  // Loaded only here, on a refused save; outside Next (seed, CLI) the
  // translations may not load, and the English text stands in.
  try {
    const { getT } = await import('@/i18n.server')
    const { t } = await getT('editing', { lng: requestLanguage(options.req) })
    return t('A tour needs at least {{count}} stops', { count: min })
  } catch {
    return `A tour needs at least ${min} stops.`
  }
}

const authorOrSuperAdmin: Access = ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  return { author: { equals: req.user.id } }
}

const authorOrMuseumDirector: Access = async ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  const directed = await museumsWithRank(req, MUSEUM_FUNCTION_DIRECTOR)
  const or: Where[] = [{ author: { equals: req.user.id } }]
  if (directed.length) or.push({ museum: { in: directed } })
  return { or }
}

const assignAuthor: CollectionBeforeChangeHook<TourType> = ({ data, req, operation }) => {
  if (operation !== 'create' || !req.user) return data
  // Clients cannot pick an author: it is always the caller (the `author` field
  // also drops a non-admin's value on create). A super admin may author a tour
  // for someone else from the admin; left empty, the tour is theirs, never
  // ownerless. A visit copy is always its creator's own (`existingVisitCopy`
  // finds it by author to reopen it instead of copying again).
  if (!isSuperAdmin(req) || data.visitCopyOf || !data.author) data.author = req.user.id
  return data
}

/**
 * What a tour may include, checked whenever its stops (or visibility) change,
 * with one read of the stops (`src/features/contents/lib/content-rights.ts`, `visibility.ts`):
 * - a tour that sells contents is commercial use of everything in it, so it
 *   can't include an NC-licensed content of another author;
 * - a public tour can't include private contents: its visitors couldn't read
 *   them. Private tours (a class visit) may mix both;
 * - whatever its visibility, a tour can't list another author's private
 *   content: only that author can read it, so every other visitor (and a
 *   group following the tour) would meet an unavailable stop. Refused at
 *   save, the earliest point; copies drop such stops too (`tour/new`). Only
 *   stops the save ADDS are refused (not in `originalDoc.contents`), like
 *   `validateTourStops`: a tour saved before the rule keeps saving, and its
 *   author's editor flags the stops to fix. The rule follows the tour's
 *   author, not the caller, so a super admin gets no exception.
 * A later price change of a stop doesn't re-check its tours.
 */
const guardTourContents: CollectionBeforeChangeHook<TourType> = async ({
  data,
  req,
  originalDoc,
}) => {
  if (!data.contents && !data.visibility) return data
  const contents = data.contents ?? originalDoc?.contents
  if (!contents?.length) return data
  const author = data.author ?? originalDoc?.author
  const visibility = data.visibility ?? originalDoc?.visibility
  const { docs } = await req.payload.find({
    collection: 'contents',
    where: { id: { in: contents.map(asId).filter(Boolean) } },
    select: { title: true, price: true, license: true, author: true, visibility: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const quote = (list: { title: string }[]) => list.map(({ title }) => `"${title}"`).join(', ')
  const conflicts = nonCommercialConflicts(
    docs.map((doc) => ({ ...doc, author: asId(doc.author) })),
    author ? asId(author) : null,
  )
  if (conflicts.length) {
    // Quote only the titles the caller may read: another author's private
    // content is counted, never named (the private checks below do the same).
    const named = conflicts.filter((doc) => doc.visibility !== 'private')
    const unnamed = conflicts.length - named.length
    const list = [quote(named), unnamed ? `${unnamed} private` : ''].filter(Boolean).join(', ')
    throw new APIError(
      `A tour with paid contents can't include non-commercial (NC) contents of other authors: ${list}.`,
      400,
    )
  }
  const hidden = visibility === 'private' ? [] : docs.filter((doc) => doc.visibility === 'private')
  if (hidden.length) {
    // Title only the author's own private contents: another author's title is
    // exactly what a private content hides from this caller.
    const own = hidden.filter((doc) => author && asId(doc.author) === asId(author))
    throw new APIError(
      `A public tour can't include private contents${own.length ? `: ${quote(own)}` : ` (${hidden.length})`}. Make the tour private or the contents public.`,
      400,
    )
  }
  const before = new Set((originalDoc?.contents ?? []).map(asId))
  const others = docs.filter(
    (doc) =>
      doc.visibility === 'private' &&
      !before.has(String(doc.id)) &&
      // A tour with no author can't own anything: its private stops are refused.
      (!author || asId(doc.author) !== asId(author)),
  )
  if (others.length) {
    // No titles: they belong to private contents the caller can't read, and an
    // error that quoted them would disclose exactly what the refusal protects.
    throw new APIError(
      `A tour can't include private contents of other authors (${others.length}). Only their author can read them: remove them or ask the author to make them public.`,
      400,
    )
  }
  return data
}

/**
 * A stop's directions leave with the stop: removing a content from the tour
 * drops its note, so a later re-add starts without a stale one.
 */
const pruneDirections: CollectionBeforeChangeHook<TourType> = ({ data, originalDoc }) => {
  if (!data.contents && !data.directions) return data
  const contents = data.contents ?? originalDoc?.contents ?? []
  data.directions = keptDirections(data.directions ?? originalDoc?.directions, contents)
  return data
}

/**
 * `museum` is required but Payload only checks it is present: a malformed id
 * made the hooks below throw a bare 500 (BSONError) and a nonexistent or
 * deleted museum was saved, leaving a tour pointing at nothing (nothing ever
 * cleans it up: `deleteToursOfDeletedMuseum` only runs on deletion). Refuse
 * both with a 400, first in the chain so no later hook queries a bad id. Only
 * when the museum is set or changed: an unchanged museum costs no read.
 */
const checkMuseumExists: CollectionBeforeChangeHook<TourType> = async ({
  data,
  req,
  originalDoc,
}) => {
  if (data.museum === undefined || data.museum === null) return data
  const museumId = asId(data.museum)
  if (museumId && museumId === asId(originalDoc?.museum)) return data
  if (!(await docExists(req, 'museums', museumId)))
    throw new APIError("The tour's museum doesn't exist.", 400)
  return data
}

/**
 * Keeps the stored visitable stops (`visitableStops`, `visitableContents`)
 * true to the tour's own data: recomputed when the tour is created or its
 * stops, museum or author change, or when it has none yet (saved before the
 * field existed). Whatever a client sends for them is dropped first, so only
 * the server writes them (the fields also deny create/update access). The
 * other triggers (museum map, object contents, content visibility/deletion)
 * live in their collections and call `refreshVisitableStops`
 * (`src/features/tour-navigation/lib/visitable-stops.ts`). Last in the chain, so it sees the stops
 * `guardTourContents` accepted and the author `assignAuthor` set.
 */
const syncVisitableStops: CollectionBeforeChangeHook<TourType> = async ({
  data,
  req,
  originalDoc,
  operation,
}) => {
  delete data.visitableStops
  delete data.visitableContents
  const changes =
    data.contents !== undefined || data.museum !== undefined || data.author !== undefined
  if (operation === 'update' && !changes && originalDoc?.visitableStops != null) return data
  const ids = await computeVisitableContentIds(req.payload, req, {
    contents: data.contents ?? originalDoc?.contents ?? [],
    museum: data.museum ?? originalDoc?.museum ?? '',
    author: data.author ?? originalDoc?.author,
  })
  return { ...data, ...visitableFields(ids) }
}

/**
 * The tour's start entrance (`startEntrance`) must be one of its museum's
 * placed entrances when it is set, checked when it or the museum changes. It
 * may later stop being one (staff move a marker): navigation then falls back
 * to the entrance nearest the first stop (`tourStartEntrance`), so a saved
 * tour never breaks.
 */
const checkStartEntrance: CollectionBeforeChangeHook<TourType> = async ({
  data,
  req,
  originalDoc,
}) => {
  // An explicit null or '' clears it (automatic): nothing to check.
  const entrance = 'startEntrance' in data ? data.startEntrance : originalDoc?.startEntrance
  if (!entrance) return data
  // Unchanged (the form sends it on every save): nothing to check, and an
  // entrance staff have since removed must not block an unrelated edit.
  const sameMuseum = data.museum === undefined || asId(data.museum) === asId(originalDoc?.museum)
  if (entrance === originalDoc?.startEntrance && sameMuseum) return data
  const museumId = asId(data.museum ?? originalDoc?.museum)
  const museum = museumId
    ? await req.payload.findByID({
        collection: 'museums',
        id: museumId,
        depth: 0,
        select: { map: true },
        overrideAccess: true,
        req,
      })
    : null
  if (!isPlacedEntrance(entrance, mapNodes(museum?.map))) {
    throw new APIError("The tour's start entrance isn't an entrance placed on its museum map.", 400)
  }
  return data
}

/**
 * A visit copy (`visitCopyOf`) is one visitor's tour, followed at most by
 * their group: always private, whatever the form sent. Before
 * `guardTourContents`, so a copy of a tour whose own-author private stops
 * the visitor can read still saves (other authors' private stops are refused
 * whatever the visibility; copies leave them out before saving).
 */
const keepVisitCopyPrivate: CollectionBeforeChangeHook<TourType> = ({ data, originalDoc }) => {
  // The saved value wins over the stored one, a cleared (null) one included.
  const copyOf = 'visitCopyOf' in data ? data.visitCopyOf : originalDoc?.visitCopyOf
  if (copyOf) data.visibility = 'private'
  return data
}

export const Tour: CollectionConfig = {
  slug: TOURS_COLLECTION_SLUG,
  // `existingVisitCopy`: a visitor's latest copy of a tour, in one index seek.
  indexes: [{ fields: ['author', 'visitCopyOf', 'updatedAt'] }],
  access: {
    // Private tours only for their author and the guests of their group visits.
    read: readTours,
    create: authenticated,
    update: authorOrSuperAdmin,
    delete: authorOrMuseumDirector,
  },
  hooks: {
    beforeChange: [
      checkMuseumExists,
      assignAuthor,
      keepVisitCopyPrivate,
      guardTourContents,
      checkStartEntrance,
      pruneDirections,
      keepRouteFigures,
      syncVisitableStops,
    ],
    // Tour-owned quiz questions live and die with the tour (src/features/quiz/lib/quiz-ownership.ts).
    afterChange: [
      deleteQuestionsRemovedFromQuiz,
      // Upserts the tour, or removes it when it became private/planned.
      searchSyncAfterChange('tours'),
    ],
    afterDelete: [
      deleteQuestionsOfDeletedTour,
      deleteAttemptsOfDeletedTour,
      searchSyncAfterDelete('tours'),
    ],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          // Unnamed tab: keeps the original top-level data shape.
          label: 'Tour',
          fields: [
            // Localized (and machine-translated, `autoTranslatePlugin`) like contents.
            editorial({
              name: 'title',
              type: 'text',
              required: true,
              maxLength: TITLE_MAX_LENGTH,
              hooks: { beforeValidate: [trimText] },
            }),
            {
              // Private: a class visit only its author and the group's guests see
              // (`src/features/permissions/lib/visibility.ts`); never in search or the marketplace.
              name: 'visibility',
              type: 'select',
              defaultValue: 'public',
              index: true,
              options: [...VISIBILITY_OPTIONS],
            },
            editorial({ name: 'body', type: 'richText', required: false }),
            {
              name: 'description',
              type: 'text',
              required: false,
              maxLength: 70,
            },
            // Logistic directions (course specification, "ArtAround: Architettura"):
            // not items and not part of any item, so they live on the tour. The
            // visit's practical information comes before the first stop; each
            // stop may say how to reach it from the previous one. Shown in the
            // tour page and in navigation (`src/features/tour-navigation/lib/tour-logistics.ts`).
            editorial({
              name: 'logistics',
              type: 'textarea',
              required: false,
              maxLength: 1000,
              admin: {
                description:
                  'Practical information for the visit: entrance, tickets, cloakroom, opening hours.',
              },
            }),
            {
              // Where the tour starts: an entrance marker's node id on the
              // museum map (not translatable: an identifier). Optional: empty,
              // or no longer placed, means the entrance nearest the first stop
              // (`src/features/tour-navigation/lib/tour-entrance.ts`). It leads the navigation's
              // progress bar and the route previewed before the visitor says
              // where they are (docs/tour-navigation.md).
              name: 'startEntrance',
              type: 'text',
              required: false,
              admin: {
                description:
                  'Entrance marker id from the museum map. Empty: the entrance nearest the first stop.',
              },
            },
            {
              name: 'directions',
              type: 'array',
              admin: {
                description:
                  'How to reach a stop from the previous one (from the entrance for the first).',
              },
              fields: [
                {
                  name: 'content',
                  type: 'relationship',
                  relationTo: 'contents',
                  required: true,
                  // Only the id: the stop itself comes from `contents`.
                  maxDepth: 0,
                },
                editorial({ name: 'text', type: 'textarea', required: true, maxLength: 500 }),
              ],
            },
            {
              // Authored order = visiting order (see docs/tour-navigation.md).
              name: 'contents',
              type: 'relationship',
              relationTo: 'contents',
              hasMany: true,
              minRows: 1,
              required: true,
              validate: validateTourStops,
            },
            {
              // How many of the stops a visitor can actually visit, and which:
              // derived and server-written only (`syncVisitableStops`,
              // `refreshVisitableStops`). A tour with none is never listed
              // (`LISTED_TOURS`) and every count outside the editor reads
              // these (`withVisitableStops`). See src/features/tour-navigation/lib/visitable-stops.ts.
              name: 'visitableStops',
              type: 'number',
              min: 0,
              index: true,
              access: { create: () => false, update: () => false },
              admin: {
                readOnly: true,
                position: 'sidebar',
                description:
                  'Stops visitors can reach (content readable, about a work placed on the museum map). Maintained by the server.',
              },
            },
            {
              name: 'visitableContents',
              type: 'relationship',
              relationTo: 'contents',
              hasMany: true,
              // Only the ids: the stops themselves come from `contents`.
              maxDepth: 0,
              access: { create: () => false, update: () => false },
              admin: { readOnly: true, position: 'sidebar' },
            },
            {
              name: 'thumbnail',
              type: 'upload',
              relationTo: 'toursThumbnails',
              required: false,
            },
            {
              // Owned by the tour (reverse: `museums.tours` join) so creating a tour
              // never requires editing the museum.
              name: 'museum',
              type: 'relationship',
              relationTo: 'museums',
              hasMany: false,
              required: true,
              index: true,
            },
            {
              // Set from the caller on create (`assignAuthor`); never reassigned.
              name: 'author',
              type: 'relationship',
              relationTo: 'users',
              required: false,
              index: true,
              // Only a super admin picks an author (`assignAuthor`).
              access: {
                create: ({ req }) => isSuperAdmin(req),
                update: ({ req }) => isSuperAdmin(req),
              },
            },
            {
              // The tour this one copies for one visitor's visit ("Edit" on a
              // tour's start page; `/tour/new?from=<id>&visit=1`). Copy-on-write:
              // the original never changes. Like a planned visit, the copy is
              // that visitor's own tour: private (`keepVisitCopyPrivate`), never
              // listed (`LISTED_TOURS`), and reopened by "Edit" instead of copied
              // again. Set on create only; never reassigned.
              name: 'visitCopyOf',
              type: 'relationship',
              relationTo: TOURS_COLLECTION_SLUG,
              hasMany: false,
              maxDepth: 0,
              // Indexed with `author` (collection `indexes`), the one query on it.
              access: { update: ({ req }) => isSuperAdmin(req) },
              admin: { position: 'sidebar', readOnly: true },
            },
            {
              // Set only on tours planned from the visitor's form (`/api/plan-tour`).
              // Metadata only: a planned tour reads like any other tour and is
              // reused for later visitors with the same answers, but it is not
              // listed or searched (`LISTED_TOURS`, src/features/permissions/lib/visibility.ts).
              name: 'generation',
              type: 'group',
              // `create` too: Payload's field `update` access doesn't apply on create, so
              // without it any user could POST a tour carrying another visitor's
              // `requestKey` and have `/api/plan-tour` serve it to them (N64). The server
              // writes it through the Local API, which overrides access.
              access: {
                create: ({ req }) => isSuperAdmin(req),
                update: ({ req }) => isSuperAdmin(req),
              },
              fields: [
                { name: 'generated', type: 'checkbox', defaultValue: false },
                { name: 'model', type: 'text' },
                {
                  // Hash of the normalized form answers: the same answers for the same
                  // museum reuse this tour instead of planning a new one.
                  name: 'requestKey',
                  type: 'text',
                  index: true,
                },
                {
                  // The answers themselves (time, group, interests) can be personal,
                  // so only super admins read them.
                  name: 'request',
                  type: 'json',
                  access: { read: ({ req }) => isSuperAdmin(req) },
                },
              ],
            },
            {
              name: 'durationMinutes',
              type: 'number',
              required: false,
              min: 1,
              admin: { description: 'Estimated visit length in minutes.' },
            },
            {
              name: 'distanceMeters',
              type: 'number',
              required: false,
              min: 0,
              admin: { description: 'Walking distance of the route, in metres.' },
            },
            {
              name: 'wheelchairAccessible',
              type: 'checkbox',
              required: false,
              defaultValue: false,
              admin: {
                description:
                  'The route has a step-free variant. Requires a wheelchair nav mesh on the museum.',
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
          ],
        },
        {
          // The tour's optional end-of-tour quiz lives inside the tour, so the
          // question picker sees unsaved `contents` and a tour has at most one quiz.
          // An empty list means "no quiz". See `src/features/quiz/lib/quiz-ownership.ts`.
          name: 'quiz',
          label: 'Quiz',
          fields: [
            {
              name: 'questions',
              type: 'relationship',
              relationTo: 'quizQuestions',
              hasMany: true,
              // Never populated, whatever the read depth: tour docs are passed to
              // client components (navigation, tour pages), and a populated question
              // would ship its `correctAnswer` to the browser. Quiz pages read
              // questions separately and send a reduced payload.
              maxDepth: 0,
              filterOptions: quizQuestionFilterOptions,
              validate: validateQuizQuestions,
              admin: {
                description:
                  'Shown in this order after the last stop. Search lists questions about this tour’s contents. Questions created here without related contents belong to this tour: removing them from the quiz deletes them.',
              },
            },
          ],
        },
      ],
    },
  ],
}

export const ToursThumbnails: CollectionConfig = {
  slug: 'toursThumbnails',
  // Card and cover widths derived on upload (src/fields/imageUpload.ts).
  upload: imageUpload,
  access: {
    read: anyone,
    create: authenticated,
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
}
