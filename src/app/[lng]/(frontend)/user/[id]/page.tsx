import { getT } from '@/i18n.server'
import { museumScope } from '@/features/museums/lib/museum-mode'
import { asViewer, getSession } from '@/features/auth/lib/session'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { withContentObjects } from '@/features/tour-navigation/lib/stop-objects'
import { SignOutButton } from '@/features/auth/components/SignOutButton'
import { UserPage } from '@/features/profile/components/UserPage'
import { displayName } from '@/features/auth/lib/display-name'
import { TOUR_CARD_POPULATE } from '@/features/tours/lib/tour-summary'
import type { Content, User } from '@/payload-types'
import type { Metadata, Route } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'

/**
 * The profile, read once per request (React `cache`) for the page and its
 * metadata. As the visitor: the email is only returned to its owner.
 *
 * Tours follow the list rule (`LISTED_TOURS`, set on the `authoredTours`
 * join itself in `Users.ts`): planned visits and visit copies stay off it.
 *
 * The author's own tours with no visitable stop (`visitableStops` 0: their
 * stops were deleted or left the map) are hidden from every list by that
 * rule, so the owner would lose the way to the editor. They are read apart,
 * only when the viewer is the profile's person, and shown as "needs fixing".
 *
 * `museumOnly` (museum mode, unless the visitor picked "All"): the tour and
 * content joins keep only the locked museum's work. The page shows that
 * filter as a visible control (`ProfileMuseumFilter`), so a tour the filter
 * hides never just seems missing.
 *
 * The content carousel shows each content's own picture, else the picture of
 * the work it talks about (`stopImage`). Payload keeps a join's nested works
 * as ids, so they are filled in here (`withContentObjects`), as on the tour
 * and content pages; the join itself reaches the contents' own images
 * (`maxDepth: 2` in `Users.ts`).
 */
const readUser = cache(async (id: string, museumOnly: boolean, lng: string) => {
  const [{ payload, user: sessionUser }, scope, viewer] = await Promise.all([
    getSession(),
    museumScope(),
    asViewer(),
  ])
  const isSelf = sessionUser != null && String(sessionUser.id) === id
  const inMuseum = museumOnly && scope
  // The page's language for the joined tours and contents (English where a
  // translation is missing). Without it they read in English on every
  // profile, while the marketplace showed the same tours translated.
  const locale = normalizeLocale(lng) ?? 'en'
  const userRead = payload
    .findByID({
      id,
      collection: 'users',
      locale,
      // The tour deck's cards: covers populated, not each tour's museum or author.
      populate: { tours: TOUR_CARD_POPULATE },
      joins: {
        authoredTours: {
          sort: '-createdAt',
          ...(inMuseum && { where: { museum: { equals: scope.museumId } } }),
        },
        authoredContents: {
          sort: '-createdAt',
          // The join brings the first 10; the heading says how many there are.
          count: true,
          ...(inMuseum && { where: { id: { in: scope.contentIds } } }),
        },
      },
      ...viewer,
    })
    // Only a missing user is a 404; any other failure reaches the error boundary.
    .catch((error: { status?: number }) => {
      if (error?.status === 404) notFound()
      throw error
    })
  // Own tours the list rule hides (no visitable stop). The viewer's session
  // reads them, so a visitor passing `id` of someone else gets nothing.
  // Independent of the profile read (only `id` and the session): one round.
  const ownEmptyToursRead = isSelf
    ? payload
        .find({
          collection: 'tours',
          where: {
            and: [
              { author: { equals: id } },
              { visitableStops: { equals: 0 } },
              { visitCopyOf: { exists: false } },
              { 'generation.generated': { not_equals: true } },
              ...(inMuseum ? [{ museum: { equals: inMuseum.museumId } }] : []),
            ],
          },
          sort: '-createdAt',
          depth: 0,
          pagination: false,
          locale,
          ...viewer,
        })
        .then((found) => found.docs)
    : []
  const [user, ownEmptyTours] = await Promise.all([userRead, ownEmptyToursRead])
  const contents = filterPopulated<Content>(user.authoredContents?.docs)
  // Only contents without a picture of their own need their work's photo.
  const authoredContents = contents.some((content) => !(content.images ?? []).some(isPopulated))
    ? await withContentObjects(payload, contents, locale, viewer)
    : contents
  const byId = new Map(authoredContents.map((content) => [content.id, content]))
  return {
    user: (user.authoredContents
      ? {
          ...user,
          authoredContents: {
            ...user.authoredContents,
            docs: (user.authoredContents.docs ?? []).map((doc) =>
              typeof doc === 'string' ? doc : (byId.get(doc.id) ?? doc),
            ),
          },
        }
      : user) as User,
    scope,
    ownEmptyTours,
    isSelf,
  }
})

/** `?scope=all` lifts the museum filter; any other value (or none) keeps it. */
const museumOnlyParam = (scope: string | string[] | undefined) => scope !== 'all'

/** The tab names the person. */
export async function generateMetadata(props: PageProps<'/[lng]/user/[id]'>): Promise<Metadata> {
  const [{ id, lng }, { scope }] = await Promise.all([props.params, props.searchParams])
  const read = await readUser(id, museumOnlyParam(scope), lng).catch(() => null)
  return read ? { title: displayName(read.user) } : {}
}

export default async function getUserById(props: PageProps<'/[lng]/user/[id]'>) {
  const [{ id, lng }, { scope: scopeParam }] = await Promise.all([props.params, props.searchParams])
  const museumOnly = museumOnlyParam(scopeParam)
  // Started before the translations, so the two loads overlap.
  const read = readUser(id, museumOnly, lng)
  const { t } = await getT('editing')
  const { user, scope, ownEmptyTours, isSelf } = await read
  // Any per-museum role (the user's membership joins): their own profile then
  // links to "Your museums", where that work starts.
  const holdsRole = [user.directorOf, user.curatorOf, user.verifiedAt].some(
    (join) => (join?.docs?.length ?? 0) > 0,
  )

  return (
    <UserPage
      user={user}
      isSelf={isSelf}
      needsFixingTours={ownEmptyTours}
      // Only in museum mode: the filter the carousels below follow.
      museumFilter={scope ? { name: scope.name, museumOnly } : undefined}
      museumsHref={isSelf && holdsRole ? (`/${lng}/my-museums` as Route) : undefined}
      accountActions={
        // Client-side, so the NavBar's session mirror clears together with the cookie.
        isSelf && <SignOutButton label={t('Sign out')} />
      }
    />
  )
}
