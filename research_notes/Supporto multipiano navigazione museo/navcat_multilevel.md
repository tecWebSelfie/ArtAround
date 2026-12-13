# navcat 0.4.1 and multi-floor museum routing (walking and wheelchair profiles)

Scope: the installed `navcat` 0.4.1 (`package.json` asks for `^0.4.1`; `npm view navcat versions` shows 0.4.1 is the latest published version). Most findings come from the installed source (`node_modules/navcat/dist/index.js`, `dist/blocks.js`, the `.d.ts` files, `README.md`) and from a synthetic benchmark run against that source.

**Benchmark used throughout.** A script in the session scratchpad, not in the repo: `C:/Users/capri/AppData/Local/Temp/claude/s/087294938575/scratchpad/navbench/bench.mjs` (cited below as "bench"). It builds a 30x40 m building with 3 floors, 4 m floor to floor and 0.3 m slabs, plus:

- perimeter walls, partitions with 1.2 m door gaps, and plinths;
- a straight stair of solid stacked steps between each pair of floors (tread 28 cm), shifted 3 m in x on each floor and sitting under a stairwell opening;
- a 0.3 m dais with an 8 % ramp and a 1:12 ramp;
- elevator off-mesh connections added afterwards.

It runs `generateSoloNavMesh` (or `generateTiledNavMesh`) with exactly the project's `optionsFor()` parameters (`src/lib/pascal/navmesh-options.ts`) on Node with `--max-old-space-size=8192`. Results quoted as "bench" are from that run. The geometry is simplified: real Pascal triangles will differ.

Project files read:

- `src/lib/pascal/navmesh-options.ts`, `navigation.ts`, `nav-geometry.ts`, `utils.ts`;
- `src/lib/live-route.ts`;
- `scripts/seed-demo-museum.ts`;
- `src/collections/Museums.ts` and `src/lib/schemas/navmesh.schema.json`;
- `src/app/[lng]/(frontend)/museum/[id]/edit/mapeditor/MapEditor.tsx`;
- `src/app/[lng]/(frontend)/museum/[id]/navigation/TourNavigation.tsx` and `use-route-guidance.ts`.

## Does generateSoloNavMesh handle overlapping floors with our parameters (1 cm cells, the 255 cap, tiled or solo for 30x40 m x 3 floors)?

### Takeaway

Yes. Recast-style heightfields keep one span per walkable surface in each column, so stacked floors are handled natively.

With `cellHeight = 0.01` the limits that matter are:

- **8191 voxels (81.9 m) of total height**, enough for 3 floors.
- **255 voxels (2.55 m) of clearance stored per compact span**, which still passes the 200-voxel (2 m) `walkableHeight` test.

So floors 4 m apart work, and so does a 2-3 floor stair.

Cost is the real constraint. At 2.5 cm cells a 30x40x3 building took about 10-11 s per profile in the solo preset, with about 1-1.5 GB of heap per generation while the intermediates are alive. Today this runs in the browser (MapEditor) for two profiles.

A tiled build was faster (about 6.7 s) but used the same memory in the stock preset. Memory only drops if you eject the tiled preset and drop each tile's intermediates.

### Cited Findings

- The solo preset runs this pipeline: `markWalkableTriangles` (slope only), `rasterizeTriangles`, `filterLowHangingWalkableObstacles`, `filterLedgeSpans`, `filterWalkableLowHeightSpans`, `buildCompactHeightfield`, `erodeWalkableArea`, `buildDistanceField`, `buildRegions` (watershed), `buildContours`, `buildPolyMesh`, `buildPolyMeshDetail`. It ends in one tile at `tileX = 0, tileY = 0, tileLayer = 0`. — [blocks.js:2085-2221](../../node_modules/navcat/dist/blocks.js)
- Rasterized span heights are clamped to `SPAN_MAX_HEIGHT = 0x1fff` (8191 voxels), measured from the heightfield's min y. At 1 cm that is 81.91 m above the lowest geometry. — [index.js:3538, 3814-3815](../../node_modules/navcat/dist/index.js)
- Compact spans store `y` clamped to 0xffff and clearance `h = min(top - bot, 0xff)`. Neighbour connections need `top - bot >= walkableHeightVoxels` and `|Δy| <= walkableClimbVoxels`. — [index.js:800-850](../../node_modules/navcat/dist/index.js)
  - So clearance is capped at 255 voxels. With `walkableHeightVoxels = 200` there are only 55 voxels of slack, which is fine because climb is at most 17.
  - At 5 mm cells, 2 m is 400 voxels, which can never be reached. This confirms the project comment in `navmesh-options.ts` and explains why those meshes came out empty.
