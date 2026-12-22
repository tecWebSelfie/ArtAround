/**
 * Payload collections `contents` (texts with optional audio, price and rights) and
 * `contentImages`. The paid `body` is guarded by field access (`canReadPaidBody`,
 * purchases) and `guardPaidContent`/`guardRights`/`guardVisibility` hooks; changes
 * sync the search index. Feature: Contents; see docs/permissions-and-editing.md.
 */

import { TITLE_MAX_LENGTH } from '@/lib/text-limits'
import { trimText } from '@/fields/trimmed'
import { ownsContent } from '@/access/entitlements'
import {
  anyone,
  asId,
  authenticated,
  getMuseumRoles,
  hasRank,
  isSuperAdmin,
  museumIdsForContent,
  museumIdsForObjects,
  objectIdsInMuseums,
  staffIdsWithRank,
  superAdminOnly,
} from '@/access/museumRoles'
import { DifficultyField } from '@/fields/DifficultyField'
import { editorial } from '@/fields/editorial'
import { webUrlField } from '@/fields/webUrl'
import { MUSEUM_FUNCTION_CURATOR, MUSEUM_FUNCTION_VERIFIED } from '@/fields/MuseumFunction'
import {
  DEFAULT_LICENSE,
  effectiveLicense,
  isLicense,
  LICENSE_NAME,
  LICENSES,
} from '@/features/contents/lib/content-rights'
import { readContents, VISIBILITY_OPTIONS } from '@/features/permissions/lib/visibility'
import { richTextFromHtml, richTextHtmlInput } from '@/fields/richTextHtml'
import { detachDeletedContentFromQuestions } from '@/features/quiz/lib/quiz-ownership'
import { removeContentsFromTours } from '@/features/tour-navigation/lib/tour-stop-cleanup'
import { refreshVisitableStopsOfContents } from '@/features/tour-navigation/lib/visitable-stops'
import {
  resyncToursIncluding,
  searchSyncAfterChange,
  searchSyncAfterDelete,
} from '@/features/search/lib/sync'
import { Content } from '@/payload-types'
import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import {
  APIError,
  NotFound,
  type Access,
  type CollectionAfterChangeHook,
  type CollectionAfterDeleteHook,
  type CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type FieldHook,
  Forbidden,
  type PayloadRequest,
  type TextFieldSingleValidation,
  type Where,
} from 'payload'
import { number, text } from 'payload/shared'
import { relationshipIds } from '@/lib/relationship-ids'
import { MAX_PRICE_CENTS, MIN_PRICE_CENTS, priceProblem } from '@/features/checkout/lib/price'
import { AUDIO_QUEUE, audioTextHash, contentAudioText } from '@/features/contents/lib/content-audio'
import {
  dropVariantsOfChangedContent,
  dropVariantsOfDeletedContent,
} from '@/features/content-expansion/lib/stale-variants'
import { docExists } from '@/features/permissions/lib/doc-exists'
import { operationOf } from '@/hooks/operationOf'
import { estimateSeconds } from '@/lib/duration'
import { imageUpload } from '../fields/imageUpload'

/**
 * Contents are user-generated: any logged-in user writes them, the author is
 * the only editor, and museum staff moderate (delete) them following the
 * museum hierarchy. A positive `price` makes the content paid: its `body` is
 * then readable only by people entitled to it (`canReadPaidBody`), enforced at
 * field level so REST, the localized endpoint and server pages all agree.
 */

// Seconds to read the body aloud (`src/lib/duration.ts`); undefined without a body.
const estimatedSeconds = (body: Content['body'] | undefined) =>
  body ? estimateSeconds(convertLexicalToPlaintext({ data: body })) || undefined : undefined

/**
 * Paid or free is decided from the stored document, never from the `doc`
 * Payload hands to field access: with `select`/`populate` it is partial and
 * has no `price`, which used to make every paid body readable. Memoized per
 * request (the context also carries the author) so a list costs one read per
 * content.
 */
type PaidInfo = { price?: number | null; author?: unknown }
async function storedPaidInfo(req: PayloadRequest, id: string): Promise<PaidInfo | null> {
  const cache = ((req.context.paidBodyInfo as Map<string, Promise<PaidInfo | null>> | undefined) ??=
    new Map())
  let info = cache.get(id)
  if (!info) {
    info = req.payload
      .findByID({
        collection: 'contents',
        id,
        select: { price: true, author: true },
        depth: 0,
        overrideAccess: true,
        req,
      })
      .then((doc) => doc as PaidInfo)
      .catch(() => null)
    cache.set(id, info)
  }
  return info
}

