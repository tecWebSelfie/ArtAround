import { normalizeRoomCode, ROOM_CODE_PATTERN } from '@/features/group-tours/lib/group'
import { findGroupRoom } from '@/features/group-tours/lib/group-room'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { tourMuseumId } from '@/features/tour-navigation/lib/tour-navigation'
import { getSession } from '@/features/auth/lib/session'
import { hasNoStopsToVisit } from '@/features/tour-navigation/lib/tour-stops'
import { getTourStartAccessById } from '@/features/tour-navigation/lib/tour-start-access'
import { plannedChildrenAges } from '@/features/plan-visit/lib/reading-profile'
import { GroupRoomPage } from '@/features/group-tours/components/GroupRoomPage'
import { nullIfMissing } from '@/lib/null-if-missing'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'
import { cache } from 'react'
import { pictureSrc } from '@/lib/picture'

/**
 * The room behind a code, read once per request (metadata and page share it).
 * `unavailable`: LiveKit didn't answer, which says nothing about the group, so
 * it isn't read as an ended one.
 */
const readRoom = cache(async (code: string) => {
  if (!ROOM_CODE_PATTERN.test(code)) return { room: null, unavailable: false }
  try {
    return { room: await findGroupRoom(code), unavailable: false }
  } catch (error) {
    console.error('Group room unavailable', error)
    return { room: null, unavailable: true }
  }
})

// The tab names the group (its name, else its code), or says it has ended:
// it read just "Artaround" before, like every page without its own title.
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/room/[code]'>): Promise<Metadata> {
  const code = normalizeRoomCode((await params).code)
  const read = readRoom(code)
  const { t } = await getT('group')
  const { room: found, unavailable } = await read
  if (unavailable) return { title: `${t('Group code')} ${code}` }
  if (!found) return { title: t('This group has ended') }
  return { title: found.groupName || `${t('Group code')} ${code}` }
}

/**
 * A group's page (`/[lng]/room/{code}`): the link and QR code the host shares.
 * Visitors who are not in the group yet get the join form; members get the
 * waiting room until the host starts the tour (then GroupProvider moves
 * everyone into it). An unknown or ended code shows that the group is over.
 */
export default async function RoomPage({ params }: PageProps<'/[lng]/room/[code]'>) {
  const { lng, code: raw } = await params
  // `params` arrive decoded already: decoding again would throw on a literal `%`.
  const code = normalizeRoomCode(raw)
  // The room (LiveKit) and the session (Payload) don't depend on each other.
  const [{ room, unavailable }, { payload }] = await Promise.all([readRoom(code), getSession()])
  const readTour = room
    ? await payload
        .findByID({
          collection: 'tours',
          id: room.tourId,
          depth: 1,
          locale: normalizeLocale(lng) ?? 'en',
          // Only counted (`hasNoStopsToVisit`): keep the populated stops to their title.
          populate: { contents: { title: true } },
          select: {
            title: true,
            thumbnail: true,
            museum: true,
            generation: true,
            contents: true,
            visitableStops: true,
          },
        })
        .catch(nullIfMissing)
    : null
  // A group whose tour has nothing left to visit is over for its guests: they
  // see "the group ended" instead of a waiting room that leads nowhere.
  const tour = !readTour || hasNoStopsToVisit(readTour) ? null : readTour
  // Recheck current access for the host; a stale room code is not an entitlement.
  const startAccess = tour ? await getTourStartAccessById(payload, tour.id) : null
  const thumbnail = tour && typeof tour.thumbnail === 'object' ? tour.thumbnail : null
  const thumbnailUrl = pictureSrc(thumbnail, 'card')

  return (
    <GroupRoomPage
      code={code}
      unavailable={unavailable}
      hostName={room?.hostName ?? ''}
      groupName={room?.groupName ?? ''}
      showResults={room?.showResults ?? false}
      tour={
        tour
          ? {
              id: tour.id,
              // The tour map lives in its museum's navigation (tourNavigationPath).
              museumId: tourMuseumId(tour),
              title: tour.title,
              childrenAges: plannedChildrenAges(tour.generation?.request),
              thumbnail: thumbnailUrl ? { url: thumbnailUrl, alt: thumbnail?.alt ?? '' } : null,
              canStart: startAccess?.canStart ?? false,
            }
          : null
      }
    />
  )
}
