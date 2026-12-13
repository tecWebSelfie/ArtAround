# Seed/deploy constraints for replacing the demo museum maps, and the real floor layouts of the seeded museums

Code references are paths in the repository (C:/Users/capri/Desktop/ArtAround) as read on 2026-12-10 (branch `db-populate`). Web facts were checked on 2026-12-10. "(uncertain)" marks facts from a single weak source, or conflicting ones.

## A1. When the boot seed runs, with which flags, and why production records won't get new maps

### Takeaway

On every container start and every CI deploy, the boot runs the full seed (`src/seed.ts`). The seed is built to **never overwrite existing maps**. The Pinacoteca is skipped entirely once it exists (`onlyIfMissing: true`). The six catalog museums are rewritten only on the catalog's "first run", which is detected by the MArRC being absent. Production already has the MArRC, so every later run only adds missing works to the existing maps. Replacing a map safely needs an explicit "is this still the untouched seeded map?" check. The best design is a seed-map marker plus a structural hash, inserted at two points: the `found` branch of `seedCatalog` and the early-return branch of `seedDemoMuseum`.

### Cited findings

- The boot cycle is seed bundle, then reindex bundle, then `server.js` (`scripts/standalone-boot.mjs` lines ~163-164). The same cycle runs again when the `deploy-build-id` file names the new build on disk, which CI writes on every green push to `db-populate`. Source: docs/standalone-deploy.md "Deploy procedure" and "Boot script". A failed seed is logged and the server starts anyway.
- The seed bundle is `src/seed.ts`, compiled by esbuild into `.next/standalone/scripts/standalone-seed.mjs` (`scripts/build-standalone-scripts.mjs`, entry `{ entry: 'src/seed.ts', out: 'standalone-seed.mjs' }`). The only externals are `payload`, `@payloadcms/db-mongodb`, `jsdom`, `sharp` and `graphql`, so `@pascal-app/core`, `navcat` and `three` are compiled into the bundle. Any new map builder imported by the seed therefore ships inside the bundle.
- `src/seed.ts` runs these steps in order:
  1. Super admin, RBAC, project accounts and categories.
  2. The example museum "Museo Civico di Esempio", created **only if missing** from `mockMuseumFull`, whose map is `createRealisticMuseumMap('museum-full-001')`.
  3. `unsetStaleJoinValues` and `replaceLegacyPlaceholderModels`. The second is the one existing precedent for a targeted, idempotent rewrite of stored maps: it changes only nodes whose `asset.src === 'http://localhost:3000/models/Avatar.glb'`.
  4. `seedCatalog(payload, { categoryIdBySlug })`.
  5. Purchases.
  6. `seedDemoMuseum(payload, { onlyIfMissing: true })`.
  7. Subject image backfill, which runs online and is skipped under `AI_MOCK`.
- **Catalog "first run" detection** (`scripts/seed-catalog.ts` `seedCatalog`): `newest = CATALOG_MUSEUMS.at(-1)` (the MArRC). The code is `rewrite = (count of museums named newest.name) === 0`. Records are found by name or `legacyNames`/`legacyTitles`, and then:
  - if missing, the record is created (a new museum gets `freshMap()` = `placeObjects(createRealisticMuseumMap(\`seed-${museum.key}\`, { gardenEntrance: museum.key === 'borghese' }), works)`);
  - if found while `rewrite` is set, the record is rewritten;
  - otherwise the record is left alone. For maps: if `validateBuildJson(found.map).parsed` fails, the museum gets the whole fresh scene. If it parses, only the works not yet placed are added, via `placeObjects(existingMap, missing, placed.size)` into the next rooms. The museum write goes through the Local API so `syncMuseumObjects` derives `museums.objects`.
- **Demo museum** (`scripts/seed-demo-museum.ts` `seedDemoMuseum`): with `onlyIfMissing`, if a museum named "Pinacoteca Nazionale di Bologna" exists, the function only runs `backfillThumbnails` and `backfillDemoPhotos`, then returns `null`. New objects, contents, tours and map changes are not applied. Without the flag (`pnpm seed:demo`), every record is upserted by name and the map and both navmeshes are **always rebuilt**. docs/standalone-deploy.md says this is for "local databases only".
- Consequence for production: the Pinacoteca and all six catalog museums already exist and the MArRC marker is present, so a new builder in the code is never written to them. Only newly created museums, or a database where the MArRC is missing, would receive it.
- A stored map is **not** a reproducible copy of the builder output:
  - `placeObjects` calls `ItemNode.parse` with no `id`, so item ids are random per run.
  - `placeableObjectAsset` bakes the deploy's public origin into `asset.src` and `asset.thumbnail`.
  - The Museums hook `upgradeDefaultModelNode` swaps the standee for a Mint model later (comment in `seed-catalog.ts` `placeObjects`).
  - `replaceLegacyPlaceholderModels` rewrites assets.
  - `nestMarkersInLevel` re-parents legacy root markers (`tests/int/marker-hierarchy.int.spec.ts`).
  - The Museums `beforeChange` chain runs `guardCuratorMapEdits`, `validateChangedMap`, `syncMuseumObjects` and `syncMuseumPalette` (`src/collections/Museums.ts` line ~446).

### Inferences: design options for "replace only if untouched"

