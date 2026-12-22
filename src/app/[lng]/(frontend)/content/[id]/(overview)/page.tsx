import { BackButton } from '@/features/shell/components/BackButton'
import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { pictureSrc, usablePictures } from '@/lib/picture'
import { shareMetadata } from '@/lib/share-metadata'
import { ActionFooter } from '@/components/mantine/ActionFooter'
import { ManageDocument } from '@/features/editing/components/ManageDocument'
import {
  EditableSection,
  EditableSectionProvider,
} from '@/features/editing/components/EditableSection'
import { ContentEditForm } from '@/features/contents/components/ContentEditForm'
import { LinkButton } from '@/components/mantine/LinkButton'
import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'
import { DetailCover } from '@/components/mantine/DetailCover'
import { getT } from '@/i18n.server'
import { ContentUnlock } from '@/features/checkout/components/ContentUnlock'
import { getLocalizedPageDocument } from '@/features/translation/lib/localized-page'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { isLocked } from '@/features/checkout/lib/price'
import { loadContentDetails } from '@/features/contents/lib/content-details'
import { contentNavigationEntry } from '@/features/tour-navigation/lib/navigation-entry'
import { museumAffordances } from '@/features/qr/lib/qr-museum'
import { MuseumModeOffer } from '@/features/museums/components/MuseumModeOffer'
import { can, getSession } from '@/features/auth/lib/session'
import { ShareButton } from '@/features/qr/components/ShareButton'
import { AppShellMain, Container, Divider, Grid, GridCol, Stack } from '@mantine/core'
import { BACK_ROW_GAP } from '@/theme'
import { Compass } from 'lucide-react'
import type { Route } from 'next'
import { ContentDetails, ContentGlance } from '@/features/contents/components/ContentDetails'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

/** The tab names the content; the read is the page's own (React cache). */
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/content/[id]'>): Promise<Metadata> {
  const { lng, id } = await params
  const content = await getLocalizedPageDocument('contents', id, lng)
  // A shared link previews with the content's first picture (else its
  // work's photo). No text: a paid body is the author's to sell.
  const work = (content.objects?.docs ?? []).find(isPopulated)
  const workPhoto = work && isPopulated(work.thumbnail) ? work.thumbnail : null
  return shareMetadata({
    title: content.title,
    image: pictureSrc(usablePictures(filterPopulated(content.images))[0] ?? workPhoto, 'cover'),
  })
}

/**
 * Canonical content page. The author edits metadata and text in place (the
 * section's Edit button opens `ContentEditForm`); the author or museum staff
 * above the author's rank may delete it (`can(…, 'delete')` mirrors the moderation rule). Below the text,
 * `ContentDetails` puts it in context: the object and museum it is about, its
 * author, sources, pictures and the tours that include it.
 *
 * Desktop (≥ md) is two panes in 1140px, like the object page: the cover
 * sticky on the left, the text and its context on the right at a reading
 * measure. There is no thumb to reach for, so the action sits right under the
 * text and the fixed footer is hidden (DESIGN.md → Desktop), and visitors
 * don't see the "Content" label above the h1 (it read as an eyebrow).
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
  // The inline editor is author-only, so the signed-in visitor is the author:
  // their avatar and name stand for the rights holder in the form.
  const { user } = await getSession()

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
    // AppShellMain reserves room for the fixed footer below (64px, layout.tsx);
    // `--page-end` (globals.css) is the air above it, as on the tour page.
    <EditableSectionProvider>
      {' '}
      <AppShellMain>
        {/* 960px on phones and tablets; from md the two panes take 1140px, as
          on the object and tour pages. */}
        <Container size="md" pt="md" className="pb-(--page-end) from-md:max-w-[1140px]">
          {/* `BACK_ROW_GAP` also sets this column's rhythm: the cover then sits
            as far under the back row as on the other detail pages. */}
          <Stack gap={BACK_ROW_GAP}>
            {/* Up a level: back where the visitor came from in the app, else
              (a QR code, a shared link) the work it is about, or its museum. */}
            <BackButton withLanguage href={backHref as Route} />
            {offer && <MuseumModeOffer museum={offer} />}
            {/* Below md the columns stack in the former order (cover, then the
              text). From md the one cover moves into a sticky 5/12 pane, as
              tall as the viewport allows, so the work stays in view while the
              visitor reads about it, and the text column is ~68ch wide instead
              of leaving a third of a 960px column empty. */}
            <Grid gap={{ base: 'md', md: 48 }} align="flex-start">
              <GridCol
                span={{ base: 12, md: 5 }}
                className="from-md:sticky from-md:top-(--site-pane-top) from-md:[--detail-cover-height:min(var(--site-pane-height),640px)]"
              >
                {/* An artwork is shown whole, never cropped (`fit`). */}
                <DetailCover
                  pictures={pictures}
                  fallback="content"
                  title={content.title}
                  fit="contain"
                />
              </GridCol>
              <GridCol span={{ base: 12, md: 7 }}>
                <Stack gap="md">
                  <TranslationNotice collection="contents" id={id} lng={lng} />
                  <EditableSection
                    title={t('Content')}
                    canEdit={canEdit}
                    // The page opens with its title; "Manage", beside the title, leads here.
                    editFromManage
                    // The editor fetches its source text itself, when opened.
                    form={
                      canEdit &&
                      user && (
                        <ContentEditForm
                          id={id}
                          author={{
                            name: user.name?.fullName ?? user.email,
                            avatarUrl: isPopulated(user.avatar) ? user.avatar.url : null,
                          }}
                        />
                      )
                    }
                  >
                    <ContentDetailsModalContent
                      lng={lng}
                      content={content}
                      headingOrder={1}
                      glance={<ContentGlance content={content} categories={details.categories} />}
                      // Share for everyone (printMuseumId, staff only, unlocks
                      // the printable downloads); Manage for who may edit or
                      // delete the content.
                      titleActions={
                        <>
                          <ShareButton
                            kind="content"
                            id={id}
                            title={content.title}
                            printMuseumId={printMuseumId}
                          />
                          {(canEdit || canDelete) && (
                            <ManageDocument
                              collection="contents"
                              id={id}
                              name={content.title}
                              canEdit={canEdit}
                              deleteRedirect={
                                canDelete ? (`/${lng}/navigator` as Route) : undefined
                              }
                              inTitle
                            />
                          )}
                        </>
                      }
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
              </GridCol>
            </Grid>
          </Stack>
        </Container>
      </AppShellMain>
    </EditableSectionProvider>
  )
}
