/**
 * Content expansion: the generated `contentVariants` ("Shorter", "For
 * children", "Tell me more") are written once from the original text and then
 * served to everyone (`/api/expand`), so they go when that text changes or is
 * deleted; the next visitor who asks gets one written from the new text.
 * Hooks of the `contents` and `objects` collections.
 */
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  PayloadRequest,
  Where,
} from 'payload'
import type { Content, Object as MuseumObject } from '@/payload-types'

/**
 * Removes the generated variants matching `owner`, with their read-aloud
 * audio (its MP3 too). `all` also takes the ones staff wrote by hand, when
 * the document itself is gone. Derived data: a failure is logged and never
 * blocks the author's save.
 */
async function dropVariants(req: PayloadRequest, owner: Where, { all = false } = {}) {
  try {
    const { docs } = await req.payload.find({
      collection: 'contentVariants',
      where: all ? owner : { and: [owner, { 'generation.generated': { equals: true } }] },
      select: { kind: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
    if (!docs.length) return
    const ids = docs.map(({ id }) => id)
    const mine = { overrideAccess: true, depth: 0, req } as const
    await req.payload.delete({
      collection: 'contentAudio',
      where: { variant: { in: ids } },
      ...mine,
    })
    await req.payload.delete({ collection: 'contentVariants', where: { id: { in: ids } }, ...mine })
  } catch (error) {
    req.payload.logger.error({ err: error, msg: 'Could not remove outdated text versions' })
  }
}

/** Works' additions are written from their contents' texts too (`readSubject`, `/api/expand`). */
async function ownersOfContent(req: PayloadRequest, contentId: string): Promise<Where> {
  const { docs } = await req.payload.find({
    collection: 'objects',
    where: { contents: { contains: contentId } },
    select: { name: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return {
    or: [{ content: { equals: contentId } }, { object: { in: docs.map(({ id }) => id) } }],
  }
}

/**
 * Only the English source counts: a translation is saved as another locale of
 * the same content, and says nothing new. A literal, not `SOURCE_LOCALE`: that
 * one lives in a client module, which gives the server a reference, not 'en'.
 */
const isSourceSave = (req: PayloadRequest) => (req.locale ?? 'en') === 'en'

/**
 * A text to compare, with the documents embedded in it (pictures, linked
 * works) as their ids: the saved one comes populated at the save's depth, the
 * previous one never does, and a mere rating would look like a new text.
 */
const comparable = (body: Content['body'] | undefined) =>
  JSON.stringify(body, (key, value) =>
    key === 'value' && value && typeof value === 'object' && 'id' in value ? value.id : value,
  )

export const dropVariantsOfChangedContent: CollectionAfterChangeHook<Content> = async ({
  doc,
  previousDoc,
  req,
  operation,
}) => {
  if (operation !== 'update' || !isSourceSave(req)) return doc
  if (comparable(doc.body) === comparable(previousDoc?.body)) return doc
  await dropVariants(req, await ownersOfContent(req, String(doc.id)))
  return doc
}

export const dropVariantsOfDeletedContent: CollectionAfterDeleteHook<Content> = ({ req, id }) =>
  dropVariants(req, { content: { equals: String(id) } }, { all: true })

export const dropVariantsOfChangedObject: CollectionAfterChangeHook<MuseumObject> = async ({
  doc,
  previousDoc,
  req,
  operation,
}) => {
  if (operation !== 'update' || !isSourceSave(req)) return doc
  if ((doc.description ?? '') === (previousDoc?.description ?? '')) return doc
  await dropVariants(req, { object: { equals: String(doc.id) } })
  return doc
}