1. **Structural fingerprint of the previous seed output.** Hash a canonical JSON of only the non-item nodes: site, building, level, wall, door, window, zone, slab, block and the museum markers `service_*`/`exitEntrance_*` (ids, positions, names, `swingAngle`/state). Sort the keys and round floats. Leave out `item` nodes and asset URLs. Compare with the hash of the previous builder output for the same key: `createRealisticMuseumMap(\`seed-${key}\`, { gardenEntrance })`for the catalog and`createRealisticMuseumMap('demo_pinacoteca')`for the demo. The previous builder must stay in the code, frozen as "v1". It is still needed anyway as the test fixture (see A2). Items are judged separately: the set of placed object ids must equal the seed's works. Item positions are compared with the room centroids from`placeObjects`for the catalog, and with`OBJECTS[].position` for the demo. Any extra item, moved door, renamed room or moved marker means staff edited the map, so the map is left alone.
2. **Seed-version marker going forward.** When the seed writes a map, it also stores `{ seedMapVersion, seedMapHash }`. This can be a hidden, read-only JSON or group field on Museums, or a tiny separate `seed-state` collection keyed by museum id, which keeps Museums' schema and admin unchanged. A later seed replaces the map only if `seedMapVersion < CURRENT` **and** the hash of the stored map's structure still equals `seedMapHash`. The editor's save never updates the marker, so any staff save changes the hash and protects the map. Option 1 is the legacy path for records written before the marker existed.
3. **Where it fits:**
   - (a) In `seedCatalog`, in the `found` branch next to `existingMap`. Compute `untouchedSeedMap(found.map, museum)`; if true, `map = newBuilder(...)` with all works re-placed. This must not depend on `rewrite`.
   - (b) In `seedDemoMuseum`, before the `onlyIfMissing` early return. If the stored Pinacoteca map is untouched, run a "map-only" upgrade: the new map, re-placed works, both navmeshes and tour distances, and possibly the tour directions (see A4). Do not rebuild contents.
   - (c) Optionally, the example museum "Museo Civico di Esempio". This is not recommended: it is the e2e map-editor fixture (`tests/e2e/mapeditor.e2e.spec.ts` looks it up by name).
   - All writes must go through `payload.update` (Local API) so these run: `syncMuseumObjects`, `refreshMuseumDependents` (search resync of tours, objects, contents and users) and the visitable-stops refresh.
4. Also make the swap safe for tours (details in A4). Keep the `exitEntrance_*` ids that tours may reference, or clear or re-map `tours.startEntrance`. Re-place exactly the same object ids so that `visitableStops` does not drop stops.

### Gaps

- I did not read `guardCuratorMapEdits`/`validateChangedMap` in full, so I don't know whether a seed write with `overrideAccess` bypasses every check on a multi-level map.
- I did not verify whether `upgradeDefaultModelNode` has already rewritten production items. It affects only items, which the fingerprint leaves out anyway.

## A2. Tests and stories that depend on createRealisticMuseumMap or the demo data

### Takeaway

`createRealisticMuseumMap` (`src/mocks/museum-map.mock.ts`) is a **shared fixture**: unit tests, stories, the e2e map-editor museum and both seeds all use it. Several tests hard-code its geometry and names. New multi-floor maps should come from **new builders** (one per museum, or a parametric multi-level builder). Keep `createRealisticMuseumMap` unchanged as a fixture and as the "v1" fingerprint source. Otherwise you must update the specs listed below together with the data.

### Cited findings

- `src/mocks/museum-map.mock.ts`: the "fictional 720 m² museum".
  - **One** level, `level_${key}` (`name: 'Piano terra'`, `level: 0`), with a 30×24 m footprint.
  - Rooms `'01'`-`'11'`: Bookshop, Foyer e biglietteria, Servizi accessibili, Caffetteria, Galleria di distribuzione, Archeologia, Scultura, Pittura italiana, Arte moderna, Mostre temporanee, Corte delle sculture.
  - Doors such as 'Ingresso principale' at x=15 on the south facade, 'Accesso alle collezioni', 'Ingresso corte' and 'Ingresso mostra temporanea' (stored open), and 'Uscita di sicurezza est/ovest' (closed).
  - Markers `service_*`, `exitEntrance_${key}_main`, `exitEntrance_${key}_north`, and the optional `exitEntrance_${key}_garden`.
  - Options `unplacedService` and `gardenEntrance`.
- `tests/int/museum-doors.int.spec.ts`:
  - Imports `ENTRANCE, MAP_KEY, navigationMeshes, routeLength` from `scripts/seed-demo-museum.ts`, and `OBJECTS, TOURS` from `scripts/demo-museum-data.ts`.
  - Asserts that the named doors are stored open and that 'Uscita di sicurezza est' is closed.
  - "routes every demo tour" with the walking and wheelchair navmeshes built from `createRealisticMuseumMap(MAP_KEY)` and the `OBJECTS[].position`.
  - "walls off a court" at `[15, 0, 11.6]` (court x 11-19, z 9-17).
  - If the Pinacoteca moves to a new map, this spec must switch to the new builder and its positions.
- `tests/int/tour-guidance.int.spec.ts`:
  - `museumRooms(createRealisticMuseumMap('guidance').nodes)` expects the room 'Archeologia' and the door 'Accesso alle collezioni' at point `[15, 6]`.
  - Expects `buildDirections` steps "start Foyer e biglietteria → Galleria di distribuzione → enter Archeologia via 'Ingresso archeologia', left".
  - Hard-coded path `[15,0,3]→[15,0,7.5]→[5.5,0,7.5]→[5.5,0,12]`.
- `tests/int/marker-hierarchy.int.spec.ts`:
  - `createRealisticMuseumMap('demo')` must have exactly one root node, with markers nested under the level.
  - `groundLevelId` picks level 0 over a basement (-1). This already anticipates multi-level maps.