const canReadPaidBody: FieldAccess<Content> = async ({ req, doc }) => {
  // No document: a `where` filter on the body, which would be a boolean oracle
  // on locked text. Only a super admin (who may read every body) can run it.
  if (!doc?.id) return isSuperAdmin(req)
  // A selected `price` is the stored one: a free content needs no other read.
  if ('price' in doc && !doc.price) return true
  const stored = await storedPaidInfo(req, String(doc.id))
  // An unreadable stored doc fails closed (treated as paid).
  if (stored && !stored.price) return true
  if (isSuperAdmin(req)) return true
  if (!req.user) return false
  if (asId(stored?.author as Content['author'] | undefined) === String(req.user.id)) return true
  // Staff of a museum exhibiting the content's objects can review it.
  const [museums, roles] = await Promise.all([
    museumIdsForContent(req, String(doc.id)),
    getMuseumRoles(req),
  ])
  if (museums.some((id) => hasRank(roles.get(id), MUSEUM_FUNCTION_CURATOR))) return true
  return ownsContent(req, String(doc.id))
}

const authorOrSuperAdmin: Access = ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  return { author: { equals: req.user.id } }
}

async function contentIdsOfObjects(req: PayloadRequest, objectIds: string[]) {
  if (!objectIds.length) return []
  const { docs } = await req.payload.find({
    collection: 'objects',
    where: { id: { in: objectIds } },
    select: { contents: true },
    depth: 0,
    pagination: false,
    req,
  })
  return docs.flatMap((object) => (object.contents ?? []).map(asId)).filter(Boolean) as string[]
}

/**
 * Own contents, plus moderation along the hierarchy director → curator →
 * everyone else: in each museum where the caller is curator or director, they
 * may delete contents of that museum whose author does not hold the same or a
 * higher rank there.
 */
const deleteContents: Access = async ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  const own: Where = { author: { equals: req.user.id } }
  const moderated: Where[] = []
  for (const [museumId, fn] of await getMuseumRoles(req)) {
    if (!hasRank(fn, MUSEUM_FUNCTION_CURATOR)) continue
    const contentIds = await contentIdsOfObjects(req, await objectIdsInMuseums(req, [museumId]))
    if (!contentIds.length) continue
    const protectedAuthors = await staffIdsWithRank(req, museumId, fn)
    moderated.push({
      and: [{ id: { in: contentIds } }, { author: { not_in: protectedAuthors } }],
    })
  }
  return moderated.length ? { or: [own, ...moderated] } : own
}

/**
 * Titles are unique per author, not across the platform: a global unique
 * index answered "Value must be unique" to anyone trying the title of
 * another author's PRIVATE content, so titles could be probed or squatted
 * (N83). Validation runs after `assignAuthor`, so `data.author` is the
 * caller on create. The check is per locale, like the title itself.
 */
const titleUniquePerAuthor: TextFieldSingleValidation = async (value, args) => {
  const valid = text(value, args)
  if (valid !== true || !value) return valid
  const { req, id, data } = args
  const author = asId((data as Partial<Content> | undefined)?.author)
  if (!author) return true
  const { totalDocs } = await req.payload.count({
    collection: 'contents',
    where: {
      and: [
        { title: { equals: value } },
        { author: { equals: author } },
        ...(id ? [{ id: { not_equals: id } }] : []),
      ],
    },
    locale: req.locale && req.locale !== 'all' ? req.locale : undefined,
    overrideAccess: true,
    req,
  })
  return totalDocs ? 'You already have a content with this title.' : true
}

/** Largest stored body, as JSON: a long museum text is tens of kilobytes. */
const MAX_BODY_BYTES = 5 * 1024 * 1024
/** Deepest nesting of the body's nodes (lists in lists): MongoDB fails near 100 levels of BSON. */
const MAX_BODY_DEPTH = 100

