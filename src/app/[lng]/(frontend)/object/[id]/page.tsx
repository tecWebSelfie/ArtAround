import { BackButton } from '@/features/shell/components/BackButton'
import { subjectsOfWork } from '@/features/subjects/lib/subjects'
import {
  EditableSection,
  EditableSectionProvider,
} from '@/features/editing/components/EditableSection'
import { ManageDocument } from '@/features/editing/components/ManageDocument'
import { ObjectMetadataForm } from '@/features/objects/components/ObjectMetadataForm'
import { LinkButton } from '@/components/mantine/LinkButton'
import { ObjectDetailsContent } from '@/features/objects/components/ObjectDetailsModal'
import { getT } from '@/i18n.server'
import { isPopulated } from '@/lib/is-populated'
import { pictureSrc } from '@/lib/picture'
import { shareMetadata } from '@/lib/share-metadata'
import { getLocalizedPageDocument } from '@/features/translation/lib/localized-page'
import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { museumAffordances } from '@/features/qr/lib/qr-museum'
import { MuseumModeOffer } from '@/features/museums/components/MuseumModeOffer'
import { can, getSession } from '@/features/auth/lib/session'
import { loadObjectRelated } from '@/features/objects/lib/object-related'
import { ShareButton } from '@/features/qr/components/ShareButton'
import { ObjectModelActions } from '@/features/object-models/components/ObjectModelActions'
import { DetailCover } from '@/components/mantine/DetailCover'
import { BACK_ROW_GAP } from '@/theme'
import { Box, Container, Grid, GridCol, Group, Stack } from '@mantine/core'
import { FilePlus } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import type { Metadata } from 'next'

/** The tab names the work; the read is the page's own (React cache). */
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/object/[id]'>): Promise<Metadata> {
  const { lng, id } = await params
  const object = await getLocalizedPageDocument('objects', id, lng)
  // A shared link previews with the work's description and photo.
  const photo = isPopulated(object.thumbnail) ? object.thumbnail : null
  return shareMetadata({
    title: object.name,
    description: object.description,
    image: pictureSrc(photo, 'cover'),
  })
}

/**
 * Canonical object page. Shows the visitor's language; its owner edits the
 * source-locale name and description in place. Anyone signed in can write a
 * content about it (dedicated page, object preselected).
 *
 * Phones read one column (cover inside the details). From `md` the page is
 * two panes in a 1140px container: the cover alone on the left (photo,
 * lightbox and 3D model, the same `DetailCover`), sticky under the site
 * header and never taller than the viewport, and the details, their inline
 * editing and the actions on the right.
 */