- Before compaction, the heightfield-stage filters use the full ceiling (`span.next.min`, or 0xffff when there is none), not the 255 cap. — [index.js:3884-3966](../../node_modules/navcat/dist/index.js)
- `MAX_LAYERS = NOT_CONNECTED - 1 = 62` spans per column can be linked. Exceeding it only produces a warning. — [index.js:91, 840-853](../../node_modules/navcat/dist/index.js); [common.d.ts](../../node_modules/navcat/dist/src/generate/common.d.ts)
- Bench, 3 floors at 2.5 cm (grid 1200x1600 = 1.92 M columns, 1,300 input triangles):

  | Profile    | Time   | Polygons | JSON size |
  | ---------- | ------ | -------- | --------- |
  | Walking    | 10.9 s | 3,353    | 2.72 MB   |
  | Wheelchair | 9.9 s  | 3,314    | 2.72 MB   |

  `heapUsed` after one generation with its intermediates alive was about 1.5 GB, and about 3.0 GB with both alive. With 2 floors: 6.7 s, about 1.0 GB, 1.8 MB of JSON. — bench

- Bench, tiled preset (`tileSizeVoxels` 256 = 6.4 m): 6.7 s per profile, 4,005 polygons, 3.3 MB of JSON, and the same about 1.5 GB of heap per generation, because the preset returns every tile's intermediates. — bench; [generate-tiled-nav-mesh.d.ts](../../node_modules/navcat/dist/blocks/generators/generate-tiled-nav-mesh.d.ts)
- The heightfield in the bench showed one walkable span per floor in the same column (e.g. `30-31:1 … 430-431:1` = ground floor and floor 1). Walking routes from floor 0 to floors 1 and 2 were complete. — bench (`diag.mjs`)
- The README recommends a single tile "for smaller, static scenes". It suggests tiles for dynamic updates, streaming, parallel generation and "large worlds". — [README.md "Single-Tile vs Tiled"](../../node_modules/navcat/README.md)
- The solo preset uses watershed regions. Its own comment warns that "overlaps may occur if you have narrow spiral corridors (i.e stairs), this make triangulation to fail". Monotone and layer partitioning are left commented out as alternatives. — [blocks.js:2130-2156](../../node_modules/navcat/dist/blocks.js)
- A first bench version put the 1→2 stair directly above the 0→1 stair. The upper stair then sat in the lower stairwell and blocked its headroom, and no route reached floor 1. Geometry that has under 2 m of clearance above a walkable surface correctly removes that surface. — bench; [index.js:3953-3966](../../node_modules/navcat/dist/index.js)

### Inferences

- A solo mesh is functionally correct for 2-3 floors at 2.5 cm. Pain point: client-side memory and time. MapEditor calls `generateMuseumNavMeshesFromSceneRegistry` in the browser, and memory scales with columns × spans.
- Options, in rough order of payoff:
  - Run generation in a Web Worker so the UI does not freeze.
  - Generate per floor.
  - Eject `generateTiledNavMesh` and discard each tile's intermediates.
  - Raise `cellSize` to 5 cm, about 4x fewer columns. This needs checking against door widths and stair treads; see the next section.
- In the bench, a tiled mesh did not change correctness. Its advantages are rebuilding only the tiles that changed and lower peak memory, but only if ejected.
- Floor slab thickness itself does not matter. What matters is the clearance between one floor's top and the next slab's underside (≥ 2 m) and the stairwell opening above stairs.
- Watch for:
  - **Roofs and other flat tops.** A roof, or the top of a tall cabinet with ≥ 2 m clearance above it, becomes walkable. `floodFillNavMesh` from the entrances would prune it (README "Post-Processing").
  - **Switchback stairs**, which can trip the watershed partitioner.

### Gaps

