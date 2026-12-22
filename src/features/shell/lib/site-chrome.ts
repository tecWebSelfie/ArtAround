/**
 * Server-only read of what the navigation chrome shows (account entry, museum
 * switch), shared per request by the frontend layout (`SiteHeader`) and the
 * `(tabs)` layout (`NavBar`) through `React.cache`. Client half: `nav-shared`.
 */
import 'server-only'

import { toNavAccount } from '@/features/shell/lib/nav-account'
import type { MuseumOption } from '@/features/museums/components/MuseumSwitch'
import { museumScope } from '@/features/museums/lib/museum-mode'
import { museumAccent } from '@/features/museums/lib/museum-color'
import { isMuseumPoint } from '@/features/museums/lib/museum-location'
import { filterPopulated } from '@/lib/is-populated'
import { PICTURE_SELECT, pictureSrc } from '@/lib/picture'
import { getSession } from '@/features/auth/lib/session'
import { cache } from 'react'

/**
 * Everything the app's navigation chrome shows about the visitor and the
 * museum scope: the account entry and the museum switch. Two places render
 * it from the same data: the phone's bottom bar (tabs layout) and the
 * desktop top bar (`SiteHeader`, frontend layout). `cache` makes both share
 * one round of Local API reads per request. The museums the visitor works
 * on are not chrome: "Your museums" reads them (`readMyMuseums`).
 */
export const getSiteChrome = cache(async () => {
  // Local API session (cookie): decides the account entry.
  const { payload, user } = await getSession()
  // Museum mode: the switch shows the locked museum (or "All museums") and
  // lists every museum; the two reads run together.
  const [scope, museums] = await Promise.all([
    museumScope(),
    payload.find({
      collection: 'museums',
      limit: 200,
      depth: 1,
      sort: 'name',
      select: { name: true, location: true, palette: true, thumbnails: true },
      // Only the picture's URLs: the switch's rows show the museum's first photo.
      populate: { museumThumbnails: PICTURE_SELECT },
    }),
  ])

  return {
    account: user ? toNavAccount(user) : null,
    currentMuseum: scope ? { id: scope.museumId, name: scope.name, palette: scope.palette } : null,
    museums: museums.docs.map((museum): MuseumOption => {
      const point = museum.location?.latlng
      return {
        id: museum.id,
        name: museum.name,
        city: museum.location?.city,
        // Shade 6 of the museum's palette: its photo's ring in the museum switch.
        color: museumAccent(museum.palette),
        imageUrl: pictureSrc(filterPopulated(museum.thumbnails)[0], 'card'),
        // For the "near you" mark, computed in the browser.
        point: isMuseumPoint(point) ? point : null,
      }
    }),
  }
})
