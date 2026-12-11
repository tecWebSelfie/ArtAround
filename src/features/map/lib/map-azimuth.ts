/**
 * How the navigation map on screen is turned, as a camera azimuth
 * (`screenToPlan`), for the GPS simulator's stick in the overlay. The view
 * shown registers a reader (the 3D camera, or the 2D plan, never both) and
 * the stick calls it only when it moves: no listener runs per frame.
 */
const northUp = () => 0
let reader = northUp

/** Makes `read` the azimuth of the map on screen; the returned cleanup undoes it. */
export function showMapAzimuth(read: () => number) {
  reader = read
  return () => {
    if (reader === read) reader = northUp
  }
}

/** The azimuth of the map on screen (north-up while none is shown). */
export const mapAzimuth = () => reader()
