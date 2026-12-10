# App single-floor audit (ArtAround, multi-floor tour navigation)

Scope: read-only audit of `C:/Users/capri/Desktop/ArtAround` (branch `db-populate`, 2026-12-10). "Sources" are repository files with line numbers (paths relative to the repo root; `NAV` = `src/app/[lng]/(frontend)/museum/[id]/navigation`). Pascal facts come from the installed `node_modules/@pascal-app/*` dist files.

## Q1. Inventory of single-floor assumptions by area, what breaks with 2-3 stacked floors, minimal change, effort

### Takeaway

The world-space 3D layer (navmesh, `objectNavigationPoint`, `findPath`, room-label heights) is already mostly multi-level-capable. Most breakage comes from the 2D layer, which works on plan `[x, z]` and throws away `y`. That covers rooms and doors (`museum-rooms.ts`), directions sampling, every "nearest" distance, GPS projection, proximity, tour ordering and the 2D plan, which is hard-wired to `groundLevelId`. There is also no level-transition (stairs/lift) model anywhere: no "change floor" step and no viewed-floor UI. Rough total: the navmesh needs an S/M verification, the 3D map, 2D plan and directions each need M/L work, and the remaining areas are S each.

### Cited Findings

**Pascal capabilities (what we can build on)**

- `LevelNode` has `level` (number, default 0), `baseElevation` and `height` (storey height, floor-to-floor). Its world Y is the "computed stack position" plus `baseElevation`. — [level.js](node_modules/@pascal-app/core/dist/schema/nodes/level.js)
- Pascal ships `stair`, `elevator` and `floor-opening` node kinds. — [schema/nodes](node_modules/@pascal-app/core/dist/schema/nodes/)
- The elevator node carries `fromLevelId`, `toLevelId`, `servedLevelIds`, `disabledLevelIds`, `serviceOnlyLevelIds` and `defaultLevelId`. These are usable landings for off-mesh connections. — [elevator.js:30-35](node_modules/@pascal-app/core/dist/schema/nodes/elevator.js)
- Stairs and elevators are both `category: 'structure'`, `surfaceRole: 'joinery'`. — [stair/definition.render.js:9-10](node_modules/@pascal-app/nodes/dist/stair/definition.render.js), [elevator/definition.render.js:18-19](node_modules/@pascal-app/nodes/dist/elevator/definition.render.js)
- The viewer store has `levelMode: 'stacked'|'exploded'|'solo'|'manual'` and `hideLevelsAboveSelection` ("stacked, with every level above the selected one hidden… Set by the host… never persisted"). `selection.levelId` also lives there. — [use-viewer.d.ts:19,108-115](node_modules/@pascal-app/viewer/dist/store/use-viewer.d.ts)
- `FloorplanPreview` accepts `levelId`, `onLevelChange` and `showLevelSelector`. — [floorplan-preview.d.ts:9-18](node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.d.ts)
- The item schema has `attachTo: 'wall'|'wall-side'|'ceiling'` plus `wallId`/`wallT`. — [item.js:91,121-123](node_modules/@pascal-app/core/dist/schema/nodes/item.js)

**A. Navmesh generation at map save — effort S/M**

