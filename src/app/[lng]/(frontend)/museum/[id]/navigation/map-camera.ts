/**
 * The navigation map's camera azimuth (camera-controls' `azimuthAngle`),
 * shared outside the 3D canvas: the simulator's stick lives in the overlay
 * and walks the way it points on screen (`screenToPlan`), so it must know how
 * the visitor turned the map. Written by `ReportCameraAzimuth` in
 * `MuseumMap` on every camera update, read only when the stick moves, so it
 * is a plain mutable value, not React state: no re-render per frame.
 * There is one navigation map on screen at a time.
 */
export const mapCamera = { azimuth: 0 }