/** How deeply a rich text's nodes nest, walked without recursion. */
function richTextDepth(root: unknown) {
  let deepest = 0
  const stack: [unknown, number][] = [[root, 1]]
  while (stack.length) {
    const [node, depth] = stack.pop()!
    deepest = Math.max(deepest, depth)
    if (deepest > MAX_BODY_DEPTH) return deepest
    const children = (node as { children?: unknown } | null)?.children
    if (Array.isArray(children)) for (const child of children) stack.push([child, depth + 1])
  }
  return deepest
}

/**
 * Refuses a body MongoDB can't store before it reaches it: a 40 MB body or
 * one nested ~400 levels deep failed inside the BSON encoder with a 500
 * (N82). Too big is a 413, too deep a 400.
 */
const limitBody: CollectionBeforeValidateHook<Content> = ({ data }) => {
  const body = (data as { body?: { root?: unknown } } | undefined)?.body
  if (!body) return data
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY_BYTES) {
    throw new APIError('The text is too long.', 413, null, true)
  }
  if (richTextDepth(body.root) > MAX_BODY_DEPTH) {
    throw new APIError('The text is nested too deeply.', 400, null, true)
  }
  return data
}

/**
 * A deleted content leaves the works and subjects it was about: their
 * `contents` kept its id (N81). A work may be left with none; it stays in the
 * catalog and on the maps until someone writes about it again. Regular
 * updates, so their hooks (search rows, visitable stops) run as for any edit.
 */