- No benchmark ran in a browser. Chrome/Safari heap limits for the MapEditor tab were not measured.
- No benchmark used real Pascal stair, slab or level geometry. Pascal has `stair*` and `elevator` node kinds, and `nav-geometry.ts` excludes `elevator`. Also unknown: whether exploded or solo level presentation changes the world transforms that `collectNavGeometry` reads (Pascal has a `'stacked' | 'exploded' | 'solo'` presentation in `agent-operations/scene-view.d.ts`).

## Stairs: walkable for walking and not for wheelchair? Real steps or a ramp proxy?

### Takeaway

Real steps work for walking at 2.5 cm cells **only if each riser rounds to ≤ 17 voxels**:

- 16.67 cm risers: the stair worked.
- 17 cm risers: the stair broke, because float rounding turns some risers into 18 voxels.
- 17.5 cm risers: the stair broke.

The wheelchair profile (2 cm climb) correctly rejects any stair. Its 4.57° slope limit also rejects an 8 % ramp (4.574°), while a 7.9 % ramp passes.

Recommendations:

- Model real steps with a small margin: walking `walkableClimbWorld` about 0.20 m, or risers ≤ 16.5 cm.
- Alternatively, use a sloped proxy surface below 35° that is marked as a stair area.
- Set the wheelchair slope to a little above the legal maximum, e.g. 4.6-4.8°, if 8 % ramps must pass.

### Cited Findings

- Rasterization snaps span tops with `Math.ceil(spanMax * inverseCellHeight)`. — [index.js:3814-3815](../../node_modules/navcat/dist/index.js)
  - In the bench, 16.67 cm treads landed at 46/47, 63/64, 80/81, 96/97 voxels, so steps of 16-17 voxels.
  - `Math.ceil(0.17/0.01) = 17`, so `walkableClimbVoxels = 17`.
- A compact connection fails whenever a riser rounds to 18 voxels (`|Δy| <= walkableClimbVoxels`). — [index.js:836](../../node_modules/navcat/dist/index.js)
- `filterLedgeSpans` marks a span unwalkable in two cases. — [index.js:3866-3950](../../node_modules/navcat/dist/index.js)
  - Any neighbour drop is greater than climb.
  - The highest and lowest traversable 4-neighbours differ by more than climb.
  - At 10 cm cells a 28 cm tread is under 3 cells deep, so mid-tread cells see both the tread above and the tread below (+17/-17 = 34 > 17). The bench stair failed at 10 cm cells and worked at 2.5 cm (about 11 cells per tread).
- Bench results, walking profile (climb 17 cm, 35°):

  | Riser    | Stair slope | Floor 0 → floor 1 |
  | -------- | ----------- | ----------------- |
  | 16.67 cm | 30.8°       | Complete          |
  | 17 cm    | 31.3°       | Partial (failed)  |
  | 17.5 cm  | 32.0°       | Partial (failed)  |

  — bench

- Bench, wheelchair profile (climb 2 cm, 4.57°): floor 0 → floor 1 by stairs was always incomplete, as intended. — bench
- `markWalkableTriangles` keeps a triangle when `normal.y > cos(walkableSlopeAngle)`. 8 % = atan(0.08) = 4.574° > 4.57°. In the bench, the 8 % dais ramp was not reachable by wheelchair, while the 7.9 % ramp was. 1:12 (8.33 %, 4.76°) is also rejected. — [index.js:4716-4729](../../node_modules/navcat/dist/index.js); bench
- For solid steps, only the slope of the tread triangles is tested (flat treads are walkable). Riser faces are vertical and are bridged by the climb rule. — [index.js:4716-4729, 3848-3862](../../node_modules/navcat/dist/index.js)
- Stair polygons carry the stair's height: `findNearestPoly` along the stair centreline returned y = 0.43, 1.01, 1.67, … 3.84. — bench `diag2.mjs`

### Inferences

- Walking profile with real steps:
  - Set climb about 2-3 cm above the tallest riser in the model.
  - Never set it exactly equal to the riser height, because of the ceil rounding and float error in `climb / cellHeight`.
  - Keep cells ≤ about 1/4 of the tread depth.
