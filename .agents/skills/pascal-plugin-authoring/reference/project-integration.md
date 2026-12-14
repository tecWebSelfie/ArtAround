# Project Integration (ArtAround)

## How This Repo Uses Pascal

| Layer      | Location                                         | Role                                           |
| ---------- | ------------------------------------------------ | ---------------------------------------------- |
| Storage    | `src/collections/Museums.ts:121`                 | `map: json` — the Pascal scene JSON per museum |
| Validation | `TourNavigation.tsx:43`                          | `validateBuildJson()` on read                  |
| Rendering  | `src/features/map/components/MapViewer.tsx`      | loads plugin, `setScene`, mounts `<Viewer>`    |
| Fixtures   | `src/mocks/museum-map.mock.ts`, `museum.mock.ts` | typed `ParsedBuildJson` / node fixtures        |

## MapViewer Pattern

`MapViewer` (`src/features/map/components/MapViewer.tsx`) is a `'use client'`
component taking `{ map: ParsedBuildJson }`:

1. `useEffect` → `await loadPlugin(builtinPlugin)` (bootstrap, once).
2. Parse every entry with `AnyNode.parse(value)` into
   `Record<AnyNodeId, AnyNode>`.
3. `setScene(nodes, map.rootNodeIds, { collections, materials,
installedPlugins, hasExplicitPluginInstallState:
map.installedPlugins !== undefined })`.
4. While loading show `Loading...`; on failure show `role="alert"` with the
   message.
5. Mounts `<Viewer onSceneReadyChange>` + drei `<CameraControls>`. On ready it
   frames all nodes **except `site`** (the horizon plane would push the
   camera to infinity): `Box3.expandByObject` per registered object →
   `fitToSphere(radius * 1.1)`.

Follow this exact sequence when adding a second renderer or preview surface.

## Adding a Custom Plugin to the App

Two changes, both required:

1. **Load it.** In `MapViewer` (or earlier app bootstrap, before any
   `<Viewer>` mounts):
   ```ts
   import { myPlugin } from '@/pascal-plugins/museum-pack'
   await loadPlugin(builtinPlugin)
   await loadPlugin(myPlugin)
   ```
   For dynamic packs prefer the discovery wiring (`setPluginDiscovery` →
   `discoverPlugins`, see plugin-authoring.md) over hardcoded imports.
2. **Declare it in maps.** Every scene JSON using custom kinds must list
   `"installedPlugins": ["vendor:pack"]`, or `isNodeKindEnabled()` hides
   those kinds at render. `validateBuildJson()` preserves the array.

Keep plugin code in one place (`src/pascal-plugins/<pack>/`: `index.ts`
exporting the `Plugin`, one folder per kind mirroring upstream
`packages/nodes/src/<kind>/`). Import node _schemas_ from `@pascal-app/core`
when they exist there (e.g. `ShelfNode`); define new Zod schemas locally for
new kinds.

## Validation Contract

- `validateBuildJson(input)` returns a normalized `ParsedBuildJson`
  (`{ nodes, rootNodeIds, collections?, materials?, installedPlugins? }`) and
  warns — without failing — on malformed `installedPlugins`.
- Unknown node `type`s do **not** fail validation: they produce a
  `unknown_types` **warning** and the nodes are kept in `parsed`
  (verified in `validate-build-json.js`). What _does_ fail is schema
  mismatch on known types (`schema_failure` error) or zero valid roots.
  When tour navigation rejects a museum map, check `schema_failure`
  details first — a missing plugin kind alone only warns (the kind is
  then hidden at render unless its plugin id is in `installedPlugins`).
- Mocks must stay assignable to `ParsedBuildJson` — type fixtures, not `any`
  blobs. Import node types (`BuildingNode`, `LevelNode`, `SiteNode`,
  `WallNode`, …) from `@pascal-app/core`.

## Version Pins

Installed: `@pascal-app/core` 1.0.4, `nodes`/`viewer`/`editor` 1.0.4.
Peers: React 18/19, `three ^0.186`, `@react-three/fiber` v9, `drei` v10,
Zod v4 (`>=4.5.4 <4.6` for core). Do not add a second copy of these peers in
a plugin package — a plugin is source code in this repo, not a separate
npm package, precisely to avoid dual-React/dual-Three failures.

## Editor Packaging (Next.js / Turbopack)

`@pascal-app/editor` ships **raw `.tsx`** (`exports: { ".": "./src/index.tsx" }`,
no `dist` build — verified 1.0.4). Without transpilation, Turbopack fails
with `Unknown module type` on the editor entry. `next.config.ts` must list
all four packages:

```ts
transpilePackages: [
  '@pascal-app/core',
  '@pascal-app/nodes',
  '@pascal-app/viewer',
  '@pascal-app/editor',
],
```

Separately, the editor references `/icons/*.webp` toolbar assets that the
npm package does **not** ship — every icon 404s until you vendor them under
`public/icons/` (this repo carries placeholder `.webp` files there; replace
with final artwork when available). Same class of problem applies to
`/audios/sfx/*.mp3` sound effects (404s are harmless — no crash).