- `tests/int/demo-museum-seed.int.spec.ts` checks the data only:
  - the 4 project accounts (autore1, autore2, visitatore1, visitatore2, all with password 12345678);
  - `MUSEUM.name === 'Pinacoteca Nazionale di Bologna'` and a Wikidata id;
  - at least 10 OBJECTS, each with a unique `Q…` id, an image and a **unique position**;
  - every content authored by autore1 or autore2;
  - at least 3 tours with at least 10 distinct works each, and **exactly one** tour with a quiz;
  - the most common difficulty differs across tours (at least 3 distinct levels);
  - every tour revisits some work (more items than works);
  - every tour has `logistics`, and `directions` only for its own stops.
- `tests/int/catalog-seed.int.spec.ts`:
  - a photo exists for every museum and work;
  - description ≤ 500 characters, non-empty fact fields, unique keys, names and titles;
  - 'Il Quarto Stato' is present (e2e looks it up);
  - tours have at least 2 stops, all from their own museum;
  - exactly 6 `[DEV]` legacy names;
  - `+39` phone numbers and https websites.
- Stories using `src/mocks/museum.mock.ts`, which calls `createRealisticMuseumMap` for 'museum-full-001', 'museum-uffizi-001', 'museum-brera-001' and 'museum-services-001' (`unplacedService: 'shop'`): `MuseumPage.stories.tsx`, `MapEditor.stories.tsx`, `TourNavigation.stories.tsx` and `TourPage.stories.tsx`. `src/mocks/tour-navigation.mock.ts` also imports from the mocks.
- `DirectionsBar.stories.tsx` hard-codes the room names 'Foyer e biglietteria' and 'Galleria di distribuzione' and the door 'Accesso alle collezioni', with no builder call.
- `tests/e2e/mapeditor.e2e.spec.ts` resolves "Museo Civico di Esempio", whose map comes from the same builder.
- `tests/int/nightly/search-museum-map-content-scope.int.spec.ts` picks "any seeded museum with a work on its map". It has no geometry dependency, but needs at least one catalog museum with placed works.
- `scripts/seed-tour-navigation.ts` (the e2e fixture, `pnpm seed:e2e`) uses `createMuseumMap` from `museum.mock`, not the realistic map.

### Inferences

- The lowest-risk plan: add `createPinacotecaMap()`, `createBorgheseMap()` and so on (or a data-driven `buildMuseumMap(spec)`) next to the mock, used only by the seeds. Give the Pinacoteca its own positions table, keep `museum-doors.int.spec.ts`'s structure, and point it at the new builder. Leave `tour-guidance`, `marker-hierarchy`, the stories and the e2e fixtures on the old builder.
- Add a multi-level variant to `marker-hierarchy`-style tests: markers on upper levels must be children of _their_ level, not of the ground one. `nestMarkersInLevel` sends legacy root markers to `groundLevelId`.

### Gaps

- I did not check whether `museumRooms`, `buildDirections`, `useMuseumMapData` and the floor plan render filter by level. They are probably single-level today; docs/tour-navigation.md says elevator endpoints aren't authored yet.

## A3. What adding new works requires

### Takeaway

A new catalog work needs four things: an entry in `scripts/catalog-data.ts`; a photo at `seed-assets/objects/<key>.jpg` with its credit in `seed-assets/CREDITS.md`; when it has a Wikidata item, a rerun of `pnpm exec tsx scripts/snapshot-wikidata.ts` (needs the network at dev time); and passing the catalog and demo data specs. On an existing production database, new **catalog** works, contents and tours are created and placed automatically. New **Pinacoteca** works are not, because the demo seed is skipped once the museum exists.

### Cited findings

- **Photos.** `seedAssetPath(folder, key)` resolves `seed-assets/{objects|museums}/<key>.jpg` against the working directory: the repository, or the standalone root (`scripts/seed-media.ts`). `copy-standalone-assets.mjs` copies the whole `seed-assets/` into `.next/standalone/seed-assets/` and replaces the old copy. Uploads are saved once under a stable stored filename (`content-<key>-<n>.jpg`, `tour-<museum>-<n>.jpg`, `museum-<key>.jpg`). `seedPhotoOnce` won't re-add a photo the staff removed.
- **Photo size is documented inconsistently.** docs/standalone-deploy.md and the `seed-demo-museum.ts` comment say "saved at 800 px". The `catalog-data.ts` header says "900 px".
- **Current size of seed-assets** (measured with `du`): 4.6 MB in total. `objects/` is 3.7 MB for 36 files, about 100 KB each; `museums/` is 828 KB; `wikidata-entities.json` is 108 KB. docs/standalone-deploy.md gives the standalone as ~314 MB with symlinks preserved and says the deploy folder's quota is tight. Uploads count against the same quota (`UPLOADS_DIR=../uploads`), and each seeded photo is stored again there in the `imageUpload` sizes.
- **Wikidata offline.**
  - `scripts/snapshot-wikidata.ts` reads `OBJECTS` and `CATALOG_OBJECTS` and fetches each work's item live (`getWikidataEntities`) in every `supportedLngs` language. It then fetches the items its P170 (author), P135 (movement) and P793 (event) statements point to, trims them to labels, descriptions, those claims and P18, and writes `seed-assets/wikidata-entities.json`.
  - At seed time, `offlineWikidataFetch()` (`scripts/offline-wikidata.ts`) serves `wbgetentities` from that file. A missing file only costs the subjects.
  - The catalog seed imports subjects only for objects it **wrote** in this run (`writtenObjects`). A new work created on production gets its subjects, provided the snapshot was regenerated before the build.