- A sloped ramp proxy is more robust: one walkable slope triangle strip, under 35°, that ignores rounding. It also makes the path height smoother for the 3D avatar.
  - It loses the step realism in the mesh. The rendered stair stays as it is, because the proxy would only be fed to navcat.
  - It must still be blocked for the wheelchair. That happens automatically if its slope is above 4.57°.
- A wheelchair slope of exactly 4.57° is fragile around the 8 % legal limit (Italian DM 236/89). A small margin (4.6-4.8°) avoids rejecting compliant ramps.

### Gaps

- Not tested: spiral stairs, landings, or Pascal's actual stair mesh (riser and tread dimensions from `stair-defaults`).

## Off-mesh connections: API, path results, serialization and the Payload round trip

### Takeaway

How elevators fit in:

- **API.** Elevators (and optionally stairs) can be `addOffMeshConnection({ start, end, radius, direction, flags, area })` links between per-floor landing points.
- **Path results.** They appear in `findPath`/`findStraightPath` results as a point flagged `StraightPathPointFlags.OFFMESH` (with `nodeType` `NodeType.OFFMESH`), followed by the landing point.
- **Storage.** They are plain JSON inside the `NavMesh` object, so they survive `JSON.stringify`/`JSON.parse`. The project's `navMesh` JSON schema already declares the off-mesh fields.
- **Constraint.** The connection attaches to polygons that exist when it is added. It must therefore be added after generation, to each profile's mesh, and before saving.

### Cited Findings

