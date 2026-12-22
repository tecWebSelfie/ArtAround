import { backToTourHref } from '@/features/tours/lib/tour-picker'
import type { Route } from 'next'
import { BackButton } from '@/features/shell/components/BackButton'
import { ContentForm } from '@/features/contents/components/ContentForm'
import { lockedMuseumId } from '@/features/museums/lib/museum-mode'
import { isPopulated } from '@/lib/is-populated'
import { getSession, requireUser } from '@/features/auth/lib/session'
import { safeTourReturnTo } from '@/features/tours/lib/tour-picker'
import { Container } from '@mantine/core'
import { extractID } from 'payload/shared'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'

// Names the browser tab, which read just "Artaround" (WCAG 2.4.2): a fixed
// title, so the metadata needs no read of its own.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('editing')
  return { title: t('New content') }
}

/**
 * Write a new content. Any signed-in user may; `?object=<id>` preselects the
 * object it is about (e.g. from an object page's "Add content"), `?subject=<id>`
 * the artist, movement or event (a subject page's "Write about it").
 *
 * From the tour editor (`?museum=<id>&returnTo=<editor>`, see
 * `src/features/tours/lib/tour-picker.ts`) it is a new stop: the object is chosen among that
 * museum's exhibited ones, `?title=` prefills what the author searched for, and saving returns to the editor with it added.
 */
export default async function NewContentPage({
  params,
  searchParams,
}: PageProps<'/[lng]/content/new'>) {
  const { lng } = await params
  const query = await searchParams
  const param = (key: string) => {
    const value = query[key]
    return typeof value === 'string' ? value : null
  }
  const objectId = param('object')
  const subjectId = param('subject')
  const museumId = param('museum')
  const title = param('title')
  const returnTo = safeTourReturnTo(lng, param('returnTo') ?? undefined)
  // The tour flow needs the museum and returnTo together; the museum alone
  // ("Your museums") only picks the objects offered.
  const tourFlow = Boolean(museumId && returnTo)
  const ownQuery = new URLSearchParams(
    Object.entries({
      object: objectId,
      subject: subjectId,
      museum: museumId,
      title,
      returnTo: tourFlow ? returnTo : null,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
  const user = await requireUser(lng, `/${lng}/content/new${ownQuery.size ? `?${ownQuery}` : ''}`)

  const { payload } = await getSession()
  // The object picker offers one museum's objects: the one the link names
  // (the tour's in the tour flow, the row's on "Your museums"), else the
  // locked one in museum mode (like every list in the app).
  const pickerMuseumId = museumId ?? (await lockedMuseumId())
  // A missing or unreadable id just leaves its field empty.
  const [museum, object, subject] = await Promise.all([
    optional(pickerMuseumId, (id) =>
      payload.findByID({
        collection: 'museums',
        id,
        depth: 0,
        select: { name: true, objects: true },
      }),
    ),
    optional(objectId, (id) =>
      payload.findByID({ collection: 'objects', id, depth: 0, select: { name: true } }),
    ),
    optional(subjectId, (id) =>
      payload.findByID({ collection: 'subjects', id, depth: 0, select: { name: true } }),
    ),
  ])

  // Up a level: the tour being built (its draft restored) when the editor
  // was opened from it, else the work or the subject, else the navigator.
  let backHref = `/${lng}/navigator`
  if (tourFlow && returnTo) backHref = backToTourHref(returnTo)
  else if (object) backHref = `/${lng}/object/${object.id}`
  else if (subject) backHref = `/${lng}/subject/${subject.id}`

  return (
    // A form reads best at a form's measure: the surveyor's md container left
    // every field half-empty on a wide screen (DESIGN.md → Layout).
    <Container component="main" size="sm" py="md">
      <BackButton href={backHref as Route} />
      <ContentForm
        // Cancel leaves for the same parent as the BackButton above.
        cancelHref={backHref as Route}
        author={{
          name: user.name?.fullName ?? user.email,
          avatarUrl: isPopulated(user.avatar) ? user.avatar.url : null,
        }}
        initialTitle={title ?? undefined}
        initialObject={object ? { id: object.id, name: object.name } : null}
        initialSubject={subject ? { id: subject.id, name: subject.name } : null}
        museum={
          museum
            ? {
                name: museum.name,
                objectIds: (museum.objects ?? []).map(extractID),
              }
            : null
        }
        // Back to the tour only in the tour flow, not in plain museum mode.
        returnTo={tourFlow && museum ? returnTo : null}
      />
    </Container>
  )
}

/** The document behind an optional id, or null (no id, or unreadable). */
function optional<T>(id: string | null | undefined, read: (id: string) => Promise<T>) {
  return id ? read(id).catch(() => null) : null
}