- **Catalog data shape** (`CatalogObject`): `key`, `name`, `legacyNames?`, `wikidataId?`, `inventoryNumber?`, `artist`, `dating`, `description`, `provenance`, `condition`, `creditLine`, `rights`, `categories`, `focalY?` and `contents[]` with author, difficulty, audience, price and sources. Catalog objects have no positions: `placeObjects` puts one work per room centroid, in room order, using `ZoneNode`s with `spaceRole === 'room'` on the **first** `LevelNode` found.
- **Demo data shape** (`DemoObject`): adds `position: [x, z]` in metres on the map, plus `image`. The comment says each work must stand on open floor next to a display, because routes snap endpoints to the navmesh within 0.5 m.
- **Course-specification requirements**: the ones encoded in `demo-museum-seed.int.spec.ts`, listed in A2. The seed itself also throws when a tour has no walking route to a stop, or no wheelchair route when `wheelchairAccessible` is set (`seedDemoMuseum` tour loop).

### Inferences

- For multi-floor catalog maps, `placeObjects` must choose a level per work. Either add a `level`/`room` hint to `CatalogObject`, or place the works by explicit position as the demo does. Today it places items under the first level, at y=0, in the centroid of `rooms[(firstRoom+index) % rooms.length]`, and that list mixes levels if zones exist on several levels.
- Adding Pinacoteca works on production needs the "untouched map" upgrade path from A1(b), extended to objects and contents. Alternatively, move the Pinacoteca to catalog-style "create what is missing" semantics.

### Gaps

- No size budget is written down for seed-assets. The quota number is not in the docs.

## A4. Tours, entrances, distances and visitable stops: what must stay consistent

### Takeaway

Tours point at **contents**, which point at **objects**. Whether a stop is visitable depends only on whether its object has an item anywhere in the museum map. So a new map must re-place the same object ids. `tours.startEntrance` stores an **entrance marker node id**. If the marker disappears, navigation falls back to the entrance nearest the first stop, so tours don't break. Still, the seed should keep marker ids stable. `distanceMeters` is computed by `routeLength` only for the Pinacoteca. The catalog tours use hard-coded numbers. The demo tour `directions` texts name rooms of the old map ("room 6", "room 7", "room 10", "central court, room 11"), so they must be rewritten together with the map.

### Cited findings

- **Visitable stops** (`src/lib/visitable-stops.ts`): stores `tours.visitableStops` and `tours.visitableContents`. A stop is unavailable if its content is gone or unreadable, is about no object, or its object is not placed on the museum map (`visitableTour` and `unavailableStops` in `src/lib/tour-navigation.ts`). Placement comes from `placedObjectIds(map)`, which scans **all** nodes for a `museumObjectId` with no level filter, so it is multi-level safe. Who keeps it fresh: the tour's own `beforeChange`, the museum map (`Museums.ts`), `Objects.ts` and `Contents.ts`. The catalog seed calls `refreshVisitableStops` for tours it didn't write.
- **startEntrance**:
  - `src/collections/Tours.ts` `checkStartEntrance` validates it against the museum's placed entrances, but only when the tour's own entrance or museum changes. A museum map change does not re-check tours.
  - `src/lib/tour-entrance.ts` `tourStartEntrance` uses the chosen id if it is still a placed entrance. Otherwise it picks the entrance nearest the first stop's work (`nearestEntrance`, plan distance), and otherwise the first entrance.
  - The seeded marker ids are `exitEntrance_${key}_main`, `_north` and `_garden`, with key `seed_<museum>` or `demo_pinacoteca`.
  - The seeds currently set no `startEntrance`; it is grep-only in the editing UI, Tours.ts and navigation.
- **distanceMeters and wheelchair**:
  - `seedDemoMuseum` computes `routeLength(navMesh, stops)`, starting from `ENTRANCE = [15, 0, 1]` (the 2D distance of each `museumNavigationPath` leg). The wheelchair route is checked whenever `wheelchairAccessible` is set.
  - The navmeshes come from `navigationMeshes(map)`: **one flat `PlaneGeometry(30, 24)` at y=0** plus wall boxes split at open doors, plus blocks. Then `generateSoloNavMesh` with `museumNavMeshOptions` and `wheelchairNavMeshOptions`.
  - Catalog tours carry a literal `distanceMeters` and `wheelchairAccessible` in `catalog-data.ts`. The catalog seed **sets no navMesh** on catalog museums (`museumData()` has no `navMesh` fields). Their navmeshes exist only after a save in the map editor.
- **Elevators**: docs/tour-navigation.md says elevator endpoints are not yet authored in the Pascal map. NavCat's `addOffMeshConnection` would be the way to connect them, with `isOffMeshConnectionConnected`, and a visual elevator alone is not enough. Saving in the editor regenerates the meshes from the scene registry (`generateMuseumNavMeshesFromSceneRegistry`).
- **Logistics and directions**: `tours.logistics` (text) and `tours.directions[] { content, text }` (`src/lib/tour-logistics.ts`; `keptDirections` drops the directions of removed stops). Demo `LOGISTICS` says the ticket desk and cloakroom are in the foyer, the accessible toilets are next to the foyer, and "every room is step-free". Several catalog `logistics` strings describe floors, e.g. MANN "Farnese collection on the ground floor; the mosaics are on the mezzanine, reached by elevator" and Galileo "first floor, reached by stairs or elevator".
- The demo museum's `accessibility.elevator` is `false` and its notes say "The ground floor is step-free". That contradicts the real Pinacoteca, where the visit starts on the first floor and is reached by lift (see B1).

