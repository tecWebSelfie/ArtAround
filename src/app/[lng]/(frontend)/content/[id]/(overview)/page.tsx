import { BackButton } from '@/components/navigation/BackButton'
import { findListedTours } from '@/lib/listed-tours'
import { TranslationNotice } from '@/components/TranslationNotice'
import { displayName } from '@/lib/display-name'
import { PICTURE_SELECT, usablePictures } from '@/lib/picture'
import { ActionFooter } from '@/components/mantine/ActionFooter'
import { DeleteDocumentButton } from '@/components/editing/DeleteDocumentButton'
import { EditableSection } from '@/components/editing/EditableSection'
import { ContentEditForm } from '@/components/editing/forms/ContentEditForm'
import { LinkButton } from '@/components/editing/LinkButton'
import { ContentDetailsModalContent } from '@/components/mantine/ContentDetailsModal'
import { DetailCover } from '@/components/mantine/DetailCover'
import { getT } from '@/i18n.server'
import { ContentUnlock } from '@/components/payments/ContentUnlock'
import { normalizeLocale, resolveLocalized } from '@/lib/localized'
import { getLocalizedPageDocument } from '@/lib/localized-page'
import { isPopulated } from '@/lib/isPopulated'
import { isLocked } from '@/lib/price'
import { lockedMuseumId } from '@/lib/museum-mode'
import { contentNavigationEntry } from '@/lib/navigation-entry'
import { museumAffordances } from '@/lib/qr-museum'
import { MuseumModeOffer } from '@/components/MuseumModeOffer'
import { asViewer, can, getSession } from '@/lib/session'
import { ShareButton } from '@/components/ShareButton'
import type { Content } from '@/payload-types'
import { AppShellMain, Container, Divider, Stack } from '@mantine/core'
import { BACK_ROW_GAP } from '@/theme'
import { Compass } from 'lucide-react'
import type { Route } from 'next'
import { ContentDetails, ContentGlance, type ContentDetailsProps } from '../ContentDetails'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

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
async function loadContentDetails(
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

  const [object, objectMuseums, author, categories, tours, rightsMuseum, related] =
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
          contents: { contains: id },
          ...(lockedMuseum && { museum: { equals: lockedMuseum } }),
        },
        select: { title: true, thumbnail: true, museum: true },
        populate: {
          toursThumbnails: PICTURE_SELECT,
          museums: { name: true },
        },
        locale,
        depth: 1,
        limit: 6,
        sort: '-updatedAt',
      }),
      // The credit line's holder when it isn't the author (src/lib/content-rights.ts).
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
    author,
    rightsHolder: rightsMuseum?.name ?? (author ? displayName(author) : null),
    // `in` queries don't keep the authored order: restore it.
    categories: categoryIds.flatMap((cid) => categories?.docs.filter((c) => c.id === cid) ?? []),
    // Populated, in order, by the page's localized read (src/lib/localized-page.ts).
    images: (content.images ?? []).filter(isPopulated),
    tours: tours.docs,
    related: related?.docs ?? [],
  }
}

/** The tab names the content; the read is the page's own (React cache). */
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/content/[id]'>): Promise<Metadata> {
  const { lng, id } = await params
  const content = await getLocalizedPageDocument('contents', id, lng)
  return { title: content.title }
}

/**
 * Canonical content page. The author edits metadata and text in place (the
 * section's Edit button opens `ContentEditForm`); the author or museum staff
 * above the author's rank may delete it (`can(…, 'delete')` mirrors the moderation rule). Below the text,
 * `ContentDetails` puts it in context: the object and museum it is about, its
 * author, sources, pictures and the tours that include it.
 *
 * Desktop (≥ md) keeps the same reading column; only the way forward moves.
 * There is no thumb to reach for, so the action sits right under the text
 * and the fixed footer is hidden (DESIGN.md → Desktop), and visitors don't
 * see the "Content" label above the h1 (it read as an eyebrow).
 */