- `collectNavGeometry` collects every `structure`/`furnish` node of every level. It excludes elevators (`DEDICATED_COLLIDER_NODE_TYPES = ['elevator']`) and ceilings, but includes slabs and stairs. — [nav-geometry.ts:43-45,95-110](src/lib/pascal/nav-geometry.ts)
- Nothing filters by level, so a save already yields one navmesh holding every floor's slabs. — [utils.ts:18-31,54-59](src/lib/pascal/utils.ts)
- The editor resets levels to their true heights before extraction (`snapLevelsToTruePositions({ readOnly: true })`), so levels shown exploded or solo do not distort the mesh. — [MapEditor.tsx:89-97](<src/app/[lng]/(frontend)/museum/[id]/edit/mapeditor/MapEditor.tsx>)
- Profiles: pedestrian climb 0.17 m and slope 35°; wheelchair climb 0.02 m and slope 4.57°; `walkableHeightWorld: 2`. — [navmesh-options.ts:4-7,24](src/lib/pascal/navmesh-options.ts)
- The docs state that elevator endpoints are not authored. They prescribe `addOffMeshConnection` at save time with `isOffMeshConnectionConnected`. — [docs/tour-navigation.md:411-416](docs/tour-navigation.md)
- Breaks:
  - Stairs only connect floors if their risers are at most 0.17 m and the upper slab has a `floor-opening`. Steeper stairs leave the floors as disconnected islands, so `findPath` returns no `COMPLETE_PATH` and the strip shows "No route available".
  - The wheelchair mesh can never cross floors without elevator off-mesh links.
  - A ceiling excluded as "not a floor" does not matter, but the upper slab's underside could cut lower-floor clearance (2 m height) where floor-to-floor < ~2.3 m.
- Minimal change:
  1. At save, build off-mesh connections from each elevator's served levels, at the cab's position on each landing slab (bidirectional, flagged "elevator"; both profiles).
  2. Optionally add stair links if the stair geometry fails climb.
  3. Persist the links with the navmesh (`Museums.navMesh` / `navMeshWheelchair`).
  4. Verify with a 2-floor fixture.

**B. Runtime routing — effort S**

- `objectNavigationPoint` uses world bounds and searches ±0.6 m vertically around `bounds.min.y`. It is level-correct. — [navigation.ts:14-27](src/lib/pascal/navigation.ts)
- `museumNavigationRoute` calls `findPath` with half-extents `[0.5, 0.6, 0.5]` and accepts only complete paths. It is level-correct and becomes multi-floor once A connects the floors. — [navigation.ts:34-42](src/lib/pascal/navigation.ts)
- `snapToNavMesh(navMesh, [x, z], floor)` takes the plan estimate at the pin's height, with `SNAP_EXTENTS = [4, 2, 4]`. — [live-route.ts:37,62-71](src/lib/live-route.ts)
- `useLivePosition` passes `floor = pin?.[1] ?? 0`. — [use-route-guidance.ts:134-138](NAV/use-route-guidance.ts)
- Breaks:
  - A GPS-estimated or simulated walk up the stairs stays snapped to the pin's floor, because the floor comes from the pin and not from the live position.
  - The ±2 m vertical search may grab the wrong storey at landings.
  - Minimal change: snap at the previous live position's height (or the corridor's current polygon), not the pin's.
- `walkOnNavMesh` uses `moveAlongSurface`, which can follow stairs if they are connected. It returns plan offsets only (east/north), so the next snap still uses the pin's height. — [live-route.ts:79-97](src/lib/live-route.ts)
- Breaks: the simulator can't change floor. Minimal change: return/keep the 3D landing point.
- `followRoute` corridor slack is a plan-only `Math.hypot(dx, dz)`. Above and below a stairwell, plan distance ≈ 0 across floors. — [live-route.ts:123](src/lib/live-route.ts)
- Change: include `dy`.
- Off-mesh links: navcat's `pathCorridor.movePosition` cannot walk across an off-mesh connection; Detour-style corridors need explicit off-mesh traversal. Inferred, not verified in navcat source: see Gaps.
- `useActivePath`'s `AWAY_FROM_DESTINATION` check is plan-only. — [use-route-guidance.ts:174](NAV/use-route-guidance.ts)
- Breaks: a visitor pinned at a destination directly above or below counts as "there". Change: use 3D distance.

**C. Route start, nearest service/exit, tour entrance — effort S**