### Inferences: checklist for a multi-floor map swap

- `navigationMeshes` must build one walkable surface per level at that level's elevation, plus stairs or ramps as geometry. Elevators need off-mesh connections, and the code for them doesn't exist yet. `routeLength` must sum 3D or per-leg distances. `ENTRANCE` should come from the map's main `exitEntrance` marker, not a constant.
- Items need `parentId` = their level and the level's elevation. `placeObjects` needs a level choice. Markers must be nested in their own level.
- Keep `exitEntrance_<key>_main` (and `_garden` for the Borghese) ids stable. Otherwise, clear `tours.startEntrance` in the same seed step.
- Recompute `distanceMeters` and rewrite demo `directions` and `logistics`, and the catalog `logistics` floor wording, under the same "untouched" guard: compare the stored text with the previous seed text.
- Update `MUSEUM.accessibility` (elevator `true`, notes) together with the map.

### Gaps

- I did not check whether navigation UI, floor plan and GPS code (`museumRooms`, `MuseumFloorplan`, `estimatePlanPoint`) handle more than one level. They are likely single-level.

## B1. Pinacoteca Nazionale di Bologna (Via delle Belle Arti 56)

### Takeaway

The building is the former Jesuit novitiate of Sant'Ignazio. Entrance, ticket office and cloakroom are on the ground floor, toilets are in the basement, and **the visit begins on the first floor**, reached by lift or stairs. The rooms are numbered roughly 1-30+ in chronological order: Gothic, then Renaissance (with Raphael in room 15), Carracci (room 23), Reni (room 24), Guercino and classicism (room 26), the 18th century (rooms 28-30), and the visit ends in the Aula Gnudi with the Domenichino altarpieces. The galleries sit on slightly different levels, linked by ramps and stairlifts.

### Cited findings

