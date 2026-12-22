# Tour navigation: implementation and agent handoff

Last reviewed: 2026-11-23. This document describes the working tree, including
uncommitted changes. Check source and Git status before resuming; local process IDs
and cached build artifacts are not reliable handoff state.

## Agreed product behavior

- Desktop and mobile use the same ordinary map view.
- Logistic directions (course specification: not items, not part of one) come
  from the tour's author: `tours.logistics` (entrance, tickets, cloakroom) and
  `tours.directions` (per stop, how to reach it from the previous one).
  `LogisticNotes` shows them in the tour header for the stop ahead, beside the
  map's computed route, unless the visitor chose another destination; the
  voice assistant gets them as context. The tour page shows them too
  (`src/features/tour-navigation/lib/tour-logistics.ts`).
- Two positions, kept apart (`src/features/tour-navigation/lib/live-route.ts`). The **pinned** one is
  `at`: only explicit acts set it, never GPS
  alone: "I'm here" on a QR or a nearby work, "Set as my position", an
  entrance chosen in "Where are you?", arriving,
  completing a stop, or opening a link that carries `at`. Opening a QR link or
  reading content must not change it. `at` holds a work's id or a marker's node
  id: an entrance (a museum may have several; the visitor says which), or the
  service or exit where they said "I'm here". The **live** one is the pin moved by the
  GPS (real or simulated) since it was set, snapped onto the navmesh: the
  avatar walks there and the route leaves from there. A new pin resets the
  GPS reference, so the avatar returns onto it; live movement never moves the
  camera.
- **Without `at`** nothing pretends to know where the visitor is. With a
  destination, the route is _previewed_ from an entrance: at the start of a
  tour (step 0, no destination chosen) the tour's own start entrance, else the
  entrance nearest the destination. A translucent "ghost" avatar labelled "{{entrance}}: start here?" and a
  dashed line (dashed and faded on the 2D plan too), while the directions
  strip withholds steps. With no destination (a free visit) no avatar is drawn.
  The strip's `no-position` state is the **landing**, "Where are you
  starting from?", and the screen asks nothing else (no voice, no services,
  no way forward). On the 3D map the answer is on the map: every placed
  entrance is a pin at its door (`EntrancePins.tsx`, drei `Html` above every
  label), the one the ghost stands at filled, "Start from …"
  (`RouteStart.entranceId`, `MuseumRoute.startEntranceId`). With entrances on
  more than one floor, only the guessed entrance's floor (else the lowest
  one) has pins; the others wait at the map's edge with their floor
  (`FloorEntrances.tsx`, floors from `entranceFloors` in `EntrancePins.tsx`), so a
  visitor who came in upstairs picks theirs there. The map dims around them
  (the scrim in `TourNavigation.tsx`) and the ghost drops its label. The prompt
  (`PositionPrompt.tsx`, `onMap`) shrinks to "Tap your entrance on the map",
  "Scan the QR code by a work" (only where `useCanScanQr`) and "Pick the work
  in front of you" (search). On the 2D plan or a map without placed entrances
  it lists one "Start from …" button per entrance instead. "Hide" folds it
  into the one-line strip, whose tap opens it again; the choice is kept per
  tab and museum (`usePositionPrompt`). Group guests never see it: the host's
  position is theirs. The start rule itself is `routeStart`
  (`src/features/tour-navigation/lib/route-start.ts`).
- **Tour entrance.** A tour starts from one of the museum's placed entrances:
  the one its author chose in the tour editor (`tours.startEntrance`, an
  entrance marker's node id), else the one nearest the first stop, among the
  entrances on that stop's floor when there are any (stacked floors share plan
  coordinates, so an entrance upstairs would otherwise stand nearer). In the
  editor it is the stops timeline's first, fixed item (`StartEntranceItem`: a
  door bullet, never dragged or moved): a choice with two or more entrances,
  just the name with one, absent with none. A choice that stops being a placed
  entrance (staff moved the marker) falls back to the nearest; the server
  refuses saving one that isn't (`checkStartEntrance`, through
  `isPlacedEntrance`; an unchanged one is not checked again, so a removed
  marker never blocks an edit), and the editor offers only placed ones and
  reads a removed one as automatic. Navigation resolves the entrance with
  `tourStartEntrance` (`src/features/tour-navigation/lib/tour-entrance.ts`). It is named under the
  progress bar's **"Start"** step, which leads the bar for the whole visit;
  the bar ends with **"Quiz"** (selectable) or, without a quiz, **"End"** (not
  selectable).
- **The camera frames the journey** (`FrameJourney` in `MuseumMap.tsx`,
  geometry in `src/features/tour-navigation/lib/journey-view.ts`) in the band of the canvas left
  free by the header, the controls' bottom row (the journey stays above
  its bottom edge, where the dock bar starts) and the services column in
  that row, which covers only the left side (refs the page passes as
  `overlays`, measured by `overlayInsets`), plus a gutter for the labels,
  keeping the compass direction. Whenever the journey changes (entering, a new
  position, a new destination) it starts in `start` framing: the avatar and
  the route's first 8 m, never closer than 11 m, so the avatar reads at once
  and the marker labels around it don't cover it. The framing tool at the end
  of the bottom row toggles to `route` (start, route and destination
  together, never closer than 20 m; "See the whole route") and back ("Back to
  my position"). A resized canvas reframes until the visitor moves the
  camera. The avatar stands on a museum-colored "you are here" disc and ring
  drawn over everything (`HereRing`, fainter for the ghost) and its label sits
  above the service markers (`AVATAR_LABEL_Z_RANGE`). Zoomed out, room names
  that would overlap another label or a marker badge fade out
  (`MapLabelDeclutter`). The flag carries the
  destination's name ("Stop 2 · …" for the tour's next stop).
- Pinned at the destination itself (a QR scanned at the next stop, or a link
  whose `at` is that stop): the directions say "You are at …" instead of
  searching a route. Once the live position is over 1.5 m away, directions
  lead back to it from there (`useActivePath`).
- Tour contents retain their original order. The cursor counts completed contents:
  `0` means the first content is next; `contents.length` means tour completed.
- Objects and contents outside the next tour stop can be explored independently.
  Only the expected next content opens the `open` modal with the advance action.
- A visitor can explicitly choose an object (including a content's associated
  object) as their position or as an alternative destination.
- Advancing confirms the completed stop as the position (`at` becomes its object,
  so heading to stop 5 shows the avatar at stop 4) and clears the alternative
  destination; a stop about no object keeps the previous position. Resuming the tour route also clears that
  destination without advancing the cursor.