export default async function Object({ params }: PageProps<'/[lng]/object/[id]'>) {
  const { lng, id } = await params
  const { payload, user } = await getSession()
  const canEditPromise = can('objects', id, 'update')
  // Photo included (populated by getLocalizedPageDocument).
  const objectRead = getLocalizedPageDocument('objects', id, lng)
  const reads = Promise.all([
    objectRead,
    // Its authors, movements and events need only the object: chained onto
    // its read, they load alongside the rest instead of while rendering.
    objectRead.then((doc) => subjectsOfWork(doc, lng)),
    canEditPromise,
    // The owner's source-locale text for the inline form, alongside the rest.
    canEditPromise.then((allowed) =>
      allowed
        ? payload.findByID({
            collection: 'objects',
            id,
            locale: 'en',
            depth: 0,
            select: { name: true, description: true, wikidataId: true, inventoryNumber: true },
          })
        : null,
    ),
    // Its museum's staff print its QR code; opened from outside the app, the
    // museum's own app is offered.
    museumAffordances('object', id),
    // What to do next with this work: the contents about it, the tours that
    // stop at it and its museum, read as the visitor (src/features/objects/lib/object-related.ts).
    objectRead.then((doc) => loadObjectRelated(doc, lng)),
  ])
  // Observed at once: a missing work rejects these reads (`notFound()`)
  // while the page still awaits its translations below, which logged an
  // unhandled rejection on every 404. `await reads` still throws it.
  reads.catch(() => undefined)
  // `t` on its own statement, so `i18next-cli extract` sees its namespace;
  // the reads above were started first and keep loading meanwhile.
  const { t } = await getT('editing')
  const [object, subjects, canEdit, source, { printMuseumId, offer, museumId }, related] =
    await reads
  // The form's preview reuses the populated photo.
  const photo = isPopulated(object.thumbnail) ? object.thumbnail : null
  const thumbnail = photo && { id: photo.id, url: pictureSrc(photo, 'card') }
  const model = isPopulated(object.model) ? object.model : null
  // Its managers edit it and (re)generate the 3D model with a preview to
  // review; a hand-uploaded model is never replaced.
  let manage: ReactNode = null
  if (canEdit && user) {
    manage =
      model && model.userGenerated ? (
        <ManageDocument collection="objects" id={id} name={object.name} canEdit />
      ) : (
        <ObjectModelActions
          objectId={id}
          name={object.name}
          hasModel={Boolean(model)}
          viewer={{ id: String(user.id), isSuperAdmin: Boolean(user.isSuperAdmin) }}
        />
      )
  }

  return (
    // `maw` widens Mantine's `md` container (960px) to 1140px from md only.
    // Bottom: `--page-end` (globals.css), the shared air under a page's last block.
    <EditableSectionProvider>
      {' '}
      <Container component="main" size="md" pt="md" className="pb-(--page-end)" maw={{ md: 1140 }}>
        {/* `BACK_ROW_GAP` between the back row and the cover (the media pane
          from md, the details' inline cover on phones), as on the museum,
          tour and content pages. */}
        <Stack gap={BACK_ROW_GAP}>
          {/* Up a level: back where the visitor came from in the app, else (a QR
          code, a shared link) the work's museum. */}
          <BackButton
            withLanguage
            href={(museumId ? `/${lng}/museum/${museumId}` : `/${lng}/navigator`) as Route}
            manage={manage}
          />
          <Grid gap={{ base: 0, md: 48 }} align="flex-start">
            {/* Desktop media pane: the cover fills the viewport's height under the
            site header (capped, so it stays a picture beside the text, not a
            wall), with the same lightbox and 3D toggle as on phones. */}
            <GridCol span={{ md: 5 }} visibleFrom="md" pos="sticky" top="var(--site-pane-top)">
              <DetailCover
                pictures={[photo]}
                model={model}
                title={object.name}
                height="min(var(--site-pane-height), 640px)"
                // The work whole, never cropped.
                fit="contain"
              />
            </GridCol>
            <GridCol span={{ base: 12, md: 7 }}>
              {offer && (
                <Box mb="md">
                  <MuseumModeOffer museum={offer} />
                </Box>
              )}
              <TranslationNotice collection="objects" id={id} lng={lng} />
              <EditableSection
                title={t('Object')}
                canEdit={canEdit}
                // The page opens with the work's name; "Manage", in the back row, leads here.
                editFromManage
                form={
                  source && <ObjectMetadataForm object={{ ...source, id }} thumbnail={thumbnail} />
                }
              >
                {/* The inline cover is the media pane's job from md. */}
                <ObjectDetailsContent
                  object={object}
                  related={related}
                  subjects={subjects}
                  lightbox
                  coverHiddenFrom="md"
                  headingOrder={1}
                  // Share link and QR are for everyone; printMuseumId (staff
                  // only) just unlocks the printable downloads.
                  share={
                    <ShareButton
                      kind="object"
                      id={id}
                      title={object.name}
                      printMuseumId={printMuseumId}
                    />
                  }
                />
              </EditableSection>
              {user && (
                <Group mt="md">
                  <LinkButton
                    href={`/${lng}/content/new?object=${id}` as Route}
                    variant="light"
                    leftSection={<FilePlus size={16} />}
                  >
                    {t('Write a content about this object')}
                  </LinkButton>
                </Group>
              )}
            </GridCol>
          </Grid>
        </Stack>
      </Container>
    </EditableSectionProvider>
  )
}
