# Pascal multi-level API (@pascal-app/* 1.1.6, as installed)

Scope: `@pascal-app/core`, `nodes`, `viewer` all at version 1.1.6 (`package.json` pins `^1.1.6`; each package's own `package.json` says `"version": "1.1.6"`, repo `github.com/pascalorg/editor`). `@pascal-app/editor` 1.1.6 is installed and patched (`patches/@pascal-app__editor@1.1.6.patch`) but was not needed here: everything multi-level lives in core/nodes/viewer. All sources are the installed `dist` files. Path prefix used below: `NM = C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app`. Line numbers come from the installed dist JS. DeepWiki was not used: the installed code answered every question, and upstream `main` may differ from 1.1.6.

## LevelNode: elevation, child positioning, `level` index, base-Y helpers

### Takeaway

A level's world floor Y is computed, never stored. Levels are sorted per building by the `level` ordinal. Each one's `baseY` is the running sum of the lower levels' `height` (default 2.5 m) plus its own `baseElevation` offset. Children are level-local (the viewer moves only the level group's `position.y`). `getLevelElevations(nodes)` from `@pascal-app/core` is the exported helper that returns `{baseY, height, buildingId, ordinal}` per level.

### Cited Findings

- Schema fields: `id` (`level_${string}`), `children` (a free string array; the registry decides valid child kinds), `level: number` default 0, `baseElevation: number` default 0 ("Additive Y offset in meters applied above this level's computed stack position"), and `height?: number` (floor-to-floor; no zod default on purpose, so an absent height marks legacy data) — [NM/core/dist/schema/nodes/level.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/level.js)
- `getStoredLevelHeight(level)` returns `level.height ?? DEFAULT_LEVEL_HEIGHT` (2.5) — [core/dist/services/storey.js L23-25](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/storey.js); `DEFAULT_LEVEL_HEIGHT = 2.5` — [core/dist/services/level-height.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/level-height.d.ts)
- How the stack is computed: `getAuthoredLevelElevations` sorts every level by `level.level` (the ordinal) and keeps one running Y per building: `baseY = cumulative(building) + baseElevation`, then `cumulative = baseY + height` — [core/dist/services/storey.js L65-95](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/storey.js). `getLevelElevations` wraps it and adds a lift only when a slab has `plateRole: 'base'` (L51-64).
- Exported from the core root (`services/index.d.ts` L16): `getLevelElevations`, `getLevelAbove`, `getLevelBelow`, `findLevelAboveId`, `findLevelBelowId`, `getLevelFloorToFloorHeight`, `getStoredLevelHeight`, `levelFloorWorldY`, `isLevelBelowGrade`, `EXPLODED_GAP` (=5) — [core/dist/services/index.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/index.d.ts). `levelPlaneWorldY` (stack base plus the building's site height; slab tops are this plus `slab.elevation`) is declared in storey.d.ts but is not in that export list — [core/dist/services/storey.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/storey.d.ts)
- Coordinates: "levels stack in Y only (`LevelNode` carries no XZ transform and the viewer's LevelSystem writes only `position.y`), so a level-local `[x, z]` is valid in every level of the stack unchanged" — [core/dist/services/storey.d.ts (getCoveringSlabUndersideAt doc)](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/storey.d.ts)
- The viewer's `LevelSystem` sets each level Object3D's `position.y` to `baseY + (levelMode === 'exploded' ? level.level * EXPLODED_GAP : 0)`, lerped each frame — [viewer/dist/systems/level/level-system.js L19-63](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/systems/level/level-system.js). `getLevelPresentationY(levelId, nodes, levelMode)` gives the same value analytically — [viewer/dist/systems/level/level-utils.js L24-29](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/systems/level/level-utils.js)
- Uses of the `level` ordinal: stack order, the exploded gap, the "above/below" checks for stair openings (`shouldApplyStairToSlab` compares `level` numbers), elevator service ranges (building levels sorted by `level`), and the order in `FloorplanPreview`'s level list — [core/dist/systems/stair/stair-opening-sync.js L236-268](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-opening-sync.js); [core/dist/systems/elevator/elevator-service.js L3-18](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/elevator/elevator-service.js); [viewer/dist/ui/floorplan/floorplan-preview.js L191-193](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.js)
- `BuildingNode.children` accepts only `level_`, `elevator_` and `unit_` ids. `groundLevelId` (optional) marks the level at grade — [core/dist/schema/nodes/building.js L7-22](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/building.js)
- The building is resolved from the level's `parentId` when it points at a building, otherwise from the building whose `children` lists the level (legacy) — [core/dist/services/storey.js ~L26-35 (comment "explicit `parentId` pointing at a building wins")](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/services/storey.js)
- Slab `elevation` (default 0.05) is the walking surface in metres above the level plane — [core/dist/schema/nodes/slab.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/slab.js)

### Inferences

- For a museum with three floors, write `level: 0/1/2` and `height` (for example 4.5) on each level, all with `parentId: building_…` and all listed in `building.children`. Then floor 1's baseY is height(0) and floor 2's is height(0)+height(1). Our app's markers and avatars need world Y = `getLevelElevations(nodes).get(levelId).baseY` (+ slab elevation), plus `EXPLODED_GAP * level` only if exploded mode is used.
- Gaps in the ordinals (0, 2, 5) still stack in order, because only sorting matters. The exploded gap would scale with the raw ordinal, though, so contiguous ordinals are safer.

### Gaps

- I did not trace `levelConstructionDisplacements` (the extra lift when a `plateRole:'base'` slab exists). Our seed creates no such slabs, so it probably doesn't apply.

## StairNode (with StairSegmentNode and floor openings)

### Takeaway

A stair is a child of the **lower** level, with `position` in level-local coordinates. A straight stair's geometry comes from its ordered `stair-segment` children (`sseg_…` ids). `fromLevelId`/`toLevelId` set the rise and which slabs get cut. The upper slab is cut only when `slabOpeningMode: 'destination'`; the viewer's `StairOpeningSystem` does the cutting at runtime, writing `floor-opening` nodes and slab holes into the scene store. The stair's plan symbol appears on both the lower level and `toLevelId`.

### Cited Findings

- StairNode fields (id `stair_…`): `position [x,y,z]`, `rotation` (rad, Y), `stairType` ('straight'|'curved'|'spiral', default 'straight'), `fromLevelId`/`toLevelId` (nullable, default null), `deckSlabId?`, `slabOpeningMode` ('none'|'destination', default **'none'**), `openingOffset` (0), `width` (1.0), `totalRise?`, `designTargets?`, `uniformRisers?`, `stepCount` (10), `thickness` (0.25), `fillToFloor` (true), `innerRadius`/`sweepAngle` (curved/spiral), `topLandingMode`, `railingMode` ('none'|'left'|'right'|'both', default 'none'), `railingHeight` (0.92), `railingStyle?`, `handrail?`, `children: sseg ids` — [core/dist/schema/nodes/stair.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/stair.js)
- StairSegmentNode: id prefix **`sseg_`**, type `'stair-segment'`, `segmentType` ('stair'|'landing'), `width` (1.0), `length` (horizontal run, 3.0), `height` (rise, 2.5; 0 for landings), `stepCount` (10), `attachmentSide` ('front'|'left'|'right'), `fillToFloor`, `thickness`, `winder?`. "Multiple segments chain together to form complex staircase shapes (L-shape, U-shape)" — [core/dist/schema/nodes/stair-segment.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/stair-segment.js)
- Segment placement is computed, not authored: `computeSegmentTransforms` chains each flight onto the end of the previous one, and `attachmentSide` turns the chain ±90°. Positions are in the stair's local frame. Rotation convention: positive angle turns local +Z toward +X — [core/dist/systems/stair/stair-footprint.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-footprint.d.ts)
- Riser and tread: there is no explicit riser field. Riser = segment `height / stepCount` and going = `length / stepCount` (inferred from the fields; the arc layout returns `riserHeight`/`going` explicitly in [stair-layout.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-layout.d.ts)). `designTargets` holds riser/going/headroom preferences.
- Rise resolution: `totalRise` wins when set. With a `deckSlabId`, the rise follows that deck. Otherwise the rise runs to `toLevelId` if it is above the source level in the same building, else to the next level up, else the floor-to-floor height — [core/dist/systems/stair/stair-rise-query.js L18-58](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-rise-query.js). "Straight-stair geometry derives from per-segment heights … level-height and deck-elevation changes must write through to the flight segments" (`syncStairRises`) — [stair-rise-query.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-rise-query.d.ts)
- Level resolution: `fromLevelId ?? parent level ?? level below toLevelId`. `toLevelId` is used only if it differs from `from` and shares its building, otherwise the next level up (by `level`) — [core/dist/systems/stair/stair-opening-sync.js L84-147](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-opening-sync.js)
- Which surfaces get cut: slabs on levels with `from < level <= to`, and ceilings on levels with `from <= level < to`. So a stair spanning 0→2 also cuts level 1's slab. Opening polygons are computed only when `slabOpeningMode === 'destination'` — [stair-opening-sync.js L192-200, L236-268](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-opening-sync.js); [core/dist/systems/owned-floor-openings.js L213](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/owned-floor-openings.js)
- The openings are created at runtime by `StairOpeningSystem`, which calls `planOwnedFloorOpenings`, `syncStairRises` and `syncAutoStairOpenings` and writes into `useScene` with history paused — [core/dist/systems/stair/stair-opening-system.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-opening-system.js). The read-only `<Viewer>` mounts it: `_jsx(StairOpeningSystem, {})` — [viewer/dist/components/viewer/index.js L491](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/components/viewer/index.js)
- `FloorOpeningNode` (`floor-opening_…`, level child): `polygon`, `source` ('manual' default; owned ones use 'stair'/'elevator'), `ownerId`, `surfaceId`, `drawnOn` ('floor'|'ceiling'), `cutsPrimary`, `cutsAdjacent`. "Floor openings cut the floor and ceiling below; ceiling openings cut the ceiling and floor above." Owned-opening ids are hashes: `floor-opening_<hash>` — [core/dist/schema/nodes/floor-opening.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/floor-opening.js); [owned-floor-openings.js L36-40](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/owned-floor-openings.js)
- Pascal's own programmatic recipe (`create_stair` agent operation): `StairNode.parse({ parentId: from.id, position: [x, 0, z], rotation, stairType: 'straight', uniformRisers: true, fromLevelId: from.id, toLevelId: upper.id, slabOpeningMode: 'destination', openingOffset, width, railingMode, children: [] })`, then `planStairPreset(draft, nodes, { layout, turn, width, stepCount, runLength, lowerStepCount })` builds the segments, which are created with `parentId: stair.id` — [core/dist/agent-operations/create-stair.js L121-160](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/create-stair.js). `planStairPreset` (layout 'straight'|'l'|'u') and `computeSegmentTransforms` are exported from the core root — [core/dist/index.d.ts L160-169](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/index.d.ts). `createStair` / `AGENT_OPERATIONS.create_stair` are exported from `@pascal-app/core/agent-operations`, together with `applySceneChanges` — [core/package.json exports](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/package.json); [agent-operations/index.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/index.d.ts)
- Floor plan: "A stair that climbs to an upper floor shows on that floor's plan too": `floorplanLinkedLevelIds: node => node.toLevelId && node.toLevelId !== node.parentId ? [node.toLevelId] : []` — [nodes/dist/stair/definition.render.js L64-65](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/stair/definition.render.js)
- Stair, stair-segment, slab, block and elevator all have `category: 'structure'` — [nodes/dist/*/definition.render.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/stair/definition.render.js)

Minimal JSON (straight flight from level 0 to level 1, 3.8 m floor-to-floor, 22 risers of about 0.173 m, going 0.30 m; **inferred from the schemas, not run**):

```json
"level_g": { "type":"level","id":"level_g","parentId":"building_m","level":0,"height":3.8,"children":["slab_g","stair_main"] },
"level_1": { "type":"level","id":"level_1","parentId":"building_m","level":1,"height":3.8,"children":["slab_1"] },
"stair_main": { "type":"stair","id":"stair_main","parentId":"level_g","position":[10,0,4],"rotation":0,
  "stairType":"straight","fromLevelId":"level_g","toLevelId":"level_1","slabOpeningMode":"destination",
  "width":1.4,"uniformRisers":true,"railingMode":"both","children":["sseg_main_1"] },
"sseg_main_1": { "type":"stair-segment","id":"sseg_main_1","parentId":"stair_main","segmentType":"stair",
  "width":1.4,"length":6.6,"height":3.8,"stepCount":22,"attachmentSide":"front" }
```

Pass each object through its schema's `.parse()` for defaults, as the seed does. Generating the segments with `planStairPreset(draft, nodesWithDraft, { layout:'u', turn:'left', width:1.4 })` is safer than writing them by hand.

### Inferences

- With `slabOpeningMode` left at its default `'none'`, the upper slab stays solid over the stair: the visitor walks into a ceiling (and in walkthrough, into a slab collider). Always set `'destination'`, or cut a `floor-opening` by hand.
- Openings appear only after the viewer's systems run on the client, and they are written into the client store, not the DB. Server-side code (for example a navmesh builder in the seed) sees uncut slabs unless it calls `planOwnedFloorOpenings` / `applySceneChanges` itself, or runs `createStair` through `applySceneChanges`, which materializes the owned openings as `create_stair` does.
- `position[1]` should be 0. The base is lifted onto the slab under the stair (`stairBaseElevation`, `supportSlabId`).

### Gaps

- I did not verify the exact local axis the flight climbs along (computeSegmentTransforms internals). Check it visually or read `stair-footprint.js` before placing stairs against walls.
- I did not verify whether `slabOpeningMode:'destination'` also cuts the lower level's ceiling when no ceiling node exists (likely moot: our maps have no ceilings).

## ElevatorNode

### Takeaway

An elevator is a **building** child (not a level child), placed at a building-local `position` (shaft centre). It serves every level of its building whose ordinal lies between `fromLevelId` and `toLevelId` inclusive (the legacy `servedLevelIds` list is used only when both are missing). The door/landing side is the local −Z face. In walkthrough the viewer builds **dedicated** box colliders for the cab and doors and lets the player ride the cab; the generic collider skips elevators. Pascal's circulation graph computes landing points, but that function is not publicly exported.

### Cited Findings

- Schema (id `elevator_…`): `position` [0,0,0], `rotation` (rad Y), `width`/`depth` 1.84 (cab), `shaftWidth?`/`shaftDepth?`, `shaftWallThickness` 0.09, `shaftStyle` 'solid'|'glass', `cabHeight` 2.35, `doorWidth` 0.95, `doorHeight` 2.1, `doorStyle`, `doorPanelStyle`, `fromLevelId`/`toLevelId` (nullable), `servedLevelIds?` (legacy), `disabledLevelIds` [], `serviceOnlyLevelIds` [], `defaultLevelId`, `speed` 2.2, `doorDurationMs` 900, `dwellMs` 1400. Describe text: "parentId: building that owns this elevator; position: building-local shaft center on the X/Z plane; fromLevelId / toLevelId: … service range and auto cutouts" — [core/dist/schema/nodes/elevator.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/elevator.js)
- Service levels: `resolveElevatorServiceLevels` takes the building's levels (from `building.children`, sorted by `level`) and returns the inclusive slice between the indices of from and to. A missing `to` defaults to the next level up. "Older saves attach elevators to a level … client hydration reparents them to the owning building" — [core/dist/systems/elevator/elevator-service.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/elevator/elevator-service.js)
- `resolveElevatorLevels(elevator, nodes)` returns `entries` (`{id, label, baseY}` per served level), `defaultEntry`, `shaftBaseY`, `shaftTopY` and `totalHeight` — same file, L56-119. It is exported from the core root with `resolveElevatorServiceLevelIds` and `resolveElevatorBuildingLevels` (index.d.ts L142), and the runtime helpers `requestElevatorLevel`, `stepElevatorRuntimes` etc. come from index.d.ts L141 — [core/dist/index.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/index.d.ts)
- Slab cutouts: slabs on every served level except the lowest (`findIndex(...) > 0`) — [core/dist/systems/elevator/elevator-opening-sync.js L72-76](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/elevator/elevator-opening-sync.js). The elevator plugin's system mounts `ElevatorRuntimeSystem`, `ElevatorInteractionSystem` and `ElevatorOpeningSystem` — [nodes/dist/elevator/system.js L18-21](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/elevator/system.js)
- Door side: the cab sits against the front, `getElevatorCabCenterZ = -shaftDepth/2 + cabDepth/2` — [core/dist/systems/elevator/elevator-geometry.js L53-55](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/elevator/elevator-geometry.js). The walkthrough collider puts the front wall at `frontWallZ = -shaftDepth/2 - wallThickness/2` — [viewer/dist/components/viewer/live-walkthrough-controller.js L336-360](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/components/viewer/live-walkthrough-controller.js)
- Collider: `DEDICATED_COLLIDER_NODE_TYPES = new Set(['elevator'])`, which `isGenericColliderNode` excludes — [viewer/dist/components/viewer/first-person/build-collider-world.js L9, L44-56](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/components/viewer/first-person/build-collider-world.js). `buildElevatorColliderMeshes` builds BVH box meshes tagged `type: 'ELEVATOR_COLLIDER'`, with `dynamic` cab parts that follow the runtime car Y, and `syncElevatorRide` carries the player — [live-walkthrough-controller.js L297-360, L1283+](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/components/viewer/live-walkthrough-controller.js)
- Landing points: the circulation graph makes one `lift-landing` node per served floor at `shaftCentre + rotate([0, -reach], rotation)`, with `reach = (shaftDepth ?? depth)/2 + shaftWallThickness + LIFT_PROBE`, at y = the floor's elevation. Consecutive landings are linked by `'lift'` edges — [core/dist/agent-operations/circulation-graph.js L617-646](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-graph.js); `rotate([x,z],r) = [x cos r + z sin r, -x sin r + z cos r]` — [circulation-spaces.js L15-18](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-spaces.js)
- Floor plan: elevator `floorplanScope: 'building'`, so `FloorplanPreview` draws it on every level of its building — [nodes/dist/elevator/definition.render.js L91-96](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/elevator/definition.render.js); [viewer/dist/ui/floorplan/floorplan-preview.js L95-107](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.js). The elevator floor plan lists `resolveElevatorServiceLevelIds` — [nodes/dist/elevator/floorplan.js L33, L191-226](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/elevator/floorplan.js)
- Support Y: `resolveElevatorNodeSupportY` uses the slab elevation at (x, z) on `fromLevelId ?? defaultLevelId` (or the building's lowest level) — [core/dist/lib/elevator-support.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/lib/elevator-support.js)

Minimal JSON (inferred from the schema):

```json
"building_m": { "type":"building","id":"building_m","parentId":"site_x","children":["level_g","level_1","level_2","elevator_main"] },
"elevator_main": { "type":"elevator","id":"elevator_main","parentId":"building_m","position":[20,0,8],"rotation":0,
  "fromLevelId":"level_g","toLevelId":"level_2" }
```

### Inferences

- Landing point to reuse in our routing: `[cx, cz] + rotate([0, -(shaftDepth/2 + wallThickness + ε)], rotation)` at each served level's baseY. Replicating that one-liner is easy, since `buildCirculationGraph` itself is not importable (see the circulation section).
- Because the elevator is a building child, level presentation hiding (solo / hide-above) does not hide it: the shaft spans every served floor. Expect a full-height shaft in the 3D view when only one floor shows (inferred from the elevator not being in any level subtree).

### Gaps

- I did not check the exact `LIFT_PROBE` value or how `ElevatorInteractionSystem` maps landing buttons when `walkthroughMode` is off.

## Ramps

### Takeaway

1.1.6 has no ramp node kind, and slabs are flat (a single `elevation`, no slope field). A ramp has to be approximated: a `block` with a custom wedge topology (structure category, so it becomes a walkthrough collider), a straight stair with many very low risers, or a custom plugin node.

### Cited Findings

- The node kinds in `nodes/dist` include block, slab, stair, stair-segment and elevator, and no ramp — [NM/nodes/dist directory listing](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist). Grepping "ramp" across nodes/viewer dist finds only fence geometry interpolation and a roof comment.
- Slab fields: `polygon`, `holes`, `elevation` (walking surface, one value), `thickness`, `recessed`, `plateRole`, `railing`, `surfaceScript` and others. There is no slope or tilt field — [core/dist/schema/nodes/slab.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/slab.js)
- `BlockNode`: `position`/`rotation` (level-local), and `topology` (vertices with `[x,y,z]` positions, edges, face loops; validated by `inspectBlockTopology`; default `createBoxBlockTopology(w,h,d)` with v0–v3 at y=0 and v4–v7 at y=h) — [core/dist/schema/nodes/block.js L158-180](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/block.js). Block `category: 'structure'` — [nodes/dist/block/definition.render.js L57](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/nodes/dist/block/definition.render.js). The walkthrough collider takes every visible `structure`/`furnish` node — [build-collider-world.js L8, L44-56](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/components/viewer/first-person/build-collider-world.js)
- `CirculationEdge` has optional `riseM`, `runM`, `maximumSlopePercent`/`maxSlopePercent` and `use: 'vehicle'|'pedestrian'` in its type — [core/dist/agent-operations/circulation-graph.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-graph.d.ts). No dist JS writes `maxSlopePercent` (grep found no hits).

### Inferences

- The best fit for an accessible ramp between levels (or a half-level step) is a block wedge: take the box topology and lower the two top vertices on one end to y≈0. It renders and collides. Pascal will not treat it as vertical circulation, so our own routing graph must add a ramp edge. A ramp that reaches an upper level also needs a manual `floor-opening` in the upper slab.
- Untested: whether `inspectBlockTopology` accepts a degenerate wedge (top vertices coinciding with bottom ones). A wedge with a small end height (for example 0.01 m) avoids degenerate faces.

### Gaps

- I found no Pascal guidance on ramps. Whether the walkthrough controller walks smoothly up a sloped collider was not checked: its step-up/slope tolerance is in live-walkthrough-controller.js, which I did not read in full.

## Viewer: showing multiple levels, selection, FloorplanPreview

### Takeaway

`useViewer` has `levelMode: 'stacked'|'exploded'|'solo'|'manual'` (persisted in localStorage `viewer-preferences`), `selection.levelId`, and `hideLevelsAboveSelection`. Solo hides every level but the selected one. Hide-above keeps the selected level and those below, and turns the levels above into shadow casters only. `selectViewerLevel(levelId, source)` selects and frames a floor. `FloorplanPreview` draws one level: the `levelId` prop wins, then its internal choice, then the lowest level. `showLevelSelector` (default true) shows a dropdown only when there is more than one level, and `onLevelChange` reports the choice.

### Cited Findings

- Store: `levelMode` default 'stacked', `setLevelMode`, `hideLevelsAboveSelection: false` — [viewer/dist/store/use-viewer.js L316-318](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/store/use-viewer.js). It is persisted under the name `'viewer-preferences'` (L512), with `levelMode` in the partialized state (L541) and rehydrated with fallback 'stacked' (L161) — same file. Types: `levelMode: 'stacked' | 'exploded' | 'solo' | 'manual'`, `hideLevelsAboveSelection: boolean`, `levelsRevealing` — [use-viewer.d.ts L108-121](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/store/use-viewer.d.ts)
- Visibility rule: `hidden = (levelMode==='solo' && hasSelectedLevel && !isSelected) || (hideAbove && index > selectedIndex)`, `shadowOnly = hidden && index > selectedIndex`. A level with author `visible:false` is always hidden — [viewer/dist/systems/level/level-utils.js L47-56](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/systems/level/level-utils.js). The index is the `level` ordinal — [level-system.js L28-36](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/systems/level/level-system.js)
- `useViewerFloorDisplay()` sets `hideLevelsAboveSelection: true` while not in walkthrough ("A walkthrough tours the whole building") and resets it on unmount. `selectViewerLevel(levelId, source)` writes `{buildingId, levelId, zoneId:null, selectedIds:[]}` and calls `frameViewerNode`. `selectViewerBuilding` clears the level — [viewer/dist/ui/lib/viewer-selection.js L149-194](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/lib/viewer-selection.js); exported from `@pascal-app/viewer/ui` — [viewer/dist/ui/index.d.ts L43](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/index.d.ts). `ViewerSource = { nodes, objectFor(id) => Object3D|undefined }`.
- Viewer root exports: `LevelSystem`, `EXPLODED_GAP`, `getLevelPresentationY`, `presentLevelsForCapture`, `snapLevelsToTruePositions` — [viewer/dist/index.d.ts L105-106](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/index.d.ts)
- FloorplanPreview props: `className, compassHost, levelId, navigationVisible, onLevelChange, scene, showCompass, showLevelSelector, synchronizeNavigation` — [viewer/dist/ui/floorplan/floorplan-preview.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.d.ts). Active level = valid `levelId` prop ?? internal choice ?? `levels[0]` (sorted by `level`). The selector renders only when `showLevelSelector && levels.length > 1`. `chooseLevel` sets internal state and calls `onLevelChange` — [floorplan-preview.js L181-200, L418-421, L657](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.js). It does not read `useViewer.selection.levelId` (same lines).
- Per-level content: the level's subtree, plus building-scope kinds (elevator), plus kinds whose `floorplanLinkedLevelIds` include the level (a stair on its `toLevelId`) — [floorplan-preview.js L90-124](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/viewer/dist/ui/floorplan/floorplan-preview.js)
- Project state: `MuseumFloorplan` currently passes `levelId={groundLevelId(nodes)}` and `showLevelSelector={false}` — [src/components/pascal/MuseumFloorplan.tsx L99-105](file:///C:/Users/capri/Desktop/ArtAround/src/components/pascal/MuseumFloorplan.tsx). Several toolbars read `useViewer(state => state.selection.levelId)` (MuseumCreationToolbar, MuseumServicesPanel, MuseumServicesToolbar) — [src/components/pascal/](file:///C:/Users/capri/Desktop/ArtAround/src/components/pascal/)

### Inferences

- For the visitor view, the pattern for "show the floor the visitor is on" is `useViewerFloorDisplay()` (or setting `hideLevelsAboveSelection: true` ourselves) plus `selectViewerLevel(currentLevelId, source)`. Solo mode also hides lower floors. Because `levelMode` is persisted per browser, set it explicitly rather than relying on its stored value.
- In `MuseumFloorplan`, replace `groundLevelId` with the visitor's current level and pass `onLevelChange` if the selector is shown. Keep it controlled so it can follow the 3D selection.
- Hide-above levels stay in the scene as shadow-only. The first-person collider follows effective visibility (`isEffectivelyVisible`), so hidden levels may also drop out of collision. Walkthrough turns hide-above off anyway.

### Gaps

- I did not determine what 'manual' mode does beyond being accepted. No branch in `resolveLevelVisibility` or `LevelSystem` treats it differently from 'stacked'.
- I did not check whether the shadow-only path (`shadowOnlyLevels`) keeps meshes raycastable for clicks.

## Scene registry / circulation graph: reusable vertical circulation?

### Takeaway

Core contains a full circulation graph: nodes for rooms/zones/floors/stair-landings/lift-landings, and edges for doors/openings/open-edges/stairs/lifts, with `stepHeightM`, `lengthM` and a 3D `path` along stairs. It does model stairs and elevators between levels. But `buildCirculationGraph` is not exported through any public entry point in 1.1.6, so we would need a deep import (blocked by the `exports` map) or our own reimplementation.

### Cited Findings

- Types: `CirculationNode.kind` is 'room'|'zone'|'floor'|'outdoor'|'outside'|'stair-landing'|'lift-landing', each with `levelId`, `sourceId` and `position [x,y,z]`. `CirculationEdge.kind` is 'door'|'opening'|'open-edge'|'stair'|'lift', each with `sourceId`, `widthM`, `lengthM`, `stepHeightM?` and `path?: [x,y,z][]`. Exported functions: `buildCirculationGraph(scene)`, `circulationLinks`, `reachedFrom` — [core/dist/agent-operations/circulation-graph.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-graph.d.ts)
- Stair edges link the space at the foot to the space at the head, with `stepHeightM = |b.y - a.y|` and a path from `stairPath(...)`. `stair-landing` nodes exist for intermediate landings — [circulation-graph.js L364, L541, L593](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-graph.js). Lift edges chain consecutive served floors (L630-646). Build order: seedSpaces → doorEdges → openEdges → stairEdges → liftEdges (L647-668).
- Lift service in the graph needs `fromLevelId` and `toLevelId` to be levels with the **same `parentId`** as the floor, and skips `disabledLevelIds` — [circulation-spaces.js L56-67](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/circulation-spaces.js)
- Neither `agent-operations/index.d.ts` nor the core root re-exports circulation-graph (grep). It is used internally by `reachability.js` (`circulationReach`, `circulationDiagnostics`), `unreachable-rooms-check.js` and `spatial/usage-field/measure.js` — [core/dist/agent-operations/reachability.js L68-197](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/agent-operations/reachability.js). The package `exports` map lists `./agent-operations`, `./agent-tools`, `./usage-field`, `./registry` and others, but no circulation subpath — [core/package.json](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/package.json)
- `stairReachesStoreyAbove(stair, nodes)` and `stairClimbsToNoStorey` (exported from the core root) are what verify_scene counts as "a way upstairs" — [core/dist/systems/stair/stair-rise-query.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/systems/stair/stair-rise-query.d.ts)

### Inferences

- The connectors can be extracted from exported building blocks: stairs via `stairFootprintAABB` / `computeSegmentTransforms` (foot and head points), lifts via `resolveElevatorLevels` plus the −Z landing offset, levels via `getLevelElevations`. Our existing navmesh/navigation code can then add one inter-level edge per stair and per elevator stop. Importing `buildCirculationGraph` directly would need a dist path outside the exports map, which is fragile and not recommended.

### Gaps

- I did not verify whether `@pascal-app/core/usage-field` (`measureUsage`) exposes the graph indirectly.

## Validation (`validateBuildJson`) and multi-level pitfalls

### Takeaway

`validateBuildJson` runs no multi-level checks. It parses each node alone against its schema (so id prefixes are enforced) and reports: orphan parents (warning), key/id mismatch (warning), unknown types, schema failures (error), invalid roots, missing building/levels (warning), and doors or windows outside their wall. It never checks that `fromLevelId`/`toLevelId` exist, that `children` and `parentId` agree, or that a stair actually reaches its level.

### Cited Findings

- Checks in order: per node, `AnyNode.safeParse` (or the registered plugin schema), counted as `schema_failure` → error; `orphan_parent` warning when `parentId` is not in the file; `opening_outside_wall`; `key_id_mismatch`; `unknown_types`; `orphan_root` / `no_valid_roots`; `no_building`; `no_levels` — [core/dist/validation/validate-build-json.js L280-430](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/validation/validate-build-json.js)
- Id prefixes come from `objectId(prefix)` = `z.templateLiteral([`${prefix}_`, z.string()])`, which defaults to `${prefix}_${random}`— [core/dist/schema/base.js L26-33](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/base.js). Prefixes:`level_`, `stair_`, **`sseg_`** (stair segment, not `stair-segment_`), `elevator_`, `floor-opening_`, `slab_`, `block_`, `building_` (schema files above).
- Relation checks live elsewhere: `validateNodeRelations(before, next, changedIds)` runs per-kind `validateRelations` before a store mutation — [core/dist/registry/validate-relations.d.ts](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/registry/validate-relations.d.ts)
- The level schema's `children` is a free string array ("The node registry owns child-kind validity"), while `BuildingNode.children` is a strict union of level/elevator/unit ids — [level.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/level.js); [building.js](file:///C:/Users/capri/Desktop/ArtAround/node_modules/@pascal-app/core/dist/schema/nodes/building.js)
- The project seed currently assumes one level: it finds the level with `Object.values(map.nodes).find(n => LevelNode.safeParse(n).success)` and puts every item on it — [scripts/seed-demo-museum.ts L444-466](file:///C:/Users/capri/Desktop/ArtAround/scripts/seed-demo-museum.ts). The mock map builds a single `level` 0 with `height: 3.8` and `building.children: [levelId]` — [src/mocks/museum-map.mock.ts L308-325](file:///C:/Users/capri/Desktop/ArtAround/src/mocks/museum-map.mock.ts). `groundLevelId(nodes)` is project code — [src/lib/pascal/museum-plugin/marker-hierarchy.ts L31](file:///C:/Users/capri/Desktop/ArtAround/src/lib/pascal/museum-plugin/marker-hierarchy.ts)

### Inferences (pitfall checklist)

- Every level: `parentId: building_…` **and** listed in `building.children`. Elevator service uses `building.children`, the circulation graph compares `level.parentId`, and the stack uses either one.
- Unique, contiguous `level` ordinals per building, plus explicit `height`. Without `height` a level falls back to 2.5 m.
- Stair: `parentId` = lower level, listed in that level's `children`; segments listed in `stair.children` with `parentId: stair_…`; `slabOpeningMode: 'destination'`; `toLevelId` above `fromLevelId` in the same building. Otherwise `toLevelId` silently falls back to the next level up.
- Elevator: `parentId: building_…`, listed in `building.children`, never in a level. `fromLevelId`/`toLevelId` must both be set: the graph's `liftService` returns false when either is missing, even though the runtime defaults `to` to the next level.
- Markers and items on upper floors must be children of that level, with level-local positions (y relative to the level plane). World Y for anything outside Pascal = baseY + local y.
- `validateBuildJson` passing proves none of the above. Add our own test (for example in the seed's integration spec) that checks the references and the parent/children symmetry.

### Gaps

- I did not check whether `useScene.setScene` load-time migrations (`reconcile-structure-on-load`, `owned-floor-opening-migration`) rewrite hand-authored stair openings on load. They are referenced from `core/dist/utils/reconcile-structure-on-load.js`.