- **Navigation shows only visitable stops** (product rule: an unavailable
  element is intercepted as early as possible and never shown to a visitor, who
  gains nothing from knowing it exists). A stop that can no longer be visited
  (its content is gone, is about no object, or its object is no longer placed
  on the map; `unavailableStops`) stays in the tour for its author, whose editor
  flags it, but `visitableTour` (`src/features/tour-navigation/lib/tour-navigation.ts`) drops it once,
  where the navigation data is built: `getNavigationTour` (one tour, as the
  visitor reads it) and `getMuseumNavigationTours` (the shell's tours and the
  Spotlight's summaries) in `src/features/tour-navigation/lib/navigation-tour.server.ts`, and the quiz's
  `getTourQuiz` (`stopCount`, `contentIds`). Every consumer therefore indexes
  the same filtered list: the URL cursor (`stepId` is an index into the visitable
  stops), "Stop N of M", the progress bar, the stepper, the start page's stop
  count and reading time, the logistic notes, the quiz's `from` and its
  "unvisited stops" warning, the result page's "visited" set, and group sync
  (host and guests read the same stops, so a shared `.../tour/T/3` means the same
  stop to both; paid locked stops are visitable and stay). There is no skip
  logic or badge in navigation; the only notice is the dynamic case below. A museum with no map at all drops nothing
  ("Map not available"). Stored cursors (`quizAttempts.stepsCompleted`) counted
  all stops before this rule and are not migrated.
- **Dynamic case** (a content deleted or an object removed from the map while a
  visit is under way): the next server render of the tour reads the shorter
  list. `RemovedStopsModal` (in the navigation folder) remembers, per tab and
  tour (sessionStorage), the last list it showed: when stops are gone it names
  them in a modal, and on "Continue the tour" whoever leads (a visitor on their
  own or a group's host) has the cursor moved back onto the stop they were
  heading to (`remapStep`: that stop's new index, else the next one still
  there, else the completed step). Guests only read the notice: the host's
  corrected cursor moves them. A list that only gained stops gets the same
  cursor fix without a notice. A cursor that falls beyond the new end (a
  bookmark, a host's link) is redirected by `requireTourStep` to the completed
  step (`/{count}`), keeping `at`, so a shifted index can neither crash nor
  loop. A tab that never saw the old list (a new tab, a link) has nothing to
  compare, so there the cursor is taken as it is.
- **Outside navigation the same rule is stored on the tour**
  (`tours.visitableStops`, `tours.visitableContents`, kept by hooks with the
  same `visitableTour` definition: see
  [permissions](permissions-and-editing.md#visitable-stops-derived-server-written)).
  The tour page (stop list, count, reading time, price, locked list), the tour
  cards and navigator rails, the marketplace price, the home search and a work's
  "Tours that stop here" all read the tour through `withVisitableStops`
  (`src/features/tours/lib/tour-summary.ts`), so a count never disagrees with "Stop N of M". A
  tour with no visitable stop is listed nowhere (museum page, profile, rails,
  search, marketplace, Spotlight). Its direct link still opens the tour page,
  which says "This tour has no stops to visit right now" and has no "Start
  tour"; its start page redirects there. Only the author's tour editor lists
  every stop, flagged "Visitors don't see this stop: replace or remove it".
- Map interaction opens only museum object items, not walls or other geometry.
- Canonical QR values are ordinary Next.js paths such as `/object/ID`,
  `/content/ID`, `/tour/ID` or `/museum/ID` (`/subject/ID` is shared, never
  printed). Printed and shared codes are **language-free**: a
  camera app opens them through the i18n proxy in the visitor's language, the
  in-app scanner in the app's language (`inLanguage` in `src/lib/app-url.ts`,
  which also replaces the prefix of older `/it/…` codes). Contextual tour modals
  must remain reloadable and shareable. Do not add a separate QR identifier system.
- Printed codes: museum staff (curator or director, `staffMuseumId` in
  `src/features/qr/lib/qr-museum.ts`) get downloads in `ShareButton` (SVG, PNG) and a
  printable PDF (`/api/qr-sheet`: one A5 page for a tour, object, content or
  the museum page itself, or every object of a museum as A4 labels,
  `kind=museum-objects`; react-pdf, Noto Sans for all 24 languages, error correction Q).
  Those codes end with `?museum=<id>`: `src/proxy.ts` sets the museum-mode
  cookie and redirects to the plain URL, so whoever scans one on site gets the
  app in that museum. Codes shown on screen stay plain; opened from outside the
  app, a page of another museum only offers the switch (`MuseumModeOffer`).

Desktop (≥ Mantine `md`, 62em; `museum/[id]/navigation/navigation-desktop.module.css`):
the same routes and close/guest rules, recomposed. The floating cards over a
full-bleed map are the same on phones (since 2026-12-22): there the dock is
one card of two rows held upright (directions, then voice · way forward · find)
and one row held sideways (the `dock-row` variant). The phone's header shows the
current stop over a segmented bar; a tap drops down the list of all the stops
(`StopsDropdown` in `TourProgress.tsx`). Contextual content, object and step
modals (`NavigationModal`) dock as a full-height right-side panel (16px from the top and
the bottom), with no dimming, no scroll lock and a `slide-left` entrance, so the map stays
draggable; the tour card, the dock and the controls re-centre in the map it leaves
free. The tour card and the dock's groups float over a full-bleed map
(`navigation-desktop.module.css`): the tour card centred at the top, the dock centred
at the bottom, the map's tools (a column) risen into the corner beside the tour card
from 75em, under the site logo. Spotlight opens with mod+K or `/`.
The site header hides on map URLs but stays on a tour's start page.
The map header's X (in a tour and in a free visit) is therefore the way out:
it walks the tab's history back to the page the visit was opened from,
skipping the map's own entries, else opens the tour's start page (the museum's
page in a free visit).
`BackButton` skips map entries the same way, so X and Back never loop
(`src/features/shell/hooks/use-up-navigation.ts`).

The overlay uses the measured header and footer heights rather than a fixed
vertical offset. The footer is the **dock** (`NavigationDock.tsx`): the voice
(the assistant's button, a circle as tall as the groups), the walk (the
directions strip, dense, and "Open stop N" or "I'm here", only once the visitor
has a position) and find (`DockFind`: "I'm by a work" where `useCanScanQr`,
search, back to the tour route). The map's tools stand top left as a column
(3D/2D, framing once positioned, guidance settings). The bottom row holds only
the services column (`NavigationServices`: one disc per placed service and the
nearest exit in its marker colour, hover/focus/active ring, `aria-pressed` on
the active one, which tapped again resumes the tour; the wheelchair route
toggle after a divider; hidden until the visitor has a position). Above the
row, the voice strip (`VoiceStrip`: transcript, reply and a waveform) takes its own
centred row while the assistant listens, thinks or answers. On a map below
28rem of overlay height (a size container query: a phone held sideways,
very large text) the services column hides and the same actions sit behind
one Services tool (`NavigationServicesMenu`).
Simulator, proximity notices and tour shortcuts share the remaining scrollable
column. Only an overflowing column owns pan gestures; empty map space stays
draggable. Actions and timeline stops have minimum 44px targets; long labels
wrap or truncate. The tour's progress is one row (`TourProgress`): a measured
timeline whose segments are as long as each stop's reading time and fill up
to the visitor, the current stop the only filled marker in a tinted pill. The
next-stop action uses the deeper museum shade with automatic foreground
contrast. These refinements are navigation-specific.

## URL and route contract

Base: `/[lng]/museum/[id]/navigation/tour/[tourId]/[stepId]` (`id` is the
museum, `tourId` the tour). Tours live inside their museum's navigation so one
persistent shell serves free navigation and every tour of the museum: starting
a tour from the free map only changes the URL and the map stays mounted.

| State                                 | Location                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Tour start page (no map yet)          | `/[lng]/museum/[id]/navigation/tour/[tourId]`                                                  |
| Completed-content cursor              | `stepId` pathname segment                                                                      |
| Confirmed position                    | `?at=OBJECT_ID`                                                                                |
| Optional alternative destination      | `?to=OBJECT_ID`                                                                                |
| Wheelchair routing                    | `?mobility=wheelchair`                                                                         |
| Expected next content                 | `/open` parallel modal                                                                         |
| Other content                         | `/content/CONTENT_ID` parallel modal                                                           |
| Object details                        | `/object/OBJECT_ID` parallel modal                                                             |
| Scanner (its own page)                | `/[lng]/scan?from=MAP_URL`; old `…/scan` URLs redirect there                                   |
| End-of-tour quiz, if the tour has one | `/[lng]/tour/[id]/quiz?from=N`, outside this layout ([tour quiz](tour-quiz.md))                |
| Group join page and waiting room      | `/[lng]/room/{code}`; in a group, guests follow the host's URL ([group tours](group-tours.md)) |

Paid tours use one start-access rule across entry points: the visitor must be
able to read every paid stop, unless they may edit the tour. The tour branch
layout redirects locked visitors to the tour detail page even for direct or
deep links. Free-navigation summaries carry the server's entitlement verdict,
so locked tours are omitted from both Spotlight and voice commands.

`src/features/tour-navigation/lib/tour-navigation.ts` centralizes cursor validation, URL state forwarding,
next-content routing, and museum object identification. Build tour URLs with
`tourStartPath(lng, museumId, tourId)` / `tourNavigationPath(lng, museumId, tourId, step)`
(`tourMuseumId(tour)` reads the id from a populated or unpopulated relationship);
`navigationBasePath`, `navigationContentPath` and `tourContentPath` take tours
with their `museum`. `at`, `to`, and the optional
wheelchair profile are forwarded between canonical and contextual routes.

**Old URLs.** The pre-phase-2 shape `/[lng]/tour/[id]/navigation[/...]` (printed
QR codes, shared links, bookmarks, a group host on an older client) answers a
**308** from the route handler `tour/[id]/navigation/[[...rest]]/route.ts`: it
looks up the tour's museum and keeps the rest of the path (step, `/open`,
`/content/ID`, `/object/ID`, `/scan`) and the whole query. A `next.config`
redirect cannot do this (it cannot know the museum); the temporary
museum-to-tour redirect that glued phase 1 is gone. Unknown tours answer 404.

The museum navigation layout owns `TourNavigationShell`, so the map survives
modal, step and tour transitions. A layout cannot read the `[tourId]` below it,
so it loads **all** the museum's tours (`getMuseumNavigationTours`) and the shell
picks the one in the URL (a tour created after the layout rendered triggers one
`router.refresh()`); `tour/[tourId]/layout.tsx` 404s a tour of another museum.
The shell shares the tour/catalog and map-derived placed IDs with the parallel
modal slots. Client components read `lng`, `id` (museum), `tourId`, `stepId`,
`at`, and `to` directly with Next's route and search hooks; there is no URL
state context to keep synchronized.

**One interceptor per canonical route.** Interception rewrites match the
intercepting route _and all its descendants_, so an interceptor in the tour
tree would compete with the free map's for the same URL. The museum navigation
`@modal/(...)[lng]/content/[contentId]` and `@modal/(...)[lng]/object/[objectId]`
are the only ones: they read the page being left from the `Next-Url` header
(`navigationModalTarget` in `navigation/intercept.ts`) and redirect into the
contextual URL of that map (a tour's next stop as `/open`). The museum details
page's `@object` interceptor (`museum/[id]/(details)`) sits on `/museum/[id]` and
therefore also matches navigation URLs, and Next tried it first in practice: it
uses the same helper to redirect into the map, but rendering its branch first
remounts the map. So in-app producers go straight to contextual URLs instead of
canonical ones: the scanner (`QrScanPage`), Spotlight commands, object actions
and `ExpansionText` links. The explicit contextual pages handle reloads. Null
default, base, and catch-all modal pages clear the slots on dismissal/navigation
(the free `@modal/[...catchAll]` is what the free slot shows on tour URLs).

The obsolete ancestor `tour/[id]/@step` slot and its slot-only parent layout were
removed: they intercepted the same content and caused compilation failures.
Do not restore a second interceptor for the same canonical route. After changing
route topology, run `pnpm exec next typegen` to refresh generated route types.
Read the installed Next guides in `node_modules/next/dist/docs/` for route changes.

## Free navigation (no tour)

Base: `/[lng]/museum/[id]/navigation`. The same persistent shell (no `tourId` in
the URL) and the same URL keys (`at`, `to`, `mobility`, `service`, `exit`,
`audience`); there is no cursor, no `/open` and no quiz.
`src/features/tour-navigation/lib/tour-navigation.ts` exposes `NavigationScope`
(`{ kind: 'tour', tour, step }` / `{ kind: 'free', museumId }`) with
`navigationBasePath()` and `navigationContentPath()`; modal close, object
actions, scanner and commands derive "here" from it through
`useNavigationScope()`.

| State                    | Location                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Free map                 | `/[lng]/museum/[id]/navigation`                                                                           |
| Content / object (modal) | `…/navigation/content/ID`, `…/object/ID`                                                                  |
| Scanner                  | `/[lng]/scan?from=…/navigation` (its own page; `…/navigation/scan` redirects)                             |
| Start one of its tours   | Spotlight `tour:ID` → `…/navigation/tour/ID/0`, keeping `at`, `mobility`, `audience` (same shell and map) |

Only tours the current visitor may start are included in the Spotlight's
commands; its voice-command list is built from the same filtered commands.

- Entry points: "Explore the map" on the museum page, "Find it on the map" on
  a content page (opens `…/content/ID?to=OBJECT`), both from
  `src/features/tour-navigation/lib/navigation-entry.ts` and offered only when the museum has a saved map.
- The museum detail page lives in the `museum/[id]/(details)` route group so its
  `@object` slot does not wrap the navigation tree (see the interceptor note above).
- Group tours stay tour-only: the host publishes only locations of the group's
  tour (`isTourLocation` in `src/features/group-tours/lib/group.ts`, accepting the museum shape and
  the old `/tour/ID/…` one).

## Code map and reuse boundaries

A hard-deleted content also leaves every tour that listed it (stop, directions,
quiz questions, derived stops: `src/features/tour-navigation/lib/tour-stop-cleanup.ts`, see
[permissions-and-editing](permissions-and-editing.md) → Visitable stops); a tour
left with no stop is kept, empty and unlisted. Map or detach changes never do
this: they stay derived and reversible.

All navigation paths below are relative to
`src/app/[lng]/(frontend)/museum/[id]/navigation/`. Map components live at its
root because free navigation and tours share them; the tour-only route files
live under `tour/[tourId]/`.

| File                                                                 | Responsibility                                                    |
| -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `layout.tsx`, `TourNavigationShell.tsx`                              | Persistent map, museum tours, shared server data                  |
| `data.ts`                                                            | Cached museum/tour reads; museum tours; map catalog summaries     |
| `intercept.ts`                                                       | `Next-Url` → contextual modal URL for the canonical interceptors  |
| `TourNavigation.tsx`                                                 | Composes map, controls, directions navbar, guidance and assistant |
| `MuseumMap.tsx`                                                      | Museum item clicks, avatar, destination and saved-navmesh route   |
| `NavigationObjectActions.tsx`                                        | Related content, explicit position/destination actions            |
| `NavigationModal.tsx`                                                | Shared contextual modal dismissal                                 |
| `scan/page.tsx` (and the tour step's)                                | Old in-map scanner URLs: redirect to `/[lng]/scan?from=`          |
| `tour/[tourId]/layout.tsx`, `page.tsx`                               | Tour belongs to this museum; start page                           |
| `tour/[tourId]/[stepId]/@modal/open/StepModal.tsx`                   | Next/complete action, moving `at` to the stop and clearing `to`   |
| `src/app/[lng]/(frontend)/tour/[id]/navigation/[[...rest]]/route.ts` | 308 from the old tour URLs                                        |

Other shared files:

- `src/features/map/components/MapViewer.tsx`: scene loading and readiness, fit bounds,
  custom selection-manager option, and orbit enablement. Once the scene is
  ready, `keepCameraAboveFloor` (`src/features/map/lib/orbit-limits.ts`) caps the
  tilt just short of the horizon and holds the orbit centre inside the
  museum's bounds, so neither an orbit nor a pan takes the camera under the
  floor (`tests/int/orbit-limits.int.spec.ts`). Pascal's plugins are
  loaded once per page by `loadMuseumViewerPlugins()` (`src/features/map-editor/lib/plugins.ts`),
  shared with the map editor's `loadMuseumEditorPlugins()`: outside its dev mode
  Pascal throws on a plugin loaded twice, which blanked the map in production
  builds whenever the viewer got a new `map` object. The viewer loads the
  render-only built-in plugin (`@pascal-app/nodes/render`), which keeps
  `@pascal-app/editor` (~1 MB gzip) out of the navigation page; the editor
  loads the full `builtinPlugin`, and reloads the page when a client-side
  navigation brings it after the viewer's flavor (the two can't share a
  registry). The 2D plan's `FloorplanPreview` comes from `@pascal-app/viewer/ui`
  for the same reason. `TourNavigationShell` also keeps the `museum` object
  stable while the document is unchanged (`useStableMuseum`: same id, `updatedAt` and name), because the server re-renders the
  layout on every Server Function call and on many navigations.
- `src/features/tour-navigation/components/Avatar.tsx`: `AvatarMale.glb` (about 1.7 m, scale 1),
  cloned with `SkeletonUtils.clone` so it owns its bones; it turns to face the
  camera (`maath` `easing.dampAngle`), playing the in-place Walk clip slowed down
  while turning and Idle once facing the viewer. `dispose={null}` protects cached
  resources.
- `src/features/tour-navigation/lib/navigation.ts`: updated world bounds -> nearest navmesh polygon,
  the floor before the top of a bench or plinth under the work;
  only complete Navcat paths are displayed, never partial paths as successful routes.
- `src/features/tour-navigation/lib/navmesh-options.ts`: walking and wheelchair generation profiles,
  for `Museums.navMesh` (walking) and `Museums.navMeshWheelchair`, built on
  the server when the map is saved (Saving the map, below). Runtime reads the
  selected saved mesh and does not regenerate it. Older museum records need a map
  save to gain the wheelchair mesh; no walking fallback is used for that mode.
  The experimental profiles use 2.5 cm horizontal cells, 25/35 cm radii,
  17/2 cm climb thresholds, and 35/4.57 degree slope thresholds. Vertical cells
  are 1 cm: NavCat caps compact-span clearance at 255 voxels, so the supplied
  5 mm value cannot represent the required 2 m height and generated empty meshes.
  These parameters do not certify a route's real-world accessibility.
- **Museum plugin always on.** Pascal arms no tool and draws no node of a
  plugin missing from the map's `installedPlugins`, and a new museum's list is
  empty: `loadableMap` adds ours to every map loaded, and
  `keepMuseumPluginInstalled` to the scene Pascal starts for a museum without
  a map. The curator check ignores that difference.
  The markers have two placement tools sharing `useMarkerPlacement`: one in
  the 3D scene and one on the 2D plan (`plan-tool.ts`), because Pascal
  doesn't render the scene while only the plan shows.
- **Saving the map.** The editor autosaves a second after each change, and
  building both navmeshes of a multi-floor map takes 10-19 s and over 1.5 GB,
  so the browser no longer builds them. Each save collects the walkable
  triangles of the mounted scene (`museumNavGeometry` in
  `src/features/map/lib/utils.ts`, levels snapped to their true heights)
  once every node is mounted and Pascal's rebuild queue (`dirtyNodes`) is
  empty (`sceneMounted`: a mounted wall gets its geometry a few frames later,
  and on slow machines the first save sent the floor without its walls; the
  museum markers set `dirtyTracking: false`, as nothing ever clears them;
  `sceneBuilt` draws the frames itself while Pascal pauses the 3D viewer
  behind the 2D plan) and
  sends them with the map as `navGeometry`, compact float32/uint32 base64
  (`nav-geometry-codec.ts`), only when their build key differs from the last
  one sent: a label or a service moved sends the map alone. The build key
  (`navBuildKey`) hashes the triangles together with the map's lift landings
  and stair ends, since the floor connections come from those: a moved lift
  rebuilds with the same triangles. The save made while leaving the editor
  sends the map alone (`saveSceneOnExit`): its meshes are already going. So
  does a save whose scene isn't built within 3 s (`mapSaver`); its triangles
  follow on their own once it is, never read from a scene that doesn't exist
  (none at all would wipe the routes). For the same reason `globals.css` keeps
  the 3D view laid out, invisible, behind the 2D plan: Pascal's
  `display: none` left an editor opened on the plan without a scene. The exit save is
  the last one: a save still waiting for the scene is dropped,
  and a return with the browser's Back starts from it (`useEditedMuseum`). The museum's
  `acceptNavGeometry` hook (`src/collections/Museums.ts`) validates them
  (well-formed, at most 12 M characters); once the museum write succeeded,
  `queueNavMeshBuild` stores them in the hidden
  `museum-nav-geometries` collection (one document per museum, apart from
  the museum's own 16 MB document) and queues `buildMuseumNavMeshes`
  (`src/tasks/buildMuseumNavMeshes.ts`) on the `navmesh` queue, so a save
  that fails keeps the previous triangles and build. That queue
  runs one job at a time on the whole server, and a newer save of the same
  museum deletes its builds still waiting, in the same request (not
  Payload's `supersedes`, which deletes outside the transaction; no
  concurrency key either, as Payload never runs a key again while a job
  left `processing` by a killed server holds it). A save whose key is
  already built and stored queues nothing, nor one whose build is waiting
  or running (a build `processing` for over 10 minutes counts as dead and
  is replaced); one whose key is stored but whose build failed queues it
  again, and so does undoing a change whose build is still pending. The
  editor sends the triangles only when their key changes, so once a wait
  turns slow (3 minutes) it sends them again with the next save
  (`onSlow`). The job builds
  both meshes and their floor connections (`visitorNavMeshes`) in a worker
  thread (`run-navmesh-worker.ts`, `src/scripts/navmesh-worker.ts`, bundled
  for the standalone as `scripts/standalone-navmesh-worker.mjs`; 4 GB heap),
  so the server keeps answering and a build that runs out of memory fails
  alone. A map with nothing to walk on gets empty meshes,
  without the worker, so its old routes go away. Then it stores the meshes
  with `navMeshSource`, the build key they come from, without a search refresh (`navMeshBuild`
  context). Visitors keep the previous meshes until then. The editor shows
  the build as one notification (`NavMeshBuildNotifier`, polling
  `navMeshSource`, every 30 s once the build is slow). `navMesh`, `navMeshWheelchair` and `navMeshSource` are
  written by the job only. A `next dev` started before a new `autoRun`
  queue was added needs a restart to run it (`/api/payload-jobs/run?queue=navmesh`
  runs it once). Covered by `tests/int/navmesh-build-job.int.spec.ts`,
  `navmesh-build-queue.int.spec.ts`, `navmesh-build-notifier.int.spec.tsx`
  and `tests/e2e/mapeditor.e2e.spec.ts`.
- `src/features/tour-navigation/lib/doors.ts`: **the stored door is the truth.** A director
  closes a door in the map editor to say visitors can't go through it, so
  the 3D map, the 2D plan and the routes all follow the stored state.
  Pascal stores it per door type: a swing door (hinged, double, French) in
  `swingAngle` (0 closed, π/2 open), sliding, folding, pocket, barn and
  garage doors in `operationState` (0 to 1); a leafless `opening` is always
  passable (`isDoorOpen`, with Pascal's own thresholds: half the swing, 85%).
  In the map editor (Pascal 1.0.7+) a director sets both with the door
  panel's **How far open** slider (`DoorPanel`), which writes the node: swing doors in degrees
  (0 to 90°, so from 45° on the door counts as open), every other kind as a
  percentage (from 85%). That is the way to close a room: select its door,
  drag **How far open** to 0. The action menu's Open/Close, `E` in first person and
  the "swap hinge/swing side" actions only preview the door (Pascal keeps it
  in `useInteractive.doors` and never writes the node), so nothing here reads
  them: what the slider stores, saved with the map, is what visitors get.
  - Navmesh: built after every map save that changes them, from the mounted scene's meshes
    (`src/features/tour-navigation/lib/nav-geometry.ts`, public Pascal registries only, with the
    rules of Pascal's walkthrough collider: structure and furnish nodes, no
    ceilings, elevators, stairs (an obstacle over their footprint: see
    Floors below), hidden nodes or helper meshes, and not the site ground). A door contributes no meshes of its own: a closed door becomes one
    box across the doorway (leaf size, 6 cm deep: an obstacle, in both
    profiles) and an open one nothing (Pascal models an open leaf as one
    full-width slab swung 90°, even a double door's two leaves, a fin that
    could close a corridor beside the doorway). Closing a door takes effect
    once the save's build is done; a stored navmesh is never recomputed at runtime. The
    demo seed builds its own navmesh the same way: walls cut only at open
    doorways (`scripts/seed-demo-museum.ts`), and the seeded map stores open
    the doors its routes cross (the court's two doors, the accessible
    toilets', the main entrance); its emergency exits are stored closed.
  - 3D: Pascal draws the stored state as is.
  - 2D: Pascal's plan always draws a door's symbol open at 90° (it documents
    how the door is hung), so `MuseumFloorplan` marks each closed door
    itself: the doorway filled like the wall and a closed-door sign.
  - A destination no route reaches (closed doors on every way there) shows
    "No route available" in the directions strip, also while the route is
    only previewed from an entrance (`directionsStatus`), never a line.
- `src/features/qr/components/Scanner.tsx`, `src/lib/app-url.ts`: real scanner and same-origin
  canonical URL parsing. The scanner locks after the first valid decode.
- `src/features/translation/lib/localized-page.ts`: cached server document reads reuse `resolveLocalized`.
  Canonical object/content pages and contextual modals share the details components.
- `src/app/[lng]/(frontend)/museum/[id]/navigation/layout.tsx` queues the
  translation of the museum and of its catalog works (first 40) with
  `requestTranslations` and refreshes quietly (`TranslationPending silent`)
  while they are on their English fallback: the map labels, the Spotlight and
  the directions name the works in the visitor's language. A tour's own texts
  are asked for by its branch layout (`requestTourTranslations`); the two
  refreshers then share one refresh per period.
- `src/app/i18n/locales/{en,it}/tour-navigation.json`: feature strings.

Museum catalog placement already preserves Payload object IDs in
`ItemNode.asset.id` and sets `asset.category = 'museum-objects'`.
Use `museumObjectId()`; do not match model URLs to identify records.

Pascal uses WebGPU. The path uses Three's WebGPU `Line2` and `Line2NodeMaterial`;
Drei's WebGL line material failed here. R3F owns geometry/material disposal.
Manually disposing memoized resources in effects previously broke Strict Mode.
The route is a simple 5px navigation-blue line at 80% of the displayed avatar
height, approximately face level. It renders after the walls without depth
testing so the full route remains visible from the map camera.
`NavigationPath` updates its geometry in a layout effect when Navcat points change:
changing an `onUpdate` callback alone does not update R3F geometry after a URL change.

### Floors (multi-floor maps)

A museum map may stack several Pascal levels (`level` ordinal, `height`
storey; floors are computed, never stored: `src/lib/pascal/levels.ts`,
`levelOf`/`levelAtHeight` on `getLevelElevations`). Decided with the
maintainer, 2026-12-11:

- **Stairs and lifts are navcat off-mesh connections**
  (`src/lib/pascal/floor-connections.ts`), never walkable geometry: each
  floor is an island of one stacked navmesh, joined only by them, as Pascal's
  own circulation graph models them. A stair is one connection from just
  before its first step to just past its last (`stairEnds`, straight stairs
  only for now), a lift one per pair of consecutive served floors, between
  the landings in front of its doors (`liftLandings`, Pascal's
  `LIFT_PROBE`). Flags `STAIR_FLAG`/`LIFT_FLAG` let a filter leave one kind
  out. The editor's save (`generateMuseumNavMeshesFromSceneRegistry`) and the
  seed add them after generating each mesh, stairs only to the walking one:
  wheelchairs change floor by lift. The stair itself is an obstacle over its
  footprint (`nav-geometry.ts`, `map-nav-geometry.ts`); ramps stay geometry
  (wheelchair slope limit 4.8°, so an 8 % ramp passes).
- **The visitor's floor is never guessed from the live position** (indoor
  GPS has no height): it is the pin's until the visitor confirms the ride
  ahead with the floor step's "I'm on floor N" (`confirmFloor` in
  `use-route-guidance.ts`, which relays the GPS anchor to where the ride
  arrives). Only the floor step of that ride shows the button (`confirms`):
  a later one read ahead names another floor. The relay holds while the
  route keeps its values, so a page refresh that rebuilds an equal route
  (`TranslationPending`) keeps the visitor's floor. The walk simulator rides by itself when it reaches the ride's
  start, and a QR scan on another floor is a new pin. Snapping
  (`SNAP_EXTENTS`, half-height 1.2 m) and the corridor (`RIDE_CLIMB` in
  `features/map/lib/levels.ts`, the one floor-change height) never cross
  floors; navcat's corridor stops at an off-mesh connection, so the line
  ahead goes on from the route's own points (`continuePastRide`), and a live
  position on the next floor re-plans from there.
- **Directions** (`tour-directions.ts`): rooms, doors and objects carry their
  `levelId` (`museum-rooms.ts`, `roomAt(rooms, point, levelId)`); a floor
  change is a `floor` step ("Take the stairs up to …", "Take the lift to …";
  the map's `LevelNode.name`, else "Ground floor"/"Floor N"), named after the
  connection navcat actually took: `museumNavigationRoute` labels each path
  point with `rides` (`'stairs'`/`'lift'` on the point that starts an
  off-mesh ride, from the node's area via `connectionVia`), and the step
  falls back to the connector nearest where the route boards only when a
  route carries no labels; the room after it is entered straight on. Progress along the route counts only the visitor's floor.
- **Nearest** service, exit and entrance rank by route length in 3D plus a
  lift's wait (`museumRouteLength`), unreachable ones last; tour order
  (`tour-order.ts`) finishes a floor before changing it; proximity notices
  and nearby suggestions keep to the visitor's floor.
- The two-floor fixture (`src/mocks/two-floor-museum.mock.ts`) and
  `tests/int/multi-floor-navmesh.int.spec.ts` cover all of the above,
  including the connections' round trip through MongoDB.
- The floor shown (`useShownFloor`): the map follows the visitor's floor;
  the floor switch (`FloorSwitch.tsx`, a menu button top right) shows another
  until their floor changes or they re-centre. The 3D map hides the floors
  above (`ShownLevel`, Pascal's level display) and draws only what stands on
  the floor shown: room names (`RoomLabels levelId`), the markers' icons
  (`useOnShownFloor`), work outlines
  (`outlinedWorks`), the avatar, the destination's flag and label, the
  route's stretches (`pathOnFloor`: every run on that floor, as a route can leave it and come back), as the 2D plan does (story
  `RoomLabelsOfTheShownFloor`). The camera follows the
  floor shown (`shownFloorFocus`, `FrameJourney`): another floor the
  journey crosses frames its stretch and destination there; one it never
  reaches is framed whole (the corners of its rooms); the start's
  floor frames the journey as usual. A floor step's "I'm on
  floor N" (`DockFloorConfirm`, the floors icon with an up/down arrow) takes
  the lead's stead on whichever floor step is shown, so a visitor whose
  position is stale can still confirm it.
- Every boot's seed builds the navmeshes a stored map lacks
  (`backfillNavMeshes`, `scripts/seed-navmeshes.ts`), without touching the map
  or navmeshes that exist: without them a tour has no entrance to choose, no
  avatar and no route (`tests/int/seed-navmeshes.int.spec.ts`).
- The seed's museum maps are multi-floor: the demo Pinacoteca and all six
  catalog museums have builders in `scripts/museum-maps/`; their stairs must
  cross no wall of either floor they join
  (`tests/int/seed-map-stairs.int.spec.ts`).
- On a multi-floor map each Spotlight result (object, content, service,
  exit) ends its description with its floor, e.g. "Service · Level C", so
  the voice assistant hears it too (`withFloor` in `navigation-commands.ts`;
  services carry `levelId` from `markers-in-map.ts`). One-floor maps name
  none.
- **Selecting by floor** goes through two predicates, so every "only
  what is on this floor" filter shares one rule: `onLevel(levelId)`
  (`src/features/map/lib/levels.ts`) on an item's level id (a room's, a
  work's, a node's `levelOf`), `onLevelAt(floors, levelId)`
  (`museum-rooms.ts`) on a world point's height. No floor chosen, an item
  without a level, or a map with fewer than two floors match everything.
  Use them for any new per-floor filter rather than comparing ids by hand.

#### Next steps (floors)

Agreed with the maintainer on 2026-12-21, not done yet. Most code still
tells floors apart by height (`sameStorey`, `RIDE_CLIMB`), which is right as
long as floors stand at least a metre apart; the ride labels above are the
first piece that reads navcat's own answer instead.

1. Steps that could read `rides` next, one at a time, each with its spec:
   the per-floor line (`pathOnFloor` in `use-shown-floor.ts`), progress
   along the route (`use-route-guidance.ts`, `sampleRoute`), the next ride
   ahead (`live-route.ts`), the lift's wait in `routeLengthOf`
   (`navigation.ts`, now any climb under 0.5 m of run), and
   `continuePastRide`, which could match the connection by id rather than
   by height.
2. A navcat area per floor (option "b"): mark each floor's polygons with
   their own area at build time, so a path point's floor is the node's
   area rather than its height. Needs a change to both navmesh builders and
   every stored navmesh regenerated; it would also give the floor shown for
   free.
3. The lift's wait as a `QueryFilter.getCost` on `LIFT_AREA` (option "c"),
   so navcat itself prefers stairs a few metres longer: a product decision
   (how many metres is a lift's wait worth?) still to take.
4. `circulationDiagnostics(nodes)` (public in
   `@pascal-app/core/agent-operations`) lists rooms no stair or lift
   reaches: show it as an editor warning before the director saves.
5. Two navmesh pipelines build the same geometry: the seed's
   `map-nav-geometry.ts` and the editor's `nav-geometry.ts`. Merging them
   would keep stair obstacles and connections from drifting apart.

The `RouteBetweenObjects` story uses `src/mocks/tour-navigation.mock.ts`, with a real
Navcat mesh and two catalog items separated by a divider, to show the detour.

## Route guidance, GPS, suggestions and voice assistant

### Advanced localization and live proximity (2026-11-06)

GPS estimates now also work from a confirmed object in a free visit without a
selected destination. The estimate remains device-local: only explicit “I am
here” confirmation writes `at`, using the existing navigation URL helper.

`compass-source.ts` reads iOS `webkitCompassHeading` or absolute orientation
(`360 - alpha`). It never treats relative orientation as north. The visitor
enables it from Guidance settings; Safari permission is requested directly from
that tap. Missing/denied orientation falls back to choosing nearby works. After
8 seconds without readings, the old heading expires; GPS fixes expire after
15 seconds without updates and are cleared on errors or poor accuracy.

`NavigationProximity` combines `useRouteGuidance().estimate`, the placed works
from `museumRooms`, and `workInFront`. Enter within 3 m and 30°; an existing
candidate remains until beyond 4.5 m or 45°, reducing sensor flicker. Known rooms
filter out works across walls. At most four distinct works appear, with card-size
thumbnails from the navigation catalog (never full content bodies or full-size
images). These distances assume the existing north-up, metre-scaled museum plan.

The nonmodal `NearbyWorksNotice` distinguishes the requested next destination
(flag/filled action) from optional off-tour discoveries (compass/neutral action).
Discovery suggestions follow the existing Nearby suggestions setting; other
tour stops are not advertised as detours. Opening a work preserves the current
position; confirming explicitly recalibrates it. Dismissing keeps the current
candidates hidden until they leave range. Disabling GPS or losing a usable fix
withdraws the notice. Group guests do not get local position-changing notices.

In GPS mode, the old room notification is suppressed to avoid stacking two
suggestion systems; its history still supplies Nearby search pills. Without
GPS, room notifications retain their previous behavior. The simulator both
walks and sets the simulated heading to the movement's direction.

Validation: focused integration tests (`work-in-front`, `proximity-works`,
`compass-source`, `gps-localization`, `tour-guidance`), interactive Storybook
stories (`Nearby Works`, `Live Proximity`, `Compass Settings`), plus typecheck.
Browser tests may use an installed Chromium through
`PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium` if browser downloads are restricted.
Real indoor GPS precision and physical iOS/Android sensor behavior still need
device testing; synthetic sensor/browser tests do not certify that hardware.

### Existing guidance architecture

Added 2026-10-19. One idea ties these together: **every visitor action is a URL
command** (`navigation-commands.ts`). The Spotlight results, the
empty-Spotlight pills, the overlay buttons and the voice assistant all run the
same `NavigationCommand` (`router.replace` for URL state, `router.push` for modals).
The Spotlight searches that one list: typing finds the quick actions ("Open
next stop", "Nearest food") beside works, contents and services. Actions are
built from the navigation state in the browser and are never indexed in
Typesense; this is the museum navigation's own search only.

| Piece              | Files                                                                                                                  | How it works                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Directions         | `src/features/museums/lib/museum-rooms.ts`, `src/features/tour-navigation/lib/tour-directions.ts`, `DirectionsBar.tsx` | Route sampled every 0.5 m → room of each sample (Pascal `ZoneNode`) → a step per room change, naming the nearest `DoorNode` (≤ 2 m) and the turn from the angle between legs → arrival side. No AI; i18n templates; the first step has no turn because heading is unknown. `use-route-guidance.ts` rebuilds the steps whenever the map hands a new route (new destination or start, step-free navmesh) and restarts from the GPS step, else the first; `useTourCursor` memoizes the destination on `to`/`service`/`exit` only, so a modal or reading option keeps the route and the shown step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GPS progress       | `src/features/tour-navigation/lib/gps.ts`, `gps-source.ts`, `use-route-guidance.ts`, `GpsSimulator.tsx`                | Anchor = pinned start + the GPS fix taken there. Estimate = anchor + offset (equirectangular metres; map drawn north-up, north = −z), snapped onto the navmesh = the live position, where the avatar walks (at walking pace between fixes, `WalkingAvatar`). The route is followed as a navcat `pathCorridor` ("Pacman" wayfinding): each live position moves the corridor, the line is string-pulled from the avatar, and a new route is searched only when a wall separates the live position from the corridor; directions keep their steps meanwhile (step by distance walked along the followed route). The simulator's stick walks continuously at up to 1.4 m/s and slides along walls (`moveAlongSurface`); a tapped arrow key nudges 1 m. It pushes in screen directions, turned into plan ones by the camera's azimuth (`screenToPlan` in `src/features/tour-navigation/lib/journey-view.ts`), so up always walks away from the viewer on the turned map. The view on screen registers how it is turned (`src/features/map/lib/map-azimuth.ts`): the 3D camera's azimuth, or the 2D plan's turn (Pascal's right-button drag) read from its scene group's screen matrix (`planAzimuth`); the stick reads it only when it moves. Fixes worse than 50 m are ignored. The estimate never writes `at`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Nearby suggestions | `src/features/tour-navigation/lib/nearby-suggestions.ts`, `use-nearby-suggestions.tsx`                                 | On entering a room, off-tour contents of that room's objects, once per visit, as one Mantine notification (top-center) with Open / Go there; also listed as "Nearby" pills. Paid locked contents show `LockedPriceBadge`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Voice assistant    | `src/components/assistant/*`, `src/app/api/assistant`, `src/app/api/speech`                                            | Tap the microphone button → one `MicVAD` from `@ricky0123/vad-web` (Silero VAD in the browser; its JS loads on demand, prefetched in idle time once the assistant is on: `src/features/assistant/lib/vad-module.ts`), created on the first tap and reused, closes the mic at the end of speech → `/api/assistant`: Groq Whisper transcript + one `generateText` with `Output.object({ reply, commandId })` restricted to the offered command ids → the browser runs the command; `/api/speech` (Fish Audio) speaks the reply. Plain JSON, no streaming. Before the model, the controlled vocabulary (`src/features/assistant/lib/voice-vocabulary.ts`, Italian and English fixed phrases: avanti/indietro, cos'è questo, dimmi di più/meno, non ho capito, troppo semplice, chi è l'autore, qual è lo stile, ci sono ostacoli, uscita, bagno, bar, negozio) runs its command directly. Every phrase has an on-screen pill: `previous-stop`, `what-is-this`, `author`/`style` (the work's Wikidata subjects, open `/subject/[id]`), `version:harder` ("More in depth"); these exist only while a modal shows a work, the one sign that the visitor is looking at it (`what-is-this` on a content or stop, which it opens the work of; `author`/`style` on the object modal too). Every command follows the navigation state (`navigation-commands.ts`): none that would reopen what is open or change nothing (the active service or nearest exit, the reading option already shown, an exhausted "Tell me more" angle). The voice assistant gets the same list; a fixed phrase whose command is missing now reaches the model with the vocabulary's `unavailable` reason, so it explains why instead of guessing. "Obstacles" turns on the step-free route, and the museum's declared accessibility is in the assistant's context. |
| Settings           | `GuidanceSettings.tsx`                                                                                                 | Opt-in switches (assistant, spoken directions, suggestions) and GPS mode, in localStorage.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

The catalog (`data.ts`) is read **as the viewer** so each content summary carries
`price` and a server-computed `locked`; the body never reaches the client.

Configuration:

- `GROQ_API_KEY`, `FISH_API_KEY` (server runtime env). Both AI routes have a
  per-IP in-memory limit (`src/lib/rate-limit.ts`).
- `NEXT_PUBLIC_GPS_SIMULATOR=true` **at build time** shows the "Simulated" GPS
  mode and its joystick. `NEXT_PUBLIC_*` values are baked into the build.
- `postinstall` runs `scripts/copy-vad-assets.mjs`, copying the VAD worklet,
  Silero model and onnxruntime WASM into `public/vad` (gitignored), then
  `scripts/copy-zxing-assets.mjs`, copying the QR scanner's ZXing reader WASM
  into `public/zxing` (gitignored). Without a native `BarcodeDetector` (Chrome on
  Windows/Linux) the scanner loads it from there instead of a public CDN.
- GPS and the microphone need a secure context: `localhost` or HTTPS.

Production build and deploy (verified 2026-10-19: build passes; both guidance
e2e specs pass against it):

- Build with the deploy's public env set: `NEXT_PUBLIC_PAYLOAD_URL=<https url>`,
  `NEXT_PUBLIC_GPS_SIMULATOR=true` (demo), then `pnpm build`. Don't run `next dev`
  at the same time: both write `.next/dev/types`, which the build typechecks.
- `output: 'standalone'`: run `node .next/standalone/server.js`. `pnpm build`
  already copies `public/` (it carries `public/vad`) and `.next/static` into
  `.next/standalone` (`scripts/copy-standalone-assets.mjs`); a bare `next build`
  doesn't. `next start` also works locally but warns.
- `next.config.ts` lists Payload's server packages in `serverExternalPackages`,
  as `withPayload` does in dev; bundling them broke `payload.config.ts` while
  collecting page data. `@pascal-app/editor` has a pnpm patch
  (`patches/@pascal-app__editor@1.1.6.patch`: `daylight={false}` on its two `<Viewer>`s and no
  `SkyControl`, so the director's editor has no sun, sky or time/weather chip) and
  `src/types/pascal-editor-deps.d.ts` declares its untyped imports, because Next typechecks Pascal's shipped source.

Stories: `DirectionsBar`, `GpsSimulator`, `NavigationSpotlight`, `Assistant/Button`,
and `TourNavigation` `RouteDirections` / `NearbySuggestion` / `AssistantOff`
(the route mock has two zones, _West hall_ and _East hall_). Unit tests:
`tests/int/tour-guidance.int.spec.ts` (realistic fixture museum). Full flow on the
real app: `tests/e2e/tour-guidance.e2e.spec.ts` (simulated GPS → step → suggestion)
and `tests/e2e/voice-assistant.e2e.spec.ts` (a WAV as the microphone → command);
see `tests/e2e/README.tour-navigation.md`. Storybook's map stories need a GPU and
are tagged `!test`; Storybook proxies `/api/assistant` and `/api/speech` to a local
`pnpm dev` so the microphone button can be tried there too.

## Audio guide (conversational, 2026-12)

A content modal in tour navigation offers "Talk to the guide" beside
"Listen": a live voice conversation with the LiveKit agent (`my-agent/`)
about the work in front of the visitor. Research and the choices behind it:
`reports/Audioguida conversazionale LiveKit.md` and
`reports/Audioguida con muto e smuto.md`.

- **Narration stays the MP3.** "Listen" plays the stored recording with the
  microphone off; the agent is only for questions.
- **A named start and end**, in the voice bar (see below): "Talk" connects and
  opens the microphone, "Finish" closes the session. In between the visitor
  just speaks, also to interrupt the guide, or mutes to hear the answer
  without the room interrupting it: while muted the track is stopped
  (`stopMicTrackOnMute`), so nothing a bystander says reaches the guide.
  Pressing "Listen to the text" mutes it too, without ending it; the
  conversation is still there, muted, when the question opens again.
- **One voice at a time** (`src/features/assistant/lib/voice-slot.ts`):
  unmuting pauses "Listen" and cuts the guide's current reply (agent RPC
  `interrupt`); pressing "Listen" mutes the guide and cuts its reply, even
  one it is still giving after the visitor muted it (the guide keeps the
  slot until the session ends). Pressed while the guide connects, it opens
  muted; the guide unmuted while "Listen" waits for its audio, the
  recording stays paused until the next press.
- **Session lifetime:** it ends when the modal closes or the step changes
  (unmount), when the page is hidden, or after 5 minutes with no activity;
  the next tap opens a new one. The agent never asks "are you still there?"
  (`userAwayTimeout: null`) and doesn't greet.
- **Groups:** every participant, host included, gets a personal guide room;
  the group room's token still publishes no audio.
- **Language:** the dispatch metadata carries the visitor's `lng` and the
  native Fish Audio voice the app picks for it (`speechVoice`, the same one
  as "Listen"; see **Voices** below). The agent's `guideSpeech`
  (`my-agent/src/guide.ts`) is the one place that turns them into speech
  settings: that voice for TTS and the language for Groq Whisper (the
  plugin otherwise transcribes everything as English; Irish, which Groq
  refuses, falls back to detection). AssemblyAI detects on its own.
- **The map's voice assistant** (`/api/assistant`) stays separate.

Code map: `ContentVoiceBar` and `VoiceBar`
(`src/features/tour-navigation/components/ModalVoiceBar.tsx`, the `bar` of
`NavigationModal`, so nothing outside tour navigation),
`useAudioGuide` (lazy `livekit-client`, transcriptions from
`lk.transcription`, agent state from `lk.agent.state`),
`POST /api/guide/token` (`src/app/api/guide/token/route.ts`: reads the
content as the visitor, so a locked paid text gets 403; creates a
`guide-…` room whose dispatch metadata carries the localized text,
`src/features/assistant/lib/guide-room.ts`), and in the agent
`my-agent/src/guide.ts` (instructions) and `main.ts`.

Running it locally: `pnpm services:start` (LiveKit dev server) and, in
`my-agent/`, `pnpm dev` with `.env.local` pointing to `ws://localhost:7880`
(devkey/secret) and the model keys. `GUIDE_GROQ_API_KEY` is the guide's own
Groq account (LLM and Whisper), so conversations don't spend the app's quota;
left empty, the guide shares `GROQ_API_KEY`. `GUIDE_NOISE_CANCELLATION` stays `off`
locally (`quailVfS`, voice isolation, on LiveKit Cloud); without
`LIVEKIT_INFERENCE_API_KEY`/`SECRET` the local agent uses plain VAD turns
instead of the Cloud turn detector. The app picks the agent by
`LIVEKIT_GUIDE_AGENT` (default `my-agent`).

A room's agent dispatch is attempted once. The LiveKit server skips a worker
that reports a busy CPU, which is common on a dev machine running Next and
Storybook, so a room could stay without a guide. Two guards cover this: in
`dev` the worker reports zero load (`loadFunc` in `my-agent/src/main.ts`),
and the client waits 10 s for an agent and then retries once with a fresh
room before showing "unavailable" (`joinGuideRoom` in `use-audio-guide.ts`,
spec `tests/int/audio-guide-retry.int.spec.tsx`).

## Generated texts, planned tours and museum mode

The visitor never sees a prompt or the word "AI": every feature below is a
button, a form or a voice command, and generated items differ from authored
ones only in their metadata (`generation` groups).

- **Tell me more / Curiosities / Its story** (`ContentExpansion`, in the
  content, step and object modals): `?more=<angle>` on the modal URL.
  `/api/expand` reads the original as the visitor (a locked paid body gets
  nothing), adds facts from Wikidata (Wikimedia Deutschland's hosted MCP
  server) and Wikipedia in the visitor's language (`expansion-sources.ts`),
  streams one model call (`expansion-prompt.ts`) and saves the result as a
  `contentVariants` document (Lexical, one locale per language). The text
  appears one paragraph at a time and is read aloud when the assistant is on:
  in the voice bar, which opens for it (see Voice bar), or, in a modal
  without a recording (a work, a locked content), by the shared speech player
  (`speech-context.tsx`). Links are
  `[name](/object/ID)` to entities of the same museum only (`expansion.ts`).
  "Tell me even more" continues the same angle (`?step=2`, up to
  `MAX_EXPANSION_STEPS`): the model gets the earlier steps as text the
  visitor has already read and adds only new information; each step is its
  own `contentVariants` document (`step`, lookup keys in
  `src/features/content-expansion/lib/expansion-variants.ts`). Asking the voice assistant again for the
  open angle goes one step further. A work with a `wikidataId` has its
  Wikidata statements read directly, without a name search.
  The Wikipedia article is the one that item links to (else in English);
  without an item, a search result counts only when titled like the work.
- **Voice bar** (`ModalVoiceBar`, at the foot of the content, step and object
  modals): "Listen to the text" and "Ask a question", one open at a time.
  Listening plays the content's recording, or the version on screen
  (`useContentVersion`), through `useContentAudio`; asking takes a written
  question, three suggested ones, or a conversation (Audio guide, above).
  A work has no recording and no guide, so only written questions; a locked
  paid content has no bar.
  With the voice assistant on, a "Tell me more" step (Curiosities and Its
  story too) opens the listening half by itself and plays there, so it can be
  paused and rewound (`readInBar` in `read-aloud.ts`, `readFrom` in
  `useContentAudio`). It starts from the step just opened, without the
  recording, and the bar rests when the steps are over. A reading already
  under way isn't restarted: it reaches the new step in page order. Closing
  the text or choosing another angle stops it, and during a conversation with
  the guide nothing is read on its own.
- **Written questions** (`AskProvider` in `NavigationModal`, asked in the
  voice bar, answered in the text by `AskAnswers`): `/api/expand` with
  `kind: 'ask'` answers from the museum's own texts and linkable entities
  only (`askPrompt`: no Wikidata or Wikipedia, and it says so when the texts
  don't cover the question), streamed and never saved. The last three
  questions and answers go with a follow-up as context. Questions live in
  the modal's state, never in the URL.
- **Listen** (`useContentAudio`; `ContentAudioButton` beside the length on the
  content page and in the quiz drawer, the voice bar in the map's modals):
  the base text read aloud in the page's language. `contentAudio` keeps one
  MP3 per content and locale with a `textHash` of the text it reads
  (`src/features/contents/lib/content-audio.ts`). The `contents` hook `queueContentAudio`
  regenerates the English one when the title or text changes; other
  languages are generated on first listen, once the translation exists
  (`/api/content-audio/[id]`, statuses `ready`, `pending`, `translating`,
  `locked`, `unavailable`); a record whose MP3 is gone (a redeploy replaces
  the standalone folder the files live in) is deleted and the audio queued again. Task `generateContentAudio` on queue `speech`
  (Fish Audio through AI SDK `generateSpeech`, long texts split by paragraph
  and joined); the source audio's real length replaces the estimated
  `durationSeconds`. The route reads the body as the visitor, so a locked paid
  content has no audio either. Needs `FISH_API_KEY`.
  Once the audio is ready the button gives way to the audio-guide bar
  (`@gfazioli/mantine-audio`: back 10 seconds, play/pause, draggable
  timeline with the times, close), so a visitor can rewind and hear a
  passage again. When the stored audio ends, the bar goes on with the
  "Tell me more" steps opened so far (`read-aloud.ts`), one `/api/speech`
  chunk per track ("Tell me more: part 2 of 5"), then rewinds to the
  start. Starting it silences the shared speech player and mutes the
  conversational guide; unmuting the guide pauses the bar, which stays open
  (see Audio guide → One voice at a time). Spoken directions keep their own
  strip, without this bar.
- **Voices**: Fish Audio has no language parameter and takes the accent from
  the voice, so every language has a native "Fish Official" voice
  (`speechVoice`, `src/features/ai/lib/speech-voices.ts`), used by the
  read-aloud audio and by `/api/speech` (the browser sends the page's
  `language`). The voice is part of `textHash`: changing one regenerates
  that language's audio on the next listen. Irish and Maltese have no
  Fish Audio voice and read in English; Slovenian uses the Croatian one.
- **Simpler / Shorter / For children** (`ContentVersion`, behind "Adapt the
  text"): `?level=`,
  `?seconds=` (half the original's length; the Spotlight command asks for 30),
  `?audience=children` replace the body with a saved or newly
  written version (`contentVariants`, kind `version`). `audience=children` is
  a navigation key, so a family tour keeps it on every stop.
- Both are also voice/Spotlight commands while a modal is open
  (`navigation-commands.ts`: `more:*`, `version:*`).
- **Plan my visit** (`/[lng]/tour/plan`, linked from the navigator home):
  time, first or returning visit, adults and children's ages, interests (typed
  or dictated through `/api/transcribe`), wheelchair. `/api/plan-tour` picks
  the museum from the interests when none is chosen, lets the model choose
  free content IDs, keeps what fits the time (`tour-plan.ts`), orders stops by
  nearest room (`tour-order.ts`) and saves an ordinary tour with
  `generation.generated` and a hash of the answers, reused for identical ones.
  Family previews and group join offer a device-local adult/exact-age reader.
  `age` stays personal when following the host; versions and further
  explanations use separate age-specific caches. Budgets are strict, including
  the first stop. See [Planned visits](planned-visits.md) for the verified
  public/group flow and provider-testing boundary.
- **Museum mode** (`MuseumSwitch` in the tabs layout, `museum-mode.ts`): a
  cookie locks the app to one museum; search pages and the plan form follow
  it. "Import a config file" accepts a museum exported from the Payload admin
  (import/export plugin, JSON or CSV, `museum-config.ts`).

Checks: `tests/int/expansion|tour-order|museum-config.int.spec.ts` and the
real-app flows in `tests/e2e/content-expansion.e2e.spec.ts`.

## Local fixture and focused checks

See [test instructions](../tests/e2e/README.tour-navigation.md) for commands.
`scripts/seed-tour-navigation.ts` creates/reuses `[DEV] Tour navigation` records:
two ordered contents, one side content, three placed objects, a room and saved
navmesh. It suppresses Mint generation and does not change unrelated museums.
It writes IDs and the URL to ignored `.e2e-fixtures/tour-navigation-fixture.json`.
Read that manifest instead of hardcoding IDs in tests or assuming every DB has it.

The current fixture uses an absolute localhost GLTF URL: Pascal resolves relative
catalog asset URLs against its own asset origin. Its Avatar GLTF is only a fixture
item; Pascal's batching renders this skinned model imperfectly. The separate
position avatar is rendered through Drei Clone.

Relevant tests:

- `tests/int/navMesh.int.spec.ts`: world transforms, complete/disconnected paths and
  which nodes and meshes count as navigation geometry (fake scene: `tests/int/nav-scene.ts`).
- `tests/int/museum-doors.int.spec.ts`: stored closed doors block and open ones route
  (the Open/Close preview is ignored), in
  saved and seeded navmeshes; every demo tour routes; unreachable destination status.
- `tests/int/tour-navigation.int.spec.ts`: cursor, content routing, URL safety/state,
  and object ID/category identification.
- `tests/e2e/tour-navigation.e2e.spec.ts`: default map,
  independent exploration, position reload and progression.
- `tests/e2e/tour-qr.e2e.spec.ts`: actual decoder with a generated QR supplied through
  a canvas camera stream; the scanner opens the scanned canonical object/content
  link straight as the tour's contextual modal (the poll waits for the URL to
  leave `/scan`), keeping the tour state (`to`), then reload; closing the scan
  page returns to the same tour URL; an old `…/scan` URL redirects to it.
  The camera is simulated, not the decoder. It does not require physical webcam access.

Use `PLAYWRIGHT_CHANNEL=chrome` if Playwright's pinned Chromium is unavailable,
and `PLAYWRIGHT_USE_RUNNING_SERVER=true` to use an existing Next server.
Do not start duplicate servers or kill unrelated processes.

## Historical verification at the original handoff

The following failures describe the original handoff, not the current branch.
Current closing evidence is in `docs/plan/requisiti-18-33.md`; production build,
TypeScript, navigation progression and both QR cases have since passed.

Evidence accumulated before that handoff:

- 11 focused integration tests passed.
- Manual browser checks passed: search, side content without advancement, explicit
  position, reload, both ordered stops and completion; actual model picking opened
  the matching object and wall clicks did not open details.
- The path and resized avatar were visually checked without WebGPU material errors.
- Full automated progression and QR E2E runs are **not yet green**. Prior runs hit
  slow cold compilations and stale Turbopack module-factory errors. The duplicate
  ancestor interceptor was removed. The QR test now separately observes the
  canonical request to distinguish decoding failure from routing failure.
- Final project `tsc --noEmit --pretty false` was rerun after seed fixes and
  `next typegen`: no diagnostics remained in the new seed/navigation/tests or
  generated route types. The command still exits nonzero for existing Pascal
  package source errors and unrelated app components. See local ignored
  `test-results/tour-navigation-typecheck.log`; do not claim a green project check.
- Storybook MCP test runs previously failed to start the runner. Manual Storybook
  checks are not substitutes for a passing automated run.
- Explicit alternative-destination/reset behavior needs browser coverage.
  Also audit how localized RSC reads expose translation refresh status; the helper
  currently returns the document and does not add a client translation polling UI.

That original QR-priority instruction is superseded by the current regression
record. Preserve the historical evidence without treating old failures as open tasks.

## Environment pitfalls

- This Windows development machine ran low on RAM (about 500 MB free with several
  heavy checks). Run project typecheck and browser/Next compilation sequentially.
  Cold Next routes have taken multiple minutes; do not attribute every timeout to
  a scanner defect, or keep retrying the same expensive checks without diagnosis.
- The scanner has its own page, `/[lng]/scan` (`src/features/qr/components/QrScanPage.tsx`):
  the camera over the map, with the map's controls and directions, was
  confusing. The map's Scan button opens it with `?from=` set to the map URL
  (`navigationScanPath`); a scanned object/content opens as that map's modal
  (`from` + `/object/ID` or `/content/ID`, which the tour's content modal
  redirects to `/open` for the next stop), keeping `at`/`to`/…; closing returns
  to `from`. Only a museum navigation path counts as `from`.
- From a navigation the scanner never requests the canonical URL (it builds
  the contextual modal URL itself): leaving `/scan` proves decoding happened,
  not that the modal opened. Inspect both stages and final UI.
- Real `getUserMedia` needs permission and a secure context. `localhost` is allowed;
  a phone visiting plain HTTP on a LAN IP generally needs HTTPS instead.
- Local LiveKit connection failures have
  appeared during testing. Report relevant effects without treating them as proof
  of QR failure. Never copy environment secrets or credentials into documentation.
- If route changes leave stale generated references, regenerate types. If HMR
  reports a missing module factory, restart the owned development process before
  changing application logic or deleting caches.

## Local GLTF decoder (2026-11-07)

The editor regression exposed an uncaught request failure for Drei's default
Google-hosted Draco decoder. `src/lib/gltf-decoder.ts` now sets the documented
`useGLTF.setDecoderPath` before viewer/editor/model/Avatar preload. Postinstall
copies the matching JS/WASM trio already shipped by the installed Three package
into ignored `public/draco`; no decoder dependency or network exception is added.
Do not replace this with a test filter that suppresses runtime errors.

## Closing regression outcome (2026-11-07)

All 21 distinct browser scenarios are now covered by the complete run plus
focused reruns after fixes. Both QR cases use real generated camera frames and
the actual decoder, opening/reloading contextual object/content modals. Guidance
verifies that simulated GPS offers a nearby destination without changing `at`
until explicit confirmation. Voice uses the WAV microphone and AI SDK mocks.
Both editor cases pass with the local Draco decoder; all three group scenarios
pass with real LiveKit, including reconnect and failed/successful end recovery.
The public family flow includes separate age-version audio through the real
route/job/MongoDB/file pipeline. Current full integration count: 43 files,
276 tests; production build and TypeScript passed. i18next extraction `--ci`
passes. Lint has no errors, retaining warnings in pre-existing unrelated files.

This is functional regression evidence, not physical-device sensor acceptance or
live cartographic-provider verification. The visual-regression suite was not
run. See `docs/plan/requisiti-18-33.md` for the staged run evidence and the two
external acceptance boundaries.
