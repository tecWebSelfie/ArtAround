import { nullIfMissing } from '@/lib/null-if-missing'
import { getT } from '@/i18n.server'
import { commonsFilePage, commonsPictureSrc } from '@/lib/commons'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { PICTURE_SELECT, pictureSrc } from '@/lib/picture'
import { scopedSearchHref } from '@/features/search/lib/search-url'
import { asViewer, getSession } from '@/features/auth/lib/session'
import type { Content, ContentImage } from '@/payload-types'
import type { Metadata, Route } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { SubjectLayout, type SubjectView } from '@/features/subjects/components/SubjectLayout'

/**
 * The subject with its contents' titles, read once per request (React
 * `cache`) for the page and its metadata. As the visitor: a private content
 * about the subject stays hidden from everyone but its author and group
 * guests (`src/features/permissions/lib/visibility.ts`). Null when there is no such subject.
 */
const readSubject = cache(async (id: string, lng: string) => {
  const [{ payload }, viewer] = await Promise.all([getSession(), asViewer()])
  return payload
    .findByID({
      collection: 'subjects',
      id,
      locale: normalizeLocale(lng) ?? 'en',
      // 2: the contents, and their pictures for the rows' thumbnails.
      depth: 2,
      populate: { contents: { title: true, images: true }, contentImages: PICTURE_SELECT },
      ...viewer,
    })
    .catch(nullIfMissing)
})

/** The tab names the artist, movement or event. */
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/subject/[id]'>): Promise<Metadata> {
  const { lng, id } = await params
  const subject = await readSubject(id, lng)
  return subject ? { title: subject.name } : {}
}

/** A content's first usable picture, card-sized, or null. */
const firstPictureSrc = (content: Pick<Content, 'images'>) =>
  pictureSrc(
    filterPopulated<ContentImage>(content.images).find((image) => image.url),
    'card',
  )

/** How many contents about the subject's works the page lists. */
const WORK_READINGS_LIMIT = 12

/**
 * A subject's page: an artist, a movement or an event (`subjects`,
 * requirement 5 of `docs/plan/requisiti-18-33.md`). Reached from a work's
 * author and movement (object details) and from the "who's the author?" and
 * "what style is it?" commands. It shows the subject's picture (Wikidata's
 * P18 on Commons), its description, the contents about it and about its
 * works, the collection's works linked to it, a link to its Wikidata item
 * and a Share action for its link or code. Signed-in visitors can write a
 * new content about it (`/content/new?subject=`).
 *
 * This page loads the data; `SubjectLayout` lays it out (phone cover,
 * desktop picture pane).
 */
export default async function SubjectPage({ params }: PageProps<'/[lng]/subject/[id]'>) {
  const { lng, id } = await params
  const locale = normalizeLocale(lng) ?? 'en'
  const [{ payload, user }, viewer] = await Promise.all([getSession(), asViewer()])
  // The subject and its works only need the id: read them together (a
  // missing subject just discards the works query). The contents about the
  // works are chained onto the works' read.
  const worksRead = payload.find({
    collection: 'objects',
    where: {
      or: [
        { creators: { contains: id } },
        { movements: { contains: id } },
        { events: { contains: id } },
      ],
    },
    locale,
    depth: 1,
    limit: 50,
    select: { name: true, dating: true, thumbnail: true, contents: true },
    populate: { objectsThumbnails: PICTURE_SELECT, contents: { title: true } },
  })
  // The subject's own contents are listed first: the works' list skips them
  // in the query, so its limit counts only rows it will show.
  const workContentsRead = Promise.all([worksRead, readSubject(id, lng)]).then(([works, own]) => {
    const ownIds = new Set(
      (own?.contents ?? []).map((content) => (typeof content === 'string' ? content : content.id)),
    )
    // Each content once, with the first work it is about (its name for the
    // row, its photo for a content without pictures of its own).
    const about = new Map<string, { name: string; src: string | null }>()
    for (const work of works.docs) {
      const src = pictureSrc(isPopulated(work.thumbnail) ? work.thumbnail : null, 'card')
      for (const content of work.contents ?? []) {
        const contentId = typeof content === 'string' ? content : content.id
        if (!about.has(contentId) && !ownIds.has(contentId)) {
          about.set(contentId, { name: work.name, src })
        }
      }
    }
    if (about.size === 0) return []
    // Read again as the visitor: the works' read can't hide private contents.
    return payload
      .find({
        collection: 'contents',
        where: { id: { in: [...about.keys()] } },
        select: { title: true, images: true },
        populate: { contentImages: PICTURE_SELECT },
        locale,
        depth: 1,
        limit: WORK_READINGS_LIMIT,
        ...viewer,
      })
      .then(({ docs }) => docs.map((doc) => ({ ...doc, about: about.get(doc.id) })))
  })
  const reads = Promise.all([readSubject(id, lng), worksRead, workContentsRead])
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('object-details')
  const [subject, works, workContents] = await reads
  if (!subject) notFound()

  const ownContents = (subject.contents ?? []).filter(
    (content): content is Content => typeof content === 'object',
  )
  const view: SubjectView = {
    lng,
    id,
    signedIn: !!user,
    subject,
    kindLabel: {
      person: t('Person'),
      movement: t('Movement or style'),
      event: t('Event'),
    }[subject.kind],
    picture: subject.image
      ? { src: commonsPictureSrc(subject.image), page: commonsFilePage(subject.image) }
      : null,
    works: works.docs.map((work) => ({
      id: work.id,
      name: work.name,
      dating: work.dating,
      src: pictureSrc(isPopulated(work.thumbnail) ? work.thumbnail : null, 'card'),
    })),
    // The list holds the first 50: past that, the search holds every one.
    seeAllHref:
      works.totalDocs > works.docs.length
        ? (scopedSearchHref(lng, 'objects', 'subject', id) as Route)
        : null,
    // Each row's thumbnail: the content's first picture, else (about a work)
    // the work's photo, as on the content page; else the content icon.
    readings: [
      ...ownContents.map((content) => ({
        id: content.id,
        title: content.title,
        src: firstPictureSrc(content),
      })),
      ...workContents.map((content) => ({
        id: content.id,
        title: content.title,
        about: content.about?.name,
        src: firstPictureSrc(content) ?? content.about?.src ?? null,
      })),
    ],
  }
  return <SubjectLayout view={view} />
}