- `MuseumMap`'s `distance` is plan-only (`Math.hypot(from[0]-to[0], from[2]-to[2])`). `nearest` picks the closest service or exit by that distance. — [MuseumMap.tsx:196-212,239-255](NAV/MuseumMap.tsx)
- `routeStart`/`nearestEntrance` take an injected `distance`. — [route-start.ts:52-82](src/lib/route-start.ts)
- `tourStartEntrance` uses `[position[0], position[2]]` of entrances and works with a plan hypot. These are level-local stored positions, so entrances and works on different floors become comparable in plan only. — [tour-entrance.ts:35-46](src/lib/tour-entrance.ts)
- Breaks: "Nearest toilets" may choose a toilet directly above on another floor (plan distance 0) over one 10 m away on the same floor. The fix is to rank by route length (`findPath` length) or by 3D distance plus a floor-change penalty.
- `placedEntrances`/`collectMuseumMarkers` are level-agnostic and need no change. — [markers-in-map.ts:14-39](src/lib/pascal/museum-plugin/markers-in-map.ts)

**D. Rooms, doors, directions — effort M/L**

- `museum-rooms.ts` states the assumption outright: "Museums are one level whose building sits at the origin, so level-local plan coordinates equal world coordinates (the same assumption the navmesh is baked with)." — [museum-rooms.ts:9-11](src/lib/museum-rooms.ts)
- `Room`, `Door` and `PlacedObject` are `[x, z]` only, with no `levelId`. — [museum-rooms.ts:13-16](src/lib/museum-rooms.ts)
- `roomsOf` collects every zone of every level. — [museum-rooms.ts:38-53](src/lib/museum-rooms.ts)
- `doorsOf` collects every wall and door. — [museum-rooms.ts:60-86](src/lib/museum-rooms.ts)
- `objectsOf` takes `node.position[0], [2]` (level-local; for wall-attached items the frame is unverified, see Gaps). — [museum-rooms.ts:89-97](src/lib/museum-rooms.ts)
- `roomAt(rooms, point)` returns the first polygon containing the point. With stacked floors whose zones overlap in plan, it returns an arbitrary floor's room. — [museum-rooms.ts:100-102](src/lib/museum-rooms.ts)
- `samplePath` drops `y` (`const [ax, , az]`) and `buildDirections` looks up `roomAt` per 0.5 m sample. The door search is plan-only within 2 m (`DOOR_RADIUS`), so it can name a door on the floor above or below. There are only three step kinds: `start | enter | arrive`. — [tour-directions.ts:16-22,35-52,85,108-114](src/lib/tour-directions.ts)
- `turnBetween` is a plan cross product. It is fine per floor but meaningless on a stair/lift leg. — [tour-directions.ts:59-65](src/lib/tour-directions.ts)
- Minimal change:
  - Add `levelId` (and a level elevation range) to `Room`, `Door` and `PlacedObject` by walking `parentId` up to the `level` node.
  - Make `samplePath` keep `y` and resolve each sample's level from its height.
  - Make `roomAt(rooms, point, levelId)` filter by level.
  - Add a step kind `{ kind: 'floor'; via: 'stairs'|'lift'|'ramp'; from: levelName; to: levelName; direction: 'up'|'down' }`, emitted when the sample level changes. Classify `via` by the nearest stair or elevator node, or by the off-mesh link flag.
  - The step after a floor change should be `start`-like, with no turn, since the heading is lost.
- `DirectionsBar` renders sentences only for `start`/`enter`/`arrive`. A new step kind needs new sentences and an icon (the timeline bullet is currently `Footprints`/`MapPinCheck`). — [DirectionsBar.tsx:39-59,265](NAV/DirectionsBar.tsx)
- `use-route-guidance` progress uses `distanceAlongPath(samples, [x, z])` on plan samples. On overlapping floors the closest segment may be on the wrong floor. — [use-route-guidance.ts:64-67](NAV/use-route-guidance.ts)
- Change: 3D samples, or filter the samples to the live level.

**E. 3D map (MapViewer, MuseumMap, journey framing, orbit) — effort M**