- Off-mesh params, from the type: `start`, `end` (Vec3), `radius`, `direction` (`START_TO_END = 0 | BIDIRECTIONAL = 1`), `flags`, `area`. `addOffMeshConnection` returns an id. Related functions: `removeOffMeshConnection(navMesh, id)`, `isOffMeshConnectionConnected(navMesh, id)`, `reconnectOffMeshConnection`. — [nav-mesh.d.ts:111-137](../../node_modules/navcat/dist/src/query/nav-mesh.d.ts); [README "Off-Mesh Connections"](../../node_modules/navcat/README.md)
- Connecting calls `findNearestPoly` at each endpoint. — [index.js:8086-8124](../../node_modules/navcat/dist/index.js)
  - Half extents are a cube `[radius, radius, radius]` and the filter is `DEFAULT_QUERY_FILTER`. With radius 0.5, an endpoint at floor height cannot attach to another floor 4 m away.
  - It creates an OFFMESH node (with the connection's `area` and `flags`) and links: start poly → node (edge 0) → end poly (edge 1), plus the reverse pair when bidirectional.
  - Attachment info goes to `navMesh.offMeshConnectionAttachments[id] = { offMeshNode, startPolyNode, endPolyNode }`.
- `isOffMeshConnectionConnected` checks that both attached poly refs are still valid. The internal `updateOffMeshConnections` reconnects disconnected connections. — [index.js:8178-8195, 8381-8389](../../node_modules/navcat/dist/index.js)
- `NavMesh` contains `offMeshConnections`, `offMeshConnectionAttachments`, `nodes`, `links`, `tiles`, index pools and counters, all plain objects and arrays. The README states "the navigation mesh is a normal JSON-serializable object … `JSON.stringify(navMesh)` and `JSON.parse`". — [nav-mesh.d.ts:4-37](../../node_modules/navcat/dist/src/query/nav-mesh.d.ts); [README "Saving and Loading NavMeshes"](../../node_modules/navcat/README.md)
- Project storage:
  - `Museums.navMesh` and `navMeshWheelchair` are Payload `type: 'json'` fields validated by `src/lib/schemas/navmesh.schema.json`. That schema lists `offMeshConnectionAttachments`, `offMeshConnectionIndexPool`, `offMeshConnectionSequenceCounter` and `offMeshConnections` (schema lines 130-219, required at 636-637). — [Museums.ts:651-671](../../src/collections/Museums.ts); [navmesh.schema.json](../../src/lib/schemas/navmesh.schema.json)
  - MapEditor passes the navcat object straight into the save (`navMesh: navMeshes?.pedestrian ?? createNavMesh()`). — [MapEditor.tsx:93-107](<../../src/app/[lng]/(frontend)/museum/[id]/edit/mapeditor/MapEditor.tsx>)
  - The seed passes `generateSoloNavMesh(...).navMesh` directly. — [seed-demo-museum.ts:474-511](../../scripts/seed-demo-museum.ts)
  - Pages read `museum.navMesh` / `museum.navMeshWheelchair` back as `NavMesh` with no conversion. — [TourNavigation.tsx:148-153](<../../src/app/[lng]/(frontend)/museum/[id]/navigation/TourNavigation.tsx>)
- Bench round trip: after adding bidirectional elevator connections (flags 4, area 5) and running `JSON.parse(JSON.stringify(wheelchairMesh))`, everything still worked. — bench
  - `isOffMeshConnectionConnected(rt, 0)` was `true`.
  - The wheelchair route floor 0 → floor 2 was complete, with 2 OFFMESH points and end y = 8.01.
- In `findStraightPath`, off-mesh links are not string-pulled. The connection's start (entry side) is appended with `StraightPathPointFlags.OFFMESH = 2` and `NodeType.OFFMESH`, then its end with type POLY, and the funnel restarts from the end. Direction comes from the link edge (0 = entering from start). — [index.js:10119-10200, 9940-9945](../../node_modules/navcat/dist/index.js)
- `FindPathResultFlags` covers `SUCCESS`, `COMPLETE_PATH`, `PARTIAL_PATH`, … with no off-mesh flag. Off-mesh segments are identified per point (`point.flags & StraightPathPointFlags.OFFMESH` or `point.type === NodeType.OFFMESH`, plus `nodeRef`). — [find-path.d.ts:7-16](../../node_modules/navcat/dist/src/query/find-path.d.ts); [find-straight-path.d.ts:8-12](../../node_modules/navcat/dist/src/query/find-straight-path.d.ts)
- Off-mesh traversal cost: the portal points of a poly↔offmesh step are the connection's endpoints. With the default `getCost` (3D `vec3.distance`), an elevator ride costs its vertical length (4 m per floor). — [index.js:8545-8563, 8399-8412](../../node_modules/navcat/dist/index.js)
- Solo preset quirk: polygons with `area === 0` (WALKABLE) get `flags = 1`; any other area keeps `flags = 0`. `DEFAULT_QUERY_FILTER.passFilter` requires `(flags & includeFlags) !== 0`. — [blocks.js:2165-2172](../../node_modules/navcat/dist/blocks.js); [index.js:8399-8412](../../node_modules/navcat/dist/index.js)

### Inferences

- **Elevators.** Do not feed the cab to navcat (`nav-geometry.ts` already excludes `elevator` nodes). For each floor pair, add one connection from the landing in front of the doors on floor N to the landing on floor N+1. Alternatively, chain floors to reach N+2.
  - `radius` should be about 0.5 m, under half the floor spacing, so endpoints cannot snap to the wrong floor.
  - Use `BIDIRECTIONAL` and a distinct `flags` bit (e.g. ELEVATOR = 4) and `area`.
  - Add them to both meshes; for walking they are optional.
- Because attachments use `DEFAULT_QUERY_FILTER`, any custom-area polygon left with flags 0 (see above) cannot receive an off-mesh endpoint.
- Re-adding a connection after a regeneration is needed: node refs change, and the connection params are stored inside the mesh, so they are lost when the mesh is replaced. Keep the elevator/stair definitions in the Pascal map (the elevator node) and re-add them on every save.
- Size: in the bench the JSON was about 2.7 MB per profile for 3 floors. Two profiles plus the map in one MongoDB document must stay under the 16 MB BSON document limit (a general MongoDB fact, not verified here). Real Pascal geometry will likely give larger meshes.

### Gaps

- Not checked: whether Payload's JSON-schema validation or MongoDB key handling changes numeric-string keys of `Record<string, …>` (e.g. `offMeshConnections["0"]`). An in-memory JSON round trip was verified, a database round trip was not.

## One mesh with area types and flags for both profiles vs two meshes

### Takeaway

A query filter can exclude areas and flags (STAIRS, ELEVATOR, narrow passage, steep ramp) at query time. It cannot change what was baked in at voxelization: agent radius erosion, climb and slope. So one mesh for both profiles requires ejecting the preset and marking:

- clearance areas with `erodeAndMarkWalkableAreas`;
- steep and stair surfaces through per-triangle or per-volume area ids (`markConvexPolyArea`, `markBoxArea`, …);
- small steps (curbs or thresholds over 2 cm) somehow, which have no direct API.

The current two-mesh approach is simpler and exact. Its costs are double generation time and memory, and double storage.

### Cited Findings

- `QueryFilter` = `{ passFilter(nodeRef, navMesh), getCost(pa, pb, navMesh, prevRef, curRef, nextRef) }`. `DEFAULT_QUERY_FILTER` adds `includeFlags`/`excludeFlags` (0xffffffff / 0) and a 3D distance cost. `createDefaultQueryFilter()` gives a mutable copy. — [README "Custom Query Filters"](../../node_modules/navcat/README.md); [index.js:8391-8412](../../node_modules/navcat/dist/index.js)
- Bench: on the walking mesh with elevator flags 4, a filter with `excludeFlags = 4` forced the stair route (complete, 63.2 m in 3D) instead of the elevator (51.9 m). Off-mesh nodes pass through `passFilter` like polygons. — bench
- Agent-size areas: `erodeAndMarkWalkableAreas(baseWalkableRadiusVoxels, [{ areaId, walkableRadiusVoxels }], chf)` erodes by the smallest radius and gives restricted area ids to spans that are too narrow for larger radii. Notes from its doc comment:
  - Use a smaller `cellSize` and avoid 1-2 voxel thresholds.
  - Monotone regions may work better.
  - "Configure query filters so large agents exclude the narrow/restricted area IDs".

  — [compact-heightfield.d.ts:62-82](../../node_modules/navcat/dist/src/generate/compact-heightfield.d.ts)

- Area-marking helpers: `markBoxArea`, `markRotatedBoxArea`, `markConvexPolyArea(verts, minY, maxY, areaId, chf)`, `markCylinderArea`, `medianFilterWalkableArea`. — [compact-heightfield.d.ts:86-109](../../node_modules/navcat/dist/src/generate/compact-heightfield.d.ts)
- The solo preset marks areas only by one slope threshold (`markWalkableTriangles`) and maps area 0 → flags 1 (others → 0). Using areas therefore means copying ("ejecting") the preset, which the README explicitly invites. — [blocks.js:2091-2172](../../node_modules/navcat/dist/blocks.js); [README "Generation Presets"](../../node_modules/navcat/README.md)
- The README points to the "Area Filters", "Area Costs" and "Multiple Agent Sizes" examples on navcat.dev. Their source was not retrieved (DeepWiki could not show them either). — [README](../../node_modules/navcat/README.md)

### Inferences

- Single-mesh approach. Generate with walking climb and slope.
  - Tag clearance between 25 cm and 35 cm as NARROW.
  - Tag triangles steeper than 4.57° as STEEP (compute per-triangle area ids yourself instead of `markWalkableTriangles`).
  - Tag stair volumes as STAIRS (`markConvexPolyArea` from Pascal stair footprints).
  - Set flags for these areas explicitly.
  - The wheelchair filter excludes NARROW|STEEP|STAIRS.
  - What remains is any step over 2 cm and up to 17 cm that is not a stair (thresholds, dais edges). The walking mesh bridges these and nothing marks them, so wheelchair routes could cross a step. Two meshes avoid this.
- Pros of a single mesh:
  - One generation, half the storage.
  - Consistent node refs between profiles.
  - Route-length comparisons on the same graph.
  - Elevator or stair preferences become costs, e.g. "avoid stairs" for walking with reduced mobility.
- Cons of a single mesh:
  - An ejected custom pipeline to maintain.
  - Polygons split at area boundaries, so more polygons.
  - The unmarked-step gap above.
- A hybrid is possible: keep two meshes and still put flags on off-mesh connections, e.g. to let walking visitors opt out of elevators.

### Gaps

- The bench did not test whether `erodeAndMarkWalkableAreas` at 2.5 cm gives clean NARROW regions in doorways.

## Snapping, pathCorridor and moveAlongSurface with vertical ambiguity and off-mesh links

### Takeaway

- **Snapping.** `findNearestPoly` prefers a polygon directly above or below the point and within `walkableClimb`. With the query centre at the current floor's height and a y half-extent under half the floor spacing, it snaps to the right floor. With equal distance to two floors, the first one found wins.
- **Off-mesh links.** `moveAlongSurface`, and so `pathCorridor.movePosition`, never crosses an off-mesh link. It only moves in plan and returns `success` even when the target is on another floor. `pathCorridor.findCorners` stops at the first OFFMESH corner. `pathCorridor.moveOverOffMeshConnection` (or the crowd's OFFMESH state) is the API for crossing.
- **Project bug risk.** `live-route.ts` checks "same way" in plan only, so it would accept a corridor that stayed on the floor below.

### Cited Findings

- `findNearestPoly`: queries polygons in the AABB `center ± halfExtents`. For a candidate where `isOverPoly`, distance is `max(0, |dy| - tile.walkableClimb)²`, otherwise it is the squared 3D distance. The smallest wins, strictly-less, so on ties the first one found wins. — [index.js:7645-7688](../../node_modules/navcat/dist/index.js)
- Bench snapping at (10, y, 20), floors at 0/4/8, with the project's `SNAP_EXTENTS = [4, 2, 4]`. — bench

  | Query y | y half-extent | Snapped to                           |
  | ------- | ------------- | ------------------------------------ |
  | 0       | 2             | 0.01                                 |
  | 4       | 2             | 4.01                                 |
  | 2       | 2             | 0.01 (equidistant: first found wins) |
  | 2       | 4.5           | 0.01 (equidistant: first found wins) |
  | 3       | 4.5           | 4.01                                 |

- `moveAlongSurface` skips neighbours of type OFFMESH ("skip off-mesh connections"); the same holds in `raycast`. — [index.js:10828-10840, 9500-9512](../../node_modules/navcat/dist/index.js)
- `pathCorridor.movePosition` = `moveAlongSurface` from `path[0]`, then `mergeStartMoved`. It returns the success of that move, not whether the target was reached. — [blocks.js:804-814](../../node_modules/navcat/dist/blocks.js)
- Bench: `movePosition` towards (27, 4, 20) on floor 1, from a floor-0 corridor, returned `true` and left the corridor at (27.00, 0.01, 20.00). That is the same plan position, one floor down. — bench
- Project: `followRoute` treats the move as valid when `movePosition(...)` succeeds and `Math.hypot(Δx, Δz) <= CORRIDOR_SLACK` (0.05 m), which ignores y. `snapToNavMesh` uses `[x, floor, z]` with `SNAP_EXTENTS = [4, 2, 4]`. — [live-route.ts:37, 51, 62-71, 119-134](../../src/lib/live-route.ts)
- `pathCorridor.findCorners` cuts the corner list right after the first `NodeType.OFFMESH` corner. Bench: 3 corners ending in the elevator's OFFMESH point. — [blocks.js:816-847](../../node_modules/navcat/dist/blocks.js); bench
- `pathCorridor.moveOverOffMeshConnection(corridor, offMeshNodeRef, navMesh)` trims the path past the off-mesh node and sets `corridor.position` to the far endpoint. It returns `{ startPosition, endPosition, endNodeRef, prevNodeRef, offMeshNodeRef }`. Bench: end (27.01, 4, 20), with 38 nodes left. — [blocks.js:874-915](../../node_modules/navcat/dist/blocks.js); bench
- Crowd API for agents near an off-mesh corner: — [blocks.js:1606-1665, 1929-1945](../../node_modules/navcat/dist/blocks.js); [crowd.d.ts:59-63, 141, 226](../../node_modules/navcat/dist/blocks/agents/crowd.d.ts)
  - When an agent's last corner is OFFMESH and within a trigger radius, the crowd calls `moveOverOffMeshConnection` and sets `AgentState.OFFMESH`.
  - It fills `offMeshAnimation` and auto-traverses in 0.5 s unless `autoTraverseOffMeshConnections: false`.
  - In that case the caller must call `completeOffMeshConnection(crowd, agentId)`.
- Other corridor helpers exist: `corridorIsValid`, `fixPathStart`, `optimizePathVisibility`, `optimizePathTopology`. — [path-corridor.d.ts](../../node_modules/navcat/dist/blocks/agents/path-corridor.d.ts)

### Inferences

- **Floor selection.** GPS gives only plan coordinates, so the floor must come from app state: QR "I'm here", the floor the route says the visitor is on, or the pin's y.
  - Keep `findNearestPoly` centred at that floor's height with a y half-extent under half the floor spacing (e.g. ≤ 1.5-1.9 m for 4 m floors). The current 2 m is the tie limit.
  - Near a stairwell, a stair polygon can win at mid-height. That is acceptable, since a visitor on the stair is there.
- **Guidance across floors** (inference):
  - Add a y check to the "same way" test (e.g. `|corridor.position[1] - live[1]| <= climb`).
  - When the next corner is OFFMESH and the visitor confirms arrival on the new floor (elevator, or the top of the stairs if those are links), call `moveOverOffMeshConnection` and continue the corridor from `endPosition`. Otherwise re-plan from the live position on the new floor.
  - The directions UI can say "take the elevator to floor N" when it meets a point with the OFFMESH flag.
- If stairs stay as normal navmesh (not links), the corridor follows them like any polygon. `moveAlongSurface` handles height through `getPolyHeight`.

### Gaps

- Not checked: whether `moveAlongSurface` handles mid-stair positions well with large GPS jumps (it is "optimized for small delta movement").

## Path length across floors (nearest service by route length)

### Takeaway

Length should be summed in 3D over the straight-path points, or computed with a custom filter cost that also weights elevators by wait or ride time. The project's `routeLength` sums plan (x/z) distance only. That under-counts stairs (about 4-8 %) and counts an elevator ride as almost 0.

`findPath` does not return the total cost. Compute it from `result.path` points, splitting at OFFMESH points to add an elevator time penalty. Alternatively read the end search node's cost from `nodePath.nodes` (an inference about internals).

### Cited Findings

- `routeLength` in the seed adds `Math.hypot(b[0] - a[0], b[2] - a[2])` per straight-path segment, which is plan only. — [seed-demo-museum.ts:108-122](../../scripts/seed-demo-museum.ts)
- Bench, 3D vs plan lengths of the same paths:

  | Route                                     | 3D     | Plan                             |
  | ----------------------------------------- | ------ | -------------------------------- |
  | Walking, floor 0 → floor 2 by stairs      | 63.2 m | 61.0 m                           |
  | Walking, floor 0 → floor 1                | 49.4 m | 48.3 m                           |
  | Wheelchair, floor 0 → floor 2 by elevator | 52.0 m | 44.0 m (2 × 4 m of ride missing) |

  — bench

- The default cost is the 3D `vec3.distance(pa, pb)` between portal points, so the A* search already ranks routes by 3D length. Off-mesh hops cost their endpoint distance. — [index.js:8399-8412, 8545-8563](../../node_modules/navcat/dist/index.js)
- `FindPathResult` exposes `path`, `nodePath` (`{ path, nodes: SearchNodePool, openList }`), `startPosition` and `endPosition`, with no total-cost field. — [find-path.d.ts:17-38](../../node_modules/navcat/dist/src/query/find-path.d.ts); [nav-mesh-search.d.ts:51-62](../../node_modules/navcat/dist/src/query/nav-mesh-search.d.ts)
- `getCost` receives `curRef`, so a custom filter can add a fixed penalty when `getNodeRefType(curRef) === NodeType.OFFMESH`, e.g. about 30-60 s of elevator wait converted to metres. — [README "Custom Query Filters"](../../node_modules/navcat/README.md); [index.js exports `getNodeRefType`](../../node_modules/navcat/dist/index.js)

### Inferences

- For "nearest service" (toilets, café, exit): run `findPath` to each candidate with the profile's mesh and filter. Rank by 3D length of `path` plus an elevator penalty per OFFMESH point, and keep only results with `COMPLETE_PATH`.
- For many candidates, one Dijkstra from the visitor's polygon would be cheaper. navcat exposes the graph for custom searches (README "Custom Pathfinding Algorithms", "Flow Field" example) or `floodFillNavMesh`, but the bench did not test this.
- Keep a single cost model for search and display. If the filter penalises elevators, the displayed "metres" should still be geometric length, and a time estimate should add the elevator penalty.

### Gaps

- Not verified: reading the accumulated A* cost from `nodePath.nodes` (field names of `SearchNode` were not inspected).