- The main entrance has 4 steps. The step-free route starts at Via Belle Arti 48, about 100 m along the portico. The ticket office is just inside on the right. The cloakroom is reached by a ramp from reception. The bookshop is up 2 steps and is not wheelchair accessible. The lift is just after the ticket office on the left and serves the basement (accessible toilets) and **the first floor, where the visit begins**. Sections are on different levels, joined by ramps and stairlifts (69×79 cm, 225 kg). — [Pinacoteca accessibility page](https://pinacotecabologna.cultura.gov.it/en/?p=8747)
- The second site, Palazzo Pepoli Campogrande (Via Castiglione 7), has its first floor reachable only by stairs. — same source
- Lift outage and maintenance notices have been posted, so the elevator should be treated as sometimes unavailable. — [Pinacoteca notice](https://www.pinacotecabologna.beniculturali.it/it/9-eventi/3159-guasto-ascensore-interno-2) (undated, from search snippet)
- **Room 15** is "Raphael and the art of central Italy" (St Cecilia, with Franciabigio and Innocenzo da Imola). The Renaissance section spans rooms 9-21, reinstalled in 2023 along a timeline, with thematic rooms in the central halls. — [Pinacoteca room 15 page](https://pinacotecabologna.beniculturali.it/it/content_page/29-sala-15-raffaello-e-l-arte-centro-italiana); [Finestre sull'Arte, Renaissance rehang](https://www.finestresullarte.info/musei/bologna-riallestite-sale-rinascimento-pinacoteca-nazionale)
- The visit order is:
  1. 14th century: Vitale da Bologna, Pseudo-Jacopino, the Giotto polyptych. Room 7 holds the Mezzaratta sinopie, room 8 the Mezzaratta frescoes by Vitale.
  2. Renaissance: Francia, Raphael, Aspertini, Innocenzo da Imola.
  3. 16th century: Parmigianino, Titian, Tintoretto, El Greco.
  4. Sala dei Carracci, reinstalled in 2025.
  5. 17th-century rooms, reinstalled in 2024: Reni's hall with the Massacre, the Pietà dei Mendicanti, the Pala della Peste and his mother's portrait; Guercino; Artemisia; Sirani.
  6. 18th century: Crespi, Creti, the "Tombe allegoriche" in room 28, and the Gandolfi "by the staircase".
  7. The **Aula Cesare Gnudi**, with three Domenichino altarpieces, **where the visit ends**. There is also an octagonal hall and an inner courtyard with a 1587 cistern.

  — [Finestre sull'Arte, visit](https://www.finestresullarte.info/viaggi/pinacoteca-nazionale-bologna-viaggio-secoli-pittura-emiliana)

- Room 23 is the Carracci, room 24 Guido Reni ("il divino"), room 26 "Il Classicismo" (Guercino), room 22 late Mannerism, and room 30 "from the 17th to the 18th century". These come from the museum's room index pages as seen in search snippets. An older notice said rooms 22-23 were closed for works. (uncertain on current numbering) — [Pinacoteca room 24](https://pinacotecabologna.beniculturali.it/it/content-page/38-sala-24); [room 30](https://pinacotecabologna.beniculturali.it/it/content_page/44-sala-30-dal-seicento-al-settecento?start=10)
- St Cecilia returned to room 15 after a loan to the Metropolitan Museum. — [Finestre sull'Arte](https://www.finestresullarte.info/arte-antica/estasi-santa-cecilia-raffaello-torna-alla-pinacoteca-di-bologna)

### Inferences (believable map)

- **Level 0:** portico entrance, foyer/ticket office, cloakroom (ramp), bookshop (2 steps), lift and main stair, courtyard.
- **Level -1:** toilets (lift only).
- **Level 1:** a one-way loop of galleries. Gothic rooms, then a Renaissance wing with the Raphael room as a focal point, then the big Carracci and Reni halls, then Guercino, then the 18th century, ending in the large Aula Gnudi. Add small ramps or stairlifts between sub-levels.
- I found no café and no temporary exhibition room in the sources. Don't invent one; if needed, use the Aula Gnudi or an "exhibition room" labelled generically.

### Gaps

- The official PDF guides (Guida_ITA/ENG) could not be fetched because the domain `pinacotecabologna.beniculturali.it` did not resolve. No authoritative room-by-room floor plan for 2025-2026 was obtained. The physical location of the Gothic rooms (1-8) relative to the lift is unknown.

## B2. Galleria Borghese (Rome)

### Takeaway

There are three public levels:

- **below ground** (semi-basement): ticket office, bookshop, café, toilets, cloakroom and audioguides, all renovated from 2020;
- **ground floor**: sculpture (Bernini, Canova), rooms 1-8 roughly;
- **upper floor**: the Pinacoteca, about 12 rooms; the Caravaggio room is on the ground floor in most guides (uncertain).

The front entrance has an external staircase with a stairlift. A rear entrance on Piazzale Scipione Borghese 5 is step-free to the sculpture floor. The lift is small.

### Cited findings

- Services are below ground: ticket office, bookshop, cafeteria and toilets. The ground floor holds the sculpture collection. The front facade has an external staircase with a stairlift to its left. The rear entrance (Piazzale Scipione Borghese 5) avoids the stairs. The lift is small: visitors transfer to a museum wheelchair to go up to the Pinacoteca. The page variously says "first floor" and "second floor" for the Pinacoteca (conflict). — [Galleria Borghese accessibility](https://galleriaborghese.cultura.gov.it/en/visita/accessibilita/)
- Basement public services (ticketing, bookshop, café, audioguides, cloakroom) were renovated starting February 2020. The cloakroom is mandatory for bags. Bernini's groups are in ground-floor rooms 1-8, Apollo and Daphne in room 3. There are about 12 rooms upstairs. Storage rooms above the Pinacoteca hold 260+ paintings and can be visited by booking. — search synthesis of [cultura.gov.it Galleria Borghese](https://cultura.gov.it/luogo/museo-galleria-borghese), [audiala](https://audiala.com/it/italia/roma/galleria-borghese), [cultura.gov.it press release](https://cultura.gov.it/comunicato/22515) (partly third-party: uncertain on room counts)
- Catalog data already says "an elevator links the ground floor to the picture gallery", and the tour logistics say "free cloakroom on the lower floor", "timed reservation" and "two hours" (`scripts/catalog-data.ts`).

### Inferences

- **Level -1:** services hub. **Level 0:** the Salone (entrance hall) with sculpture rooms around it, including Pauline Borghese (room 1, my knowledge, uncertain), Apollo and Daphne (room 3) and the Rape of Proserpina (room 4, uncertain). **Level 1:** the picture gallery.
- The seed's `gardenEntrance` option fits the real rear entrance. The Caravaggio "Boy with a Basket of Fruit" is commonly shown in the ground-floor Caravaggio room (room 8, uncertain).

### Gaps

- No official room-number list was fetched. The floor of the Caravaggio room was not confirmed by a primary source.

## B3. Museo del Novecento (Milan, Palazzo dell'Arengario)

### Takeaway

The museum is a vertical, one-way route. A **spiral (helical) ramp** in a curved glass shaft rises from the Piazza Duomo entrance to the first collection room. The route then climbs through the Arengario's floors, via lifts, escalators and stairs, up to the glazed Lucio Fontana room overlooking the Duomo. There is a glass bridge to Palazzo Reale. The permanent route was **fully rehung in April 2025**, so older floor-by-floor assignments may be out of date. Also check where _Il Quarto Stato_ hangs: at least one source says it went back to the GAM.

### Cited findings

- The museum was designed by Italo Rota and opened in 2010. Vertical links are lifts, escalators and a helical ramp enclosed by curved glazing. The ramp leads to the first room with _Il Quarto Stato_. — search synthesis of [Il Giorno](https://www.ilgiorno.it/cultura/il-nuovo-museo-del-900-c1e61494) and [D. Colombo guide (UniMi)](https://air.unimi.it/bitstream/2434/667254/1/DColombo_Guida%20Museo%20del%20900_2010.pdf)
- The second floor holds the Futurism gallery with the Mattioli collection (2013 preview). — [Il Foglio 2013](https://ilfoglio.it/attualita/2013/09/04/standard/incatenato-al-tribunale-no-allaccorpamento--109868)
- The permanent route was renewed in April 2025. — [Artribune](https://www.artribune.com/?p=1153787) (search snippet)
- The route culminates in the glazed Fontana room; a glass walkway links to Palazzo Reale; there is a panoramic terrace. One source says _Il Quarto Stato_ "has since returned to the GAM" (uncertain). — [ilturista.info](https://www.ilturista.info/da-vedere/museo-novecento-palazzo-arengario-piazza-duomo-milano/); [nomadotravel](https://www.nomadotravel.app/it/attractions/museo-del-novecento)
- Catalog data says "Elevators serve every floor beside the spiral ramp" (`catalog-data.ts`).

### Inferences

- Believable map:
  - **Level 0:** ticket office, cloakroom and bookshop at the ramp foot.
  - The **spiral ramp** as a continuous walkable slope. This is a good test of the slope limits of the walking and wheelchair profiles; the wheelchair limit is 4.57°, so the ramp may need to be modelled as a lift alternative.
  - **Level 1:** Divisionism and Quarto Stato.
  - **Level 2:** Futurism (Boccioni's _Unique Forms_, _Elasticity_).
  - Upper levels: interwar and post-war art.
  - **Top:** the Fontana room.
- The current position of _Il Quarto Stato_ should be re-verified before claiming it in tour text.

### Gaps

- The official site (museodelnovecento.org/it/visita) returned HTTP 403. No current (2025-2026) floor-by-floor plan was found, and no official accessibility details.

## B4. Museo Archeologico Nazionale di Napoli (MANN, Piazza Museo 19)

### Takeaway

There are four public levels:

- **basement**: Egyptian and epigraphic collections;
- **ground floor**: Farnese sculpture collection (Farnese Hercules and Farnese Bull);
- **mezzanine**: mosaics, including the Alexander Mosaic from the House of the Faun, the Gabinetto Segreto and the coins;
- **first floor**: Salone della Meridiana, Pompeian frescoes and finds, the Villa of the Papyri and the topographical section.

The main staircase (scalone d'onore) leads to the Salone della Meridiana.

### Cited findings

- The basement holds the Egyptian and epigraphic collections. The ground floor holds the Farnese collection (and Campanian collections). The mezzanine holds the Pompeian mosaics (House of the Faun), the Gabinetto Segreto and coins. The first floor holds the Salone della Meridiana, Pompeian collections and the topographical section. — [travel365](https://www.travel365.it/museo-archeologico-napoli-cosa-vedere.htm) (third-party, via search synthesis)
- The first floor's west wing is reached from the scalone d'onore and through 3 doorways from the Salone della Meridiana, the building's axis of symmetry. — [SIGEC ministry catalogue](https://sigecweb.beniculturali.it/sigec/item/print/ICCD14604247)
- The Salone della Meridiana was recently re-arranged, in a display inspired by Maiuri's 1927 one. — [cultura.gov.it MANN](https://cultura.gov.it/luogo/museo-archeologico-nazionale-di-napoli-1)
- Access is from Metro Line 1 "Museo" or Line 2 "Piazza Cavour". The Secret Cabinet admits under-14s only with an adult. — [Wikipedia](https://en.wikipedia.org/wiki/National_Archaeological_Museum,_Naples)
- Catalog data says "Elevators reach every floor; ask at the desk for the step-free route" (`catalog-data.ts`).

### Inferences

- Believable map: four levels (-1, 0, 0.5 mezzanine, 1), with a grand central stair, lifts, and the ticket office, cloakroom and bookshop on the ground floor by the entrance.
- The Alexander Mosaic was under restoration from 2021 and, per press, is back on view in its mezzanine room (uncertain: not verified here).

### Gaps

- No official MANN plan was retrieved; the official site mann-napoli.it was not fetched. The locations of the café, bookshop and lifts are unverified.

## B5. Museo Galileo (Florence, Piazza dei Giudici 1)

### Takeaway

The galleries are on **two floors**:

- **Piano I** ("Il collezionismo mediceo"), rooms I-IX; room VII, "Il nuovo mondo di Galileo", holds the telescopes and the finger relic;
- **Piano II** ("Il collezionismo lorenese"), rooms X-XVIII.

Entrance and services are on the ground floor (not confirmed by a primary source).

### Cited findings

- **Floor I, Medici collections:**

  | Room | Theme                                                                      |
  | ---- | -------------------------------------------------------------------------- |
  | I    | Medici collecting                                                          |
  | II   | Astronomy and time                                                         |
  | III  | Representing the world (mentions Antonio Santucci's great Ptolemaic model) |
  | IV   | Coronelli's globes                                                         |
  | V    | Science of the sea                                                         |
  | VI   | Science of war                                                             |
  | VII  | Galileo's new world                                                        |
  | VIII | Accademia del Cimento                                                      |
  | IX   | After Galileo                                                              |

- **Floor II, Lorraine collections:**

  | Room  | Theme                                                  |
  | ----- | ------------------------------------------------------ |
  | X     | Lorraine collecting                                    |
  | XI    | The spectacle of science                               |
  | XII   | Teaching science: mechanics                            |
  | XIII  | Teaching science: optics, pneumatics, electromagnetism |
  | XIV   | Precision instruments industry                         |
  | XV    | Measuring nature: atmosphere and light                 |
  | XVI   | Measuring nature: electricity and electromagnetism     |
  | XVII  | Chemistry and the public utility of science            |
  | XVIII | Science at home                                        |

  — [Museo Galileo leaflet (IT)](https://www.museogalileo.it/images/pdf/miniguide/depliant_ita.pdf)

- On the leaflet plan, floor I runs I to IX around the building, and floor II runs X to XVIII. — same leaflet (plan diagram)
- The Japanese leaflet counts the floors as 2nd and 3rd, i.e. ground = 1. Treat "Piano I/II" as above the ground floor. — [search synthesis](https://museogalileo.it/images/pdf/miniguide/depliant_gia.pdf)
- Catalog data says "Both exhibition floors are reached by elevator", and the tour says "Galileo's rooms are on the first floor, reached by stairs or elevator" (`catalog-data.ts`).

### Inferences

- Believable map:
  - **Level 0:** entrance, ticket office, cloakroom, bookshop and toilets.
  - **Level 1:** a ring of rooms I-IX, with Galileo's telescope and finger in room VII.
  - **Level 2:** rooms X-XVIII.
  - One stair core and one lift.
- Santucci's armillary sphere is probably in room II or III. The leaflet's room III text names Santucci's model; this is inferred, not confirmed.

### Gaps

- The ground-floor services and lift location were not confirmed from an official page.

## B6. Palazzo Ducale (Venice)

### Takeaway

The public entrance is the **Porta del Frumento**, on the waterfront side (Piazzetta/Molo). The route crosses the courtyard and climbs the **Scala d'Oro** to the two "piani nobili": the Doge's Apartment on the first noble floor, and the institutional chambers on the second. The route goes up and down between floors several times; it is not floor by floor. The café is on the ground floor by the courtyard. The Museum Store is at the end of the visit, in the former Lower Chancellery. The cloakroom is free and mandatory for medium bags.

### Cited findings

- The entrance is at the Porta del Frumento. The cloakroom is free, bulky luggage is not allowed, and medium bags, backpacks and umbrellas must be checked. The Museum Store is at the end of the visit in the ex Lower Chancellery. The café is on the ground floor next to the courtyard. — [Palazzo Ducale visitor information](https://palazzoducale.visitmuve.it/en/visitor-information/)
- The Scala d'Oro leads to the upper floors (piani nobili). The museum itineraries "go up and down crossing the floors several times" rather than following each floor. — search synthesis of the [MUVE Palazzo Ducale guide PDF](https://palazzoducale.visitmuve.it/wp-content/uploads/2016/01/Guida-Ducale-ITA.pdf) and [ilturista](https://www.ilturista.info/da-vedere/palazzo-ducale-venezia-tour-sale-storica-dimora-dogi/)
- A lift exists, but that information comes from a 2009 page. — [disabili.com](https://www.disabili.com/tempo-libero/turismo-accessibile/sp-musei-2009-venducale/) (outdated, uncertain)
- Catalog data: the tour is `wheelchairAccessible: false`, and logistics say "the halls are on the upper floors, reached by stairs; ask the staff for the accessible route" (`catalog-data.ts`).

### Inferences

- From general knowledge, not verified this session (uncertain):
  - The Sala del Maggior Consiglio (Tintoretto's _Paradise_) is on the first noble floor (the loggia floor).
  - The Sala del Collegio and Sala del Senato (Veronese's _Triumph of Venice_ is on the ceiling of the Maggior Consiglio) are on the second noble floor.
  - The armoury is on the upper floor.
  - The prisons are reached across the Bridge of Sighs.
- Believable map:
  - **Level 0:** Porta del Frumento entrance, ticket desk and cloakroom, courtyard, café.
  - **Level 1:** loggia and the Doge's apartment.
  - **Level 2:** institutional halls (Collegio, Senato, Consiglio dei Dieci) and the armoury.
  - Back down to the Maggior Consiglio, then the Bridge of Sighs, the prisons, and the exit through the store.
  - Stairs: the Scala d'Oro plus secondary stairs.

### Gaps

- Floors of the specific halls were not confirmed by a primary source this session. Lift location and current accessibility were not verified.

## B7. Museo Archeologico Nazionale di Reggio Calabria (MArRC, Piazza De Nava 26)

### Takeaway

Palazzo Piacentini has **five levels, named A-E** on the official site. The visit **starts at the top** (protohistory) and goes **down** to the ground floor, **Level D**, where the Riace Bronzes and the Porticello finds are in a climate-controlled room. Entry to that room is timed, through filter rooms. An inner covered square, **Piazza Paolo Orsi**, receives visitors and hosts exhibitions. There is a bookshop, a library and a **terrace over the Strait**.

### Cited findings

- The Bronzes are on the ground floor (Level D), at the end of the route. The new route begins at the top with protohistory and descends. Entry to the Bronzes room is limited and preceded by a stop in filter spaces. The address is Piazza De Nava 26. Opening hours are Tuesday to Sunday 9-20, last entry 19:30. — search synthesis of [MArRC Riace Bronzes](https://museoarcheologicoreggiocalabria.cultura.gov.it/en/?p=14273), [MArRC Level D](https://museoarcheologicoreggiocalabria.cultura.gov.it/en/collections/level-d/) and [cultura.gov.it](https://cultura.gov.it/luogo/marrc-museo-archeologico-nazionale-di-reggio-calabria)
- The building "welcomes visitors into the museum's inner square, named after Paolo Orsi". Services include a bookshop, a library, a restoration workshop and a terrace over the Strait used for events. Levels A-E are listed. — [MArRC museum page](https://museoarcheologicoreggiocalabria.cultura.gov.it/en/museum/)
- Catalog data says "Every floor is step-free and served by elevators" (`catalog-data.ts`).

### Inferences

- Believable map:
  - **Level D (ground):** entrance, Piazza Paolo Orsi, ticket office and services, and the Bronzes room with a filter room in front of it.
  - **Levels A-C** above it: the collections, in descending chronological route order.
  - **Level E:** probably the lowest level, below ground, or the terrace level (uncertain: not confirmed).
  - Lifts and stairs at a central core.
- The catalog's Philosopher's Head (Porticello) and the Bronzes share the Level D room. The Dioscuri of Locri would be on an upper Magna Graecia level (uncertain).

### Gaps

- Contents of levels A, B, C and E, and the floors of the café, toilets and cloakroom, were not retrieved; the "Plan your visit" page was not fetched.