export default async function Content({ params }: PageProps<'/[lng]/content/[id]'>) {
  const { lng, id } = await params
  const content = await getLocalizedPageDocument('contents', id, lng)
  const locked = isLocked(content)
  const reads = Promise.all([
    can('contents', id, 'update'),
    can('contents', id, 'delete'),
    // The museum map with this content open and its object as destination;
    // not offered while the content is locked (buying it comes first).
    locked ? null : contentNavigationEntry(lng, id),
    loadContentDetails(content, id, lng),
    // Its museum's staff print its QR code; opened from outside the app, the
    // museum's own app is offered.
    museumAffordances('content', id),
  ])
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('editing')
  const { t: tn } = await getT('tour-navigation')
  const [canEdit, canDelete, navigationHref, details, { printMuseumId, offer, museumId }] =
    await reads

  // The cover pictures: the content's own, else its object's photo (the piece
  // the text is about); with neither, the content teal stands in.
  const ownPictures = usablePictures(details.images)
  const objectThumbnail = isPopulated(details.object?.thumbnail) ? details.object.thumbnail : null
  const pictures = ownPictures.length ? ownPictures : [objectThumbnail]

  // The way forward (`ActionFooter`: phone footer, inline on desktop). A locked
  // content offers the purchase first; a readable one, the way to it on the
  // map. Mutually exclusive: there is no map entry while locked.
  let forward: ReactNode = null
  if (locked) {
    forward = <ContentUnlock content={content} lng={lng} next={`/${lng}/content/${id}`} fullWidth />
  } else if (navigationHref) {
    forward = (
      <LinkButton
        href={navigationHref}
        size="md"
        fullWidth
        color="museum.8"
        autoContrast
        leftSection={<Compass size={18} aria-hidden />}
      >
        {tn('Find it on the map')}
      </LinkButton>
    )
  }
  // Up a level: the content's object, else its museum, else the navigator.
  let backHref = `/${lng}/navigator`
  if (details.object) backHref = `/${lng}/object/${details.object.id}`
  else if (museumId) backHref = `/${lng}/museum/${museumId}`

  return (
    // AppShellMain reserves room for the fixed footer below (64px, layout.tsx).
    <AppShellMain>
      <Container size="md" py="md">
        {/* `BACK_ROW_GAP` also sets this column's rhythm: the cover then sits
            as far under the back row as on the other detail pages. */}
        <Stack gap={BACK_ROW_GAP}>
          {/* Up a level: back where the visitor came from in the app, else
              (a QR code, a shared link) the work it is about, or its museum. */}
          <BackButton withLanguage href={backHref as Route} />
          {offer && <MuseumModeOffer museum={offer} />}
          <DetailCover pictures={pictures} fallback="content" title={content.title} />
          <TranslationNotice collection="contents" id={id} lng={lng} />
          <EditableSection
            title={t('Content')}
            canEdit={canEdit}
            // Visitors on desktop: no label above the h1 (it read as an eyebrow).
            hideTitleFrom="md"
            // Owner actions together at the section header: Delete beside Edit.
            actions={
              (printMuseumId || canDelete) && (
                <>
                  {printMuseumId && (
                    <ShareButton
                      kind="content"
                      id={id}
                      title={content.title}
                      printMuseumId={printMuseumId}
                      size="xs"
                    />
                  )}
                  {canDelete && (
                    <DeleteDocumentButton
                      collection="contents"
                      id={id}
                      name={content.title}
                      redirectTo={`/${lng}/navigator` as Route}
                      size="xs"
                    />
                  )}
                </>
              )
            }
            // The editor fetches its source text itself, when opened.
            form={canEdit && <ContentEditForm id={id} />}
          >
            <ContentDetailsModalContent
              lng={lng}
              content={content}
              lockedLabel={t('This content is paid. Unlock it to read the full text.')}
              headingOrder={1}
              glance={<ContentGlance content={content} categories={details.categories} />}
            />
          </EditableSection>
          {/* The Thumb-Reach Rule on phones, as on the tour page: the way
              forward is always in view, whatever the length of the text. From
              md it sits inline under the text, at a button's width rather
              than the whole 960px column. */}
          {forward && (
            <ActionFooter size="sm" inlineFrom="md" inlineProps={{ maw: '22rem' }}>
              {forward}
            </ActionFooter>
          )}
        </Stack>
        <Divider my="xl" />
        <ContentDetails content={content} {...details} />
      </Container>
    </AppShellMain>
  )
}
