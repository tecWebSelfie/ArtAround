/**
 * How the navigation map is turned on screen, as camera azimuths
 * (camera-controls' `azimuthAngle`): `azimuth` for the 3D model, `plan` for
 * the 2D plan (`MuseumFloorplan`'s `onTurn`, north-up when it opens),
 * shared outside the 3D canvas: the simulator's stick lives in the overlay
 * and walks the way it points on screen (`screenToPlan`), so it must know how
 * the visitor turned the map. `azimuth` is written by `ReportCameraAzimuth`
 * in `MuseumMap` on every camera update, `plan` by `TourNavigation`; both
 * are read only when the stick moves, so they are plain mutable values, not
 * React state: no re-render per frame.
 * There is one navigation map on screen at a time.
 */
export const mapCamera = { azimuth: 0, plan: 0 }
