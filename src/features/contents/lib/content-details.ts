import 'server-only'

import type {
  ContentDetailsProps,
  ContentDetailsTour,
} from '@/features/contents/components/ContentDetails'
import { displayName } from '@/features/auth/lib/display-name'
import { isPopulated } from '@/lib/is-populated'
import { findListedTours, stoppingAt } from '@/features/tours/lib/listed-tours'
import { withStopPictures } from '@/features/tour-navigation/lib/stop-objects'
import { normalizeLocale, resolveLocalized } from '@/features/translation/lib/localized'
import { lockedMuseumId } from '@/features/museums/lib/museum-mode'
import { PICTURE_SELECT } from '@/lib/picture'
import { asViewer, getSession } from '@/features/auth/lib/session'
import type { Content } from '@/payload-types'

/**
 * The data loader of the content page (`/[lng]/content/[id]`): what
 * `ContentDetails` shows around the text. Kept out of `page.tsx` so an
 * integration spec can run it against the database
 * (tests/int/content-details.int.spec.ts).
 */

const firstId = (values: readonly (string | { id: string })[] | null | undefined) => {
  const [first] = values ?? []
  return typeof first === 'string' ? first : first?.id
}

/**
 * Loads what `ContentDetails` shows around the text, from the content's own
 * relations (ids at depth 0). Every read goes through `asViewer()`, so access
 * rules hold as for REST, and uses the visitor's locale (Payload falls back to
 * English for untranslated fields). The object's editorial text goes through
 * `resolveLocalized`, the same read the object page makes. Reads are
 * independent and run in parallel; a relation that can't be read (deleted,
 * denied) only hides its section, never the page.
 */
export async function loadContentDetails(
  content: Content,
  id: string,
  lng: string,
): Promise<Omit<ContentDetailsProps, 'content'>> {
  const { payload, user } = await getSession()
  const viewer = await asViewer()
  const lockedMuseum = await lockedMuseumId()
  const locale = normalizeLocale(lng) ?? 'en'
  const objectId = firstId(content.objects?.docs)
  const authorId = typeof content.author === 'string' ? content.author : content.author?.id
  const categoryIds = (content.categories ?? []).map((c) => (typeof c === 'string' ? c : c.id))
  // The work's thumbnail, filled in by the page's localized read.
  const objectThumbnail =
    content.objects?.docs?.flatMap((doc) =>
      typeof doc !== 'string' && doc.id === objectId ? [doc.thumbnail ?? null] : [],
    )[0] ?? null
  const rightsMuseumId =
    typeof content.rightsMuseum === 'string' ? content.rightsMuseum : content.rightsMuseum?.id

  // The object's localized text, or null when there is none to show.
  const objectRead = objectId
    ? resolveLocalized(payload, { collection: 'objects', id: objectId, locale, user }).then(
        (result) => (result.kind !== 'not-found' ? result.doc : null),
      )
    : Promise.resolve(null)
  // Siblings come from the object's authored `contents` list (as on the object
  // page). Chained onto the object's read, so they load alongside the other
  // reads below instead of after all of them.
  const relatedRead = objectRead.then((object) => {
    const relatedIds = (object?.contents ?? [])
      .map((c) => (typeof c === 'string' ? c : c.id))
      .filter((relatedId) => relatedId !== id)
    return relatedIds.length
      ? payload.find({
          collection: 'contents',
          where: { id: { in: relatedIds } },
          select: { title: true, difficulty: true, durationSeconds: true, images: true },
          populate: { contentImages: PICTURE_SELECT },
          locale,
          depth: 1,
          limit: 6,
          ...viewer,
        })
      : null
  })

  const [object, objectMuseums, subjects, author, categories, tours, rightsMuseum, related] =
    await Promise.all([
      objectRead,
      // The museum: a join the depth-0 localized read leaves as ids. (The
      // work's thumbnail already came with the content, `content.objects`.)
      objectId
        ? payload
            .findByID({
              collection: 'objects',
              id: objectId,
              depth: 1,
              locale,
              select: { museums: true },
              populate: { museums: { name: true, shortDescription: true } },
              ...viewer,
            })
            .catch(() => null)
        : null,
      // The artist, style or event it was written about: the link lives on the
      // subject (`subjects.contents`), so it is read backwards from there.
      payload.find({
        collection: 'subjects',
        where: { contents: { in: [id] } },
        select: { name: true, description: true },
        locale,
        depth: 0,
        limit: 6,
        ...viewer,
      }),
      authorId
        ? payload
            .findByID({
              collection: 'users',
              id: authorId,
              depth: 1,
              select: { name: true, username: true, avatar: true, bio: true },
              // `url` is computed from `filename`.
              populate: { usersPropics: { url: true, filename: true, alt: true } },
              ...viewer,
            })
            .catch(() => null)
        : null,
      categoryIds.length
        ? payload.find({
            collection: 'museumCategories',
            where: { id: { in: categoryIds } },
            select: { name: true },
            locale,
            depth: 0,
            pagination: false,
            ...viewer,
          })
        : null,
      findListedTours(payload, {
        // Museum mode: only the locked museum's tours that include this content.
        where: {
          ...stoppingAt([id]),
          ...(lockedMuseum && { museum: { equals: lockedMuseum } }),
        },
        // The stops too, for a tour without its own thumbnail (below).
        select: {
          title: true,
          thumbnail: true,
          museum: true,
          contents: true,
          visitableContents: true,
        },
        populate: {
          toursThumbnails: PICTURE_SELECT,
          museums: { name: true },
          // Only the stops' ids matter here: keep the populated docs tiny.
          contents: { title: true },
        },
        locale,
        depth: 1,
        limit: 6,
        sort: '-updatedAt',
      })
        .then(({ docs }) => withStopPictures(payload, docs, locale, viewer))
        .then((docs) =>
          docs.map(({ id, title, thumbnail, museum, stopPicture }): ContentDetailsTour => ({
            id,
            title,
            thumbnail,
            museum,
            stopPicture,
          })),
        ),
      // The credit line's holder when it isn't the author (src/features/contents/lib/content-rights.ts).
      rightsMuseumId
        ? payload
            .findByID({
              collection: 'museums',
              id: rightsMuseumId,
              depth: 0,
              select: { name: true },
            })
            .catch(() => null)
        : null,
      relatedRead,
    ])

  const museum = objectMuseums?.museums?.docs?.find(
    (doc): doc is Exclude<typeof doc, string> => typeof doc !== 'string',
  )

  return {
    object: object && { ...object, thumbnail: objectThumbnail },
    museum: museum ?? null,
    subjects: subjects.docs,
    author,
    rightsHolder: rightsMuseum?.name ?? (author ? displayName(author) : null),
    // `in` queries don't keep the authored order: restore it.
    categories: categoryIds.flatMap((cid) => categories?.docs.filter((c) => c.id === cid) ?? []),
    // Populated, in order, by the page's localized read (src/features/translation/lib/localized-page.ts).
    images: (content.images ?? []).filter(isPopulated),
    tours,
    related: related?.docs ?? [],
  }
}