const detachFromWorksAndSubjects: CollectionAfterDeleteHook<Content> = async ({ req, id }) => {
  const contentId = String(id)
  for (const collection of ['objects', 'subjects'] as const) {
    const { docs } = await req.payload.find({
      collection,
      where: { contents: { contains: contentId } },
      select: { contents: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
    for (const doc of docs) {
      await req.payload.update({
        collection,
        id: doc.id,
        data: { contents: relationshipIds(doc.contents).filter((entry) => entry !== contentId) },
        depth: 0,
        overrideAccess: true,
        // Unlinking a content must not regenerate the object's 3D model.
        context: { skipMintModelGeneration: true },
        req,
      })
    }
  }
}

const assignAuthor: CollectionBeforeChangeHook<Content> = ({ data, req, operation }) => {
  // Clients cannot pick an author: it is always the caller (the `author` field
  // also drops a non-admin's value on create). A super admin may author a
  // content for someone else; left empty, it is theirs, never ownerless.
  // Trusted Local API calls without a user (seed, jobs) keep what they pass.
  if (operation !== 'create' || !req.user) return data
  if (!isSuperAdmin(req) || !data.author) data.author = req.user.id
  return data
}

/**
 * Only verified creators, curators and directors of a museum the content
 * belongs to may set or change a price. Keeping an existing price is always
 * allowed so a later badge revocation doesn't block unrelated edits.
 */
const guardPaidContent: CollectionBeforeChangeHook<Content> = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  if (!req.user || isSuperAdmin(req)) return data
  if (!data.price || data.price === originalDoc?.price) return data
  // On create Payload passes an empty (truthy) `originalDoc`, so pick the
  // branch from `operation`: a new content has no id yet and is judged by the
  // object it is attached to (N18).
  const museums =
    operation === 'update'
      ? await museumIdsForContent(req, String(originalDoc?.id))
      : await museumIdsForObjects(req, data.attachToObject ? [data.attachToObject] : [])
  const roles = await getMuseumRoles(req)
  if (!museums.some((id) => hasRank(roles.get(id), MUSEUM_FUNCTION_VERIFIED))) {
    throw new APIError(
      'Only verified creators, curators and directors of the museum can sell contents.',
      403,
    )
  }
  return data
}

/**
 * Rights of the content (`src/features/contents/lib/content-rights.ts`):
 * - the licence follows the price: a paid content is always "all rights
 *   reserved";
 * - only curators and directors of a museum may make it the rights holder;
 * - a new content needs the author's declaration that the text is theirs.
 *   The client only says it was given; the server stamps the time.
 * Trusted Local API calls without a user (seed, jobs) and super admins skip
 * the last two checks, as they do for the author.
 */
const guardRights: CollectionBeforeChangeHook<Content> = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  const price = data.price !== undefined ? data.price : originalDoc?.price
  const license = isLicense(data.license) ? data.license : originalDoc?.license
  data.license = effectiveLicense(price, license)
  if (!req.user || isSuperAdmin(req)) return data

  const museum = data.rightsMuseum ? asId(data.rightsMuseum) : null
  if (museum && museum !== asId(originalDoc?.rightsMuseum)) {
    const roles = await getMuseumRoles(req)
    if (!hasRank(roles.get(museum), MUSEUM_FUNCTION_CURATOR)) {
      throw new APIError(
        'Only curators and directors of a museum can make it the rights holder.',
        403,
      )
    }
  }
  if (operation === 'create') {
    if (!data.rightsDeclaredAt) {
      throw new APIError('Declare that you are the author of the text or hold its rights.', 400)
    }
    data.rightsDeclaredAt = new Date().toISOString()
  }
  return data
}

const storeDuration: CollectionBeforeChangeHook<Content> = ({ data }) => {
  // Stored (not only computed on read) so cards keep it when a paid body is hidden.
  if (data.body) data.durationSeconds = estimatedSeconds(data.body)
  return data
}

/**
 * Before the content exists: the work or subject named by `attachToObject` /
 * `attachToSubject` must exist. `attachTo` appends through the database model
 * after the save, where a malformed id would throw a CastError (500) and a
 * missing one a NotFound, both with the content already stored.
 */
const checkAttachTargets: CollectionBeforeChangeHook<Content> = async ({
  data,
  req,
  operation,
}) => {
  if (operation !== 'create') return data
  const targets = [
    ['objects', data.attachToObject],
    ['subjects', data.attachToSubject],
  ] as const
  for (const [collection, id] of targets) {
    if (id === undefined || id === null || id === '') continue
    if (!(await docExists(req, collection, id)))
      throw new APIError(`Unknown ${collection === 'objects' ? 'work' : 'subject'}.`, 400)
  }
  return data
}

/**
 * A new content written "about" a work or a subject is linked in that
 * document's `contents`: the create call passes the virtual `attachToObject`
 * or `attachToSubject`. `objects.contents` is the authored relation (tour
 * navigation and object pages read it); `subjects.contents` is read back as
 * this content's `subjects` join (an item about an artist, a movement, an
 * event). Done with Local API privileges: writing about a work or a subject
 * must not require permission to edit it (subjects are staff-only).
 */
const attachTo = (
  collection: 'objects' | 'subjects',
  input: 'attachToObject' | 'attachToSubject',
  context: Record<string, unknown> = {},
): CollectionAfterChangeHook<Content> =>
  async function attach({ doc, data, req, operation }) {
    const id = data?.[input]
    if (operation !== 'create' || typeof id !== 'string' || !id) return doc
    // Atomic append, not read-modify-write: parallel creates about the same
    // work would all read the same `contents` and the last writer would drop
    // the others (N19). `$addToSet` on the adapter's model is one server-side
    // update (joining `req`'s session when it has a transaction), so no link
    // is lost. A regular `payload.update` is the only thing that runs the
    // target's `afterChange` hooks (visitable stops of the tours including the
    // content, search rows), so they are run here by hand on the same
    // before/after pair an update would have produced.
    const { db } = req.payload
    // The adapter's session of this request's transaction, when it has one.
    const transactionID = await req.transactionID
    const session = transactionID ? db.sessions[transactionID] : undefined
    const result = await db.collections[collection]!.updateOne(
      { _id: id },
      { $addToSet: { contents: String(doc.id) }, $set: { updatedAt: new Date() } },
      { session },
    )
    if (!result.matchedCount) throw new NotFound(req.t)
    const after = await req.payload.findByID({
      collection,
      id,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const previousDoc = {
      ...after,
      contents: (after.contents ?? []).filter((entry) => asId(entry) !== String(doc.id)),
    }
    const config = req.payload.collections[collection].config
    for (const hook of config.hooks.afterChange) {
      await hook({
        collection: config,
        context: { ...req.context, ...context },
        data: {},
        doc: after,
        operation: 'update',
        previousDoc,
        req,
      } as never)
    }
    return doc
  }

/**
 * A tour's search document carries its list price, the sum of its contents'
 * prices (docs/search.md). A content save re-indexes this content; when the
 * price changed, the documents of the tours that include it are refreshed too.
 */
const refreshTourPrices: CollectionAfterChangeHook<Content> = async ({ doc, previousDoc, req }) => {
  if ((doc.price ?? 0) === (previousDoc?.price ?? 0)) return doc
  await resyncToursIncluding({ payload: req.payload, contentIds: [String(doc.id)], req })
  return doc
}

/**
 * Whether a tour's stop is visitable depends on its content being readable
 * (public, or its tour author's own): a content that turns private, or changes
 * author, recomputes the stored visitable stops of the tours that include it
 * (src/features/tour-navigation/lib/visitable-stops.ts). Deletion removes the content from its tours
 * instead (`afterDelete`, src/features/tour-navigation/lib/tour-stop-cleanup.ts).
 */
const refreshTourVisitableStops: CollectionAfterChangeHook<Content> = async ({
  doc,
  previousDoc,
  req,
}) => {
  if (!previousDoc) return doc
  if (doc.visibility === previousDoc.visibility && asId(doc.author) === asId(previousDoc.author)) {
    return doc
  }
  await refreshVisitableStopsOfContents({
    payload: req.payload,
    req,
    contentIds: [String(doc.id)],
  })
  return doc
}

/**
 * Read-aloud audio of the base text (`src/features/contents/lib/content-audio.ts`): when the
 * English source (the language contents are written in) is created or its
 * title or text changes, a `generateContentAudio` job refreshes its MP3.
 * Other languages are generated on demand by `/api/content-audio/[id]`, when
 * someone first listens to a translation. Without a speech API key nothing is
 * queued, so seeds and local setups don't pile up failing jobs.
 */
const queueContentAudio: CollectionAfterChangeHook<Content> = async ({
  doc,
  previousDoc,
  req,
  operation,
  context,
}) => {
  if (context.skipContentAudio || !process.env.FISH_API_KEY) return doc
  if ((req.locale ?? 'en') !== 'en') return doc
  const changed =
    operation === 'create' ||
    doc.title !== previousDoc?.title ||
    JSON.stringify(doc.body) !== JSON.stringify(previousDoc?.body)
  if (!changed || !doc.body) return doc
  try {
    await req.payload.jobs.queue({
      task: 'generateContentAudio',
      input: {
        contentId: String(doc.id),
        locale: 'en',
        textHash: audioTextHash(contentAudioText(doc), 'en'),
      },
      queue: AUDIO_QUEUE,
      req,
    })
  } catch (error) {
    // Audio is derived data: never fail the content save over it.
    req.payload.logger.error({ err: error, msg: `Could not queue the audio of ${doc.id}` })
  }
  return doc
}

/** Whether someone paid for this content and still has it (a refunded purchase doesn't count). */
async function wasBought(req: PayloadRequest, id: string) {
  const { totalDocs } = await req.payload.count({
    collection: 'purchases',
    where: { and: [{ unlockedContents: { contains: id } }, { status: { equals: 'paid' } }] },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

/**
 * A bought content can't be deleted by its author: the text its buyers paid
 * for would be gone. Moderation (the museum's staff on somebody else's
 * content, super admins) and trusted server code still can.
 */
const guardBoughtDelete: CollectionBeforeDeleteHook = async ({ req, id }) => {
  if (!req.user || isSuperAdmin(req)) return
  const content = await req.payload.findByID({
    collection: 'contents',
    id,
    depth: 0,
    select: { author: true },
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  if (asId(content?.author) !== String(req.user.id)) return
  if (await wasBought(req, String(id))) {
    throw new APIError('This content was bought: it cannot be deleted.', 400)
  }
}

/**
 * Private contents (`src/features/permissions/lib/visibility.ts`) can't be sold, and a content
 * someone bought, put in their own tour, or that a public tour shows can't be
 * made private afterwards: it would disappear from under them.
 */
const guardVisibility: CollectionBeforeChangeHook<Content> = async ({
  data,
  req,
  originalDoc,
  operation,
}) => {
  const visibility = data.visibility ?? originalDoc?.visibility
  const price = data.price !== undefined ? data.price : originalDoc?.price
  if (visibility !== 'private') return data
  if (price && price > 0) throw new APIError('A private content cannot be sold.', 400)
  // On create Payload passes an empty (truthy) `originalDoc`, so check the
  // operation: a brand-new content has no buyers or tours to protect.
  if (operation === 'create' || !originalDoc || originalDoc.visibility === 'private') return data
  const id = String(originalDoc.id)
  const author = asId(originalDoc.author)
  const [bought, adopted] = await Promise.all([
    wasBought(req, id),
    req.payload.count({
      collection: 'tours',
      // Other authors' tours, and public tours of the author too: a public
      // tour can't have a private stop (`guardTourContents`).
      where: {
        and: [
          { contents: { contains: id } },
          {
            or: [{ author: { not_equals: author } }, { visibility: { not_equals: 'private' } }],
          },
        ],
      },
      overrideAccess: true,
      req,
    }),
  ])
  if (bought || adopted.totalDocs) {
    throw new APIError(
      'This content was bought or is used in public tours or other authors’ tours: it cannot become private.',
      400,
    )
  }
  return data
}

export const Contents: CollectionConfig = {
  slug: 'contents',
  access: {
    // Private contents only for their author and group guests of their tour.
    read: readContents,
    create: authenticated,
    update: authorOrSuperAdmin,
    delete: deleteContents,
  },
  hooks: {
    // Payload's generic duplicate (REST ignores `disableDuplicate`) copies the
    // stored doc, paid `body` included, and makes the caller the author of the
    // copy, bypassing `canReadPaidBody` (N41). Refuse it unless the caller may
    // read the body of the original; nothing in the app duplicates contents.
    beforeOperation: [
      async (hookArgs) => {
        const { args, req } = hookArgs
        const id = (args as { duplicateFromID?: string }).duplicateFromID
        if (operationOf(hookArgs) !== 'create' || !id) return args
        const doc = await req.payload.findByID({
          collection: 'contents',
          id,
          depth: 0,
          overrideAccess: true,
          req,
        })
        if (!(await canReadPaidBody({ req, doc, id, data: doc, siblingData: doc }))) {
          throw new Forbidden(req.t)
        }
        return args
      },
    ],
    beforeValidate: [richTextFromHtml(['body']), limitBody],
    beforeChange: [
      checkAttachTargets,
      assignAuthor,
      guardPaidContent,
      guardRights,
      guardVisibility,
      storeDuration,
    ],
    afterChange: [
      // Linking a content must not regenerate the object's 3D model.
      attachTo('objects', 'attachToObject', { skipMintModelGeneration: true }),
      attachTo('subjects', 'attachToSubject'),
      refreshTourPrices,
      refreshTourVisitableStops,
      // The saved "Shorter", "For children", "Tell me more" were written from the old text.
      dropVariantsOfChangedContent,
      queueContentAudio,
      // Indexes the content (or removes it when it became private/planned).
      searchSyncAfterChange('contents'),
    ],
    beforeDelete: [guardBoughtDelete],
    // Quiz questions about a deleted content are unlinked, or deleted when it was their last one.
    afterDelete: [
      detachDeletedContentFromQuestions,
      // Then it leaves every tour that lists it (stops, directions, quiz, derived
      // stops and search row), in this same transaction. After the question
      // cleanup above, so the tours' quizzes are already free of its questions.
      async ({ req, id }) => {
        await removeContentsFromTours({
          payload: req.payload,
          req,
          contentIds: [String(id)],
        })
      },
      detachFromWorksAndSubjects,
      dropVariantsOfDeletedContent,
      searchSyncAfterDelete('contents'),
    ],
  },
  fields: [
    DifficultyField,
    {
      // Private: only the author (and the guests of a group visit of a tour
      // that includes it) can read it; never sold, never in search.
      name: 'visibility',
      type: 'select',
      defaultValue: 'public',
      index: true,
      options: [...VISIBILITY_OPTIONS],
    },
    {
      // Who the text is written for. Personalised tours for families pick
      // `children` contents first; any content can also be read in a
      // children's version from its modal (`contentVariants`).
      name: 'audience',
      type: 'select',
      defaultValue: 'everyone',
      options: [
        { label: 'Everyone', value: 'everyone' },
        { label: 'Children', value: 'children' },
      ],
    },
    editorial({
      name: 'title',
      type: 'text',
      required: true,
      maxLength: TITLE_MAX_LENGTH,
      validate: titleUniquePerAuthor,
      hooks: { beforeValidate: [trimText] },
    }),
    {
      ...editorial({ name: 'body', type: 'richText', required: true }),
      access: { read: canReadPaidBody },
    },
    richTextHtmlInput('body'),
    {
      // Exact length in seconds (an item can last 15 seconds or 4 minutes),
      // estimated from the body at a read-aloud pace (`src/lib/duration.ts`).
      name: 'durationSeconds',
      type: 'number',
      required: false,
      min: 0,
      hooks: {
        // Contents saved before this field computed it on read when the body
        // is readable; older ones stored minutes in `readingTimeMins`.
        afterRead: [
          ({ value, siblingData }) =>
            value ||
            estimatedSeconds(siblingData.body) ||
            ((siblingData as { readingTimeMins?: number }).readingTimeMins ?? 0) * 60 ||
            undefined,
        ] as FieldHook<Content, number | undefined, Content>[],
      },
    },
    {
      // Price in euro cents; empty or 0 means free. The single price source:
      // Stripe checkout charges it (`src/features/checkout/lib/checkout-quote.ts`), and display
      // currency/format is a frontend concern (`src/features/checkout/lib/price.ts`).
      name: 'price',
      type: 'number',
      min: 0,
      required: false,
      // Only a price Stripe can charge (`priceProblem`): €0.01 or a
      // fractional cent saved fine but made the content unbuyable.
      validate: (value: number | null | undefined, args: Parameters<typeof number>[1]) => {
        const problem = priceProblem(value)
        if (problem === 'whole-cents') return 'The price must be a whole number of cents.'
        if (problem === 'too-low') return `A price starts at ${MIN_PRICE_CENTS} cents (€0.50).`
        if (problem === 'too-high') return `A price is at most ${MAX_PRICE_CENTS} cents.`
        return number(value, args)
      },
      admin: { description: 'Euro cents. Empty or 0 = free.', step: 1 },
    },
    {
      // Licence others may use the text under; a price forces "all rights
      // reserved" (`guardRights`). The credit line shows it next to the holder.
      name: 'license',
      type: 'select',
      // Not `required`: `guardRights` always sets it, so creates (seeds,
      // jobs) needn't pass it and older contents read without one.
      required: false,
      defaultValue: DEFAULT_LICENSE,
      options: LICENSES.map((value) => ({ label: LICENSE_NAME[value], value })),
    },
    {
      // Rights holder when it isn't the author: a museum where the author is
      // curator or director (`guardRights`). Empty = the author holds them.
      name: 'rightsMuseum',
      type: 'relationship',
      relationTo: 'museums',
      required: false,
    },
    {
      // When the author declared that the text is theirs (or that they hold
      // its rights); stamped by the server on create, never edited after.
      name: 'rightsDeclaredAt',
      type: 'date',
      required: false,
      access: { update: ({ req }) => isSuperAdmin(req) },
      admin: { readOnly: true },
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'museumCategories',
      hasMany: true,
      required: false,
      index: true,
      admin: { description: 'Shared museum taxonomy, used by search filters.' },
    },
    {
      // Bibliographic references shown at the end of the content page.
      name: 'sources',
      type: 'array',
      required: false,
      // A web link and a capped label: these render as `<a href>` and any
      // author writes them over REST (src/fields/webUrl.ts).
      fields: [
        editorial({ name: 'label', type: 'text', required: true, maxLength: 300 }),
        webUrlField({ name: 'url', required: false }),
      ],
    },
    {
      name: 'images',
      type: 'relationship',
      relationTo: 'contentImages',
      hasMany: true,
      required: false,
    },
    {
      name: 'objects',
      type: 'join',
      collection: 'objects',
      on: 'contents',
      hasMany: false,
      required: true,
    },
    {
      // Subjects (an artist, a style, an event) this content is about, read
      // back from `subjects.contents` like `objects` above.
      name: 'subjects',
      type: 'join',
      collection: 'subjects',
      on: 'contents',
    },
    {
      // Additions and other versions of this content (`contentVariants`),
      // listed here so staff can review them from the content itself.
      name: 'variants',
      type: 'join',
      collection: 'contentVariants',
      on: 'content',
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
      // Create-only input: the object this content is written about.
      name: 'attachToObject',
      type: 'text',
      virtual: true,
      admin: { hidden: true },
    },
    {
      // Create-only input: the subject this content is written about, when
      // it is about an artist, a movement or an event instead of a work.
      name: 'attachToSubject',
      type: 'text',
      virtual: true,
      admin: { hidden: true },
    },
  ],
}

export const ContentImages: CollectionConfig = {
  slug: 'contentImages',
  // Card and cover widths derived on upload (src/fields/imageUpload.ts).
  upload: imageUpload,
  access: {
    read: anyone,
    create: authenticated,
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  fields: [editorial({ name: 'alt', type: 'text', required: false })],
}