- `MapViewer` frames the union of all non-site node bounds (every floor) and calls `keepCameraAboveFloor(controls, bounds)`. — [MapViewer.tsx:75-88](src/components/pascal/MapViewer.tsx)
- `keepCameraAboveFloor` sets `maxPolarAngle` and `setBoundary(bounds)`. The boundary is the whole building, so on an upper floor the orbit centre can sink to ground level. — [orbit-limits.ts:20-23](src/lib/pascal/orbit-limits.ts)
- Change: recompute the boundary for the viewed level (that level's bounds, min y = its floor).
- The `Viewer` gets no level props, so Pascal's default `levelMode` applies (stacked). With a slanted top-down camera (`VIEW_POLAR = 0.88`), upper slabs, roofs and walls occlude the lower floors' avatar, works and route. — [MapViewer.tsx:160-168](src/components/pascal/MapViewer.tsx), [MuseumMap.tsx:52-53](NAV/MuseumMap.tsx)
- Minimal change: set `useViewer` `selection.levelId` to the viewed level and turn on `hideLevelsAboveSelection` (or `levelMode: 'solo'`) from the navigation map. This is a host-owned, non-persisted flag per the d.ts.
- `NavigationPath` draws with `depthTest={false}` and `renderOrder 1000`. A route spanning floors would draw through hidden or visible slabs. — [MuseumMap.tsx:630-667](NAV/MuseumMap.tsx)
- Change: split the route by level and draw the off-floor part faded or dashed, or hide it. Draw a marker at the stair or lift.
- `journeyView` computes the target y as the mean y of the points ("the route lies on floors, so its height spread is negligible"). A two-floor route puts the target mid-air between storeys. — [journey-view.ts:55-70](src/lib/pascal/journey-view.ts)
- Change: frame only the current-level segment (from the live position to the floor-change point), or frame each leg when the viewed level changes.
- `FrameJourney` frames `route.path` or its ends. — [MuseumMap.tsx:500-503](NAV/MuseumMap.tsx)
- Avatar, flag and labels use world points (`position ?? route.start`, `route.end`), so they sit at the correct height. The issue is only visibility once upper levels are hidden: the destination flag on a hidden upper floor disappears. — [MuseumMap.tsx:305-340](NAV/MuseumMap.tsx)
- `RoomLabels` already reads each zone's world y ("carries its level's elevation"), but it shows every floor's labels at once and needs to filter by the viewed level. — [RoomLabels.tsx:76-81](src/components/pascal/RoomLabels.tsx)
- `WorkOutlines` outlines every work on all floors and needs the same level filter. — [MuseumMap.tsx:368-395](NAV/MuseumMap.tsx)
- `screenToPlan` and `planAzimuth` are pure plan rotations and level-agnostic. — [journey-view.ts:115-127](src/lib/pascal/journey-view.ts)

**F. 2D plan (MuseumFloorplan) — effort M**

- `FloorplanPreview levelId={groundLevelId(nodes)} showLevelSelector={false}`. The comments say "The compass and the floor picker are off too (museums have one floor)". — [MuseumFloorplan.tsx:88-105](src/components/pascal/MuseumFloorplan.tsx)
- `useWorks` draws every work of every level at `position[0], position[2]`. — [MuseumFloorplan.tsx:125-140](src/components/pascal/MuseumFloorplan.tsx)
- `useClosedDoors` already filters to `wall.parentId === groundLevelId` ("Only the level the plan shows"). It must follow the viewed level instead. — [MuseumFloorplan.tsx:148-175](src/components/pascal/MuseumFloorplan.tsx)
- `PlanLayer` draws the full route polyline as `x,z` and places the visitor and flag discs without regard to level. A multi-floor route would overdraw the shown floor with another floor's segment. — [MuseumFloorplan.tsx:291-317](src/components/pascal/MuseumFloorplan.tsx)
- Minimal change:
  - Pass the viewed `levelId` and `onLevelChange`, and show Pascal's selector or our own.
  - Filter works, closed doors, route segments, visitor and flag by level.
  - Draw a stairs/lift disc at the floor-change point.

**G. Markers, services, entrances, exits — effort S**

- `groundLevelId` ranks levels by `level` value (0 first, then 1, -1, 2…). The comment says "museums so far have one floor, so all of them go to the ground level". It is only used to nest legacy root markers and as a fallback. — [marker-hierarchy.ts:25-42,49-75](src/lib/pascal/museum-plugin/marker-hierarchy.ts)
- Legacy nesting is applied on load and in the permission diff. — [loadable-map.ts:13](src/lib/pascal/loadable-map.ts), [map-permissions.ts:39](src/lib/pascal/map-permissions.ts)
- This is acceptable for legacy data, but the comment and the fallback must stay documented as legacy-only.
- `MarkerPlacementTool` places markers under `selection.levelId ?? groundLevelId` in level-local coordinates. Its comment says "Museum buildings sit at the origin, so level-local x/z are also the plan positions". It is already level-correct when the editor has a level selected. — [MarkerPlacementTool.tsx:26-29,56,72,96](src/lib/pascal/museum-plugin/MarkerPlacementTool.tsx)
- The marker's stored `position` is level-local, so consumers that read `position[0], position[2]` lose the level: `tour-entrance.ts:37` and `plan-tour/route.ts:193-197`. — [tour-entrance.ts:37](src/lib/tour-entrance.ts), [plan-tour/route.ts:193-197](src/app/api/plan-tour/route.ts)
- `services-store.ts` holds only the editor's selected service type. No change needed. — [services-store.ts:4-18](src/lib/pascal/museum-plugin/services-store.ts)
- Visitor UI:
  - Service and exit labels ("Nearest toilets", "Nearest exit") and Spotlight `service:${node.id}` entries carry no floor. With several toilets on several floors, the visitor can't tell them apart.
  - Add the level name to the Spotlight items and to the destination label.
  - Sources: [navigation-commands.ts:75-97,334-353,439](NAV/navigation-commands.ts), [NavigationServices.tsx:20-40](NAV/NavigationServices.tsx)
- The "Where are you?" entrances and `useNamedEntrances` have no floor in their names. Entrances are normally on the ground floor, so this is low priority. — [TourNavigation.tsx:135](NAV/TourNavigation.tsx)

**H. Objects — effort S**

- `placedObjectIds`, the `visitableTour` filter and `NavigationObjectActions.canLocate` are id-only and level-agnostic. No change needed. — [tour-navigation.ts:224-241,275-280](src/lib/tour-navigation.ts), [TourNavigationShell.tsx:115](NAV/TourNavigationShell.tsx)
- `MuseumMap.point(id)` resolves a work's live mesh in world space, so it is level-correct. — [MuseumMap.tsx:181-188](NAV/MuseumMap.tsx)
- `PlacedObject.point` (plan, no level) feeds `startPoint` for GPS before a route exists. — [use-tour-navigation.ts:393](NAV/use-tour-navigation.ts)
- It also feeds `tourStartEntrance` (`objects`). — [use-tour-navigation.ts:456-478](NAV/use-tour-navigation.ts)

**I. GPS, proximity, simulator — effort S/M**

- `gps.ts` is plan-only by design: the estimate is the anchor plus the east/north offset, with north = −z. Altitude is ignored. — [gps.ts:52-58](src/lib/gps.ts)
- Indoor GPS can't tell floors apart, so the floor must come from the pin, the route or an explicit confirmation. This is an inference; see Gaps.
- The `here` point is an estimate or `[route.position[0], route.position[2]]`, without a level. — [use-tour-navigation.ts:399-401](NAV/use-tour-navigation.ts)
- `NavigationProximity` filters works by `roomAt` of the visitor and the work. Without a level it can suggest a work directly above. — [NavigationProximity.tsx:42-64](NAV/NavigationProximity.tsx)
- `work-in-front` ranks by plan distance and angle. — [work-in-front.ts:44-63](src/lib/work-in-front.ts)
- `proximity-works` wraps it. — [proximity-works.ts:6-20](src/lib/proximity-works.ts)
- `nearby-suggestions` also uses `roomAt` for the visitor and objects. — [nearby-suggestions.ts:32-35](src/lib/nearby-suggestions.ts)
- Change: pass the visitor's level and filter `works`/`objects` to it.
- `GpsSimulator` turns the stick into an east/north walk through `walk()` (`walkOnNavMesh`), so it inherits B's floor lock. — [GpsSimulator.tsx:32-41,67-101](NAV/GpsSimulator.tsx)

**J. Tour ordering and planning — effort S**

- `orderStops` groups stops by `roomAt` and uses plan distances between room centres. It is wrong across floors because it ignores the cost of changing floor. — [tour-order.ts:19-48](src/lib/tour-order.ts)
- Change: group by level first (finish a floor, then move on), or add a per-floor-change penalty.
- `/api/plan-tour` takes the first placed entrance as the start and orders stops with `museumRooms`/`roomAt`. — [plan-tour/route.ts:127-156,193-197](src/app/api/plan-tour/route.ts)
- The assistant context lists `access.elevator && 'elevator'` from `Museums.accessibility.elevator`, a checkbox declared at museum level and not tied to the map. — [use-tour-navigation.ts:67-80](NAV/use-tour-navigation.ts), [Museums.ts:495](src/collections/Museums.ts)
- The museum page shows the same flag. — [MuseumInfo.tsx:196](<src/app/[lng]/(frontend)/museum/[id]/(details)/MuseumInfo.tsx>)
- With elevators in the map, the flag could be derived or validated, and wheelchair routing depends on it.

**K. Map editor — effort S**

- `MuseumServicesPanel`, `MuseumServicesToolbar` and `MuseumCreationToolbar` read `useViewer` `selection.levelId` and disable their buttons without it. The floorplan guide is created under the active level. They are already per-level. — [MuseumServicesPanel.tsx:40,127,146](src/components/pascal/MuseumServicesPanel.tsx), [MuseumServicesToolbar.tsx:35,88](src/components/pascal/MuseumServicesToolbar.tsx), [MuseumCreationToolbar.tsx:29-57,102-140](src/components/pascal/MuseumCreationToolbar.tsx)
- A panel listing services gives no indication of each marker's floor. It is a possible addition, not a blocker.
- New: the editor (or the save step) must ensure elevators have `fromLevelId`/`toLevelId` set, and stairs have a matching floor opening.

**L. Tests, mocks, seeds encoding one floor — effort M (fixtures)**

- `src/mocks/museum-map.mock.ts` builds one `level_${key}`, and every node's `parentId: levelId`. — [museum-map.mock.ts:45,92-195,309-423](src/mocks/museum-map.mock.ts)
- `src/mocks/museum.mock.ts` has one level. — [museum.mock.ts:19-37](src/mocks/museum.mock.ts)
- `src/mocks/tour-navigation.mock.ts` has one level and a navmesh from a single `PlaneGeometry(12, 8)` at y = 0. — [tour-navigation.mock.ts:33-34,151-166](src/mocks/tour-navigation.mock.ts)
- `scripts/seed-demo-museum.ts` has one `LevelNode`. — [seed-demo-museum.ts:444-468](scripts/seed-demo-museum.ts)
- `marker-hierarchy.int.spec.ts` tests the `groundLevelId` ranking with -1/0/1. Keep it. — [marker-hierarchy.int.spec.ts:44-50](tests/int/marker-hierarchy.int.spec.ts)
- Specs to extend with a 2-floor fixture:
  - `navMesh`, `museum-doors`, `tour-guidance`, `live-route`, `route-start`, `tour-start-entrance`
  - `tour-order`, `tour-plan`, `journey-view`, `orbit-limits`
  - `gps-localization`, `navigation-proximity`, `proximity-works`, `work-in-front`, `navigation-commands`
  - All are in `tests/int/`. — [tests/int](tests/int)
- Stories: `TourNavigation`/`DirectionsBar` use the two-zone single-floor mock. — [docs/tour-navigation.md:515-518](docs/tour-navigation.md)

### Inferences

- Single source of geometry truth: derive each node's level by walking `parentId` to its `level` node, and each level's world Y from `sceneRegistry` (as `RoomLabels` does). Do not keep plan-only `[x, z]` anywhere on the hot path. A small `levelOf(nodes, id)` and `levelAtHeight(levels, y)` helper (pure, testable) is the core primitive, and most areas then become S changes.
- Order of work by dependency:
  1. Navmesh connectivity (A; elevator off-mesh links), since nothing else matters without it.
  2. The level-aware `museum-rooms` and directions "floor" step (D).
  3. The viewed-level 3D and 2D display (E, F).
  4. The distance and ranking fixes (B, C, I, J).
  5. Fixtures (L).
- Breaking risk: off-mesh links interact with `pathCorridor`-based following (`live-route.ts`). A corridor that reaches an off-mesh link needs explicit handling, for example treating the link as a step boundary and re-planning from the landing.

### Gaps

- I did not verify whether Pascal's stair geometry, combined with a `floor-opening`, produces a connected navcat mesh under the 0.17 m climb. This needs a two-floor fixture run.
- I did not verify whether navcat's `pathCorridor.movePosition`/`findCorners` traverse off-mesh connections, or how `findPath` reports them. Check the navcat source or docs.
- The frame of `position` for wall-attached items (`attachTo: 'wall'|'wall-side'`, `wallId`/`wallT`) is unconfirmed. If it is wall-local, `museum-rooms.objectsOf` and `MuseumFloorplan.useWorks` are already wrong on one floor, regardless of multi-floor.
- I did not check whether Pascal's `levelMode` is persisted in localStorage, which would make a visitor's level display leak between sessions. The d.ts marks only `hideLevelsAboveSelection` as never persisted.
- I did not check whether `FloorplanPreview` and the 3D `Viewer` share `selection.levelId`, which would let one state drive both.

## Q2. Where a "current floor" state should live

### Takeaway

There are two states. The visitor's floor should be derived, not stored: it is the level of the live position (`position[1]`) or of the pin (`at` → work/entrance node → its level), so the URL needs no new key. The viewed floor (what the 3D and 2D maps show) is UI state. It should default to the visitor's floor (or the destination's when there is no position), follow the route leg being guided, and be overridable by a floor picker. Store it in Pascal's own `useViewer` (`selection.levelId` + `hideLevelsAboveSelection`), mirrored by a small per-tab `createSessionStore` value only if it must survive reloads.

### Cited Findings

- `at` and `to` already identify a work or entrance whose node has a level ancestor, so the floor is derivable from existing URL keys. The URL key table has `at`, `to`, `mobility`, `service`, `exit` and `audience`, and no floor. — [docs/tour-navigation.md:194-206,264-266](docs/tour-navigation.md)
- The live position is a navmesh `Vec3` with world y. — [use-route-guidance.ts:91](NAV/use-route-guidance.ts), [live-route.ts:62-71](src/lib/live-route.ts)
- Existing stores:
  - `createSessionStore` is a typed `sessionStorage` external store. — [session-store.ts](src/lib/session-store.ts)
  - It is used for `positionPromptStore` (per tab and museum). — [use-tour-navigation.ts:404-407](NAV/use-tour-navigation.ts)
  - `useGuidanceSettings` (localStorage) holds the `mapView` 3D/2D choice. — [GuidanceSettings.tsx:28](NAV/GuidanceSettings.tsx), [TourNavigation.tsx:162,289](NAV/TourNavigation.tsx)
  - `showMapAzimuth` is a module-level registry. — [map-azimuth.ts](src/lib/pascal/map-azimuth.ts)
- Pascal's `useViewer` exposes `selection.levelId`, `levelMode` and `hideLevelsAboveSelection`. The latter is described as host-set and never persisted. — [use-viewer.d.ts:19,108-115](node_modules/@pascal-app/viewer/dist/store/use-viewer.d.ts)
- Group guests follow the host's URL. — [docs/tour-navigation.md:206](docs/tour-navigation.md)

### Inferences

- Do not add a `?floor=` key. The URL already determines the visitor's floor, and group guests follow the host's URL, so they get the host's floor for free. A per-guest viewed floor is fine as local UI state.
- Compute `visitorLevelId` in `useRouteGuidance` (or `use-tour-navigation`) from `position[1]` against the level elevation table built in `useMuseumMapData`, alongside `rooms`/`markers`.
- `viewedLevelId` is a React state in `TourNavigation`, synced into `useViewer` for 3D and passed as `levelId`/`onLevelChange` to `MuseumFloorplan`. It resets to `visitorLevelId` whenever the route or the current step changes, in the same way `FrameJourney` reframes on a new route.

### Gaps

- Product decision: should a floor-change step auto-switch the viewed floor when the visitor confirms (for example "I'm upstairs"), and what confirms a floor change without reliable indoor sensors (a QR at the landing, a tap on "I'm on floor 1", or a barometer)? None of these exist in the code.

## Q3. i18n strings needed (`src/app/i18n/locales/{en,it}/tour-navigation.json`)

### Takeaway

The current directions vocabulary has no floor, stairs or lift words. Roughly 12-18 new keys are needed (en + it while iterating, every other EU language before the PR). Level names come from the map JSON (`LevelNode.name`), which, like room names, is not Payload-localized.

### Cited Findings

- Existing direction keys include "Start in {{room}}", "Turn left/right through {{door}} into {{room}}", "Go straight through {{door}} into {{room}}", "{{destination}} is on your left/right/ahead", "Step {{current}} of {{total}}" and "about {{metres}} m". — [DirectionsBar.tsx:39-59,230-231](NAV/DirectionsBar.tsx), [en/tour-navigation.json:3-4,52,162,165](src/app/i18n/locales/en/tour-navigation.json)
- Grepping the en file for "floor", "stairs", "lift" and "level" found no matches. — [en/tour-navigation.json](src/app/i18n/locales/en/tour-navigation.json)
- Service labels are "Nearest toilets" and "Nearest exit". — [navigation-commands.ts:75-97](NAV/navigation-commands.ts)
- AGENTS.md rules: keys are the English text; translate en/it while iterating; run `npx i18next-cli extract` and `extract --ci`. — [AGENTS.md](AGENTS.md)
- `LevelNode.name` is optional. — [level.js](node_modules/@pascal-app/core/dist/schema/nodes/level.js)

### Inferences

Proposed keys (English = key):

- Floor-change steps:
  - "Take the stairs up to {{floor}}"
  - "Take the stairs down to {{floor}}"
  - "Take the lift to {{floor}}"
  - "Take the ramp to {{floor}}" (if ramps are modelled)
- Floor fallbacks:
  - "Ground floor"
  - "Floor {{level}}" (for unnamed levels, from `LevelNode.level`)
  - "Basement {{level}}"
- Location statements:
  - "You are on {{floor}}"
  - "{{destination}} is on {{floor}}"
  - "On {{floor}}" (Spotlight/service suffix, for example "Toilets · On floor 1")
- Floor picker:
  - "Floors" (aria-label)
  - "Show {{floor}}"
- Confirming the floor:
  - "I'm on {{floor}}"
- Off-floor route segment hint:
  - "The route continues on {{floor}}"
- Lift needed and absent:
  - "No step-free route between floors" (wheelchair profile)

### Gaps

- Whether level names should be translated (an `editorial()`-style path for map JSON) is undecided. Room and door names share the same limitation today.
