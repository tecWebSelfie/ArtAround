'use client'

/**
 * Museum map editor screen (Museum map editor feature): wraps Pascal's
 * `Editor` with the museum's plugins, the services and creation toolbars, the
 * object catalog and the save flow (the map, plus its walkable triangles
 * when they changed: the server builds the visitor navmeshes from them, see
 * `NavMeshBuildNotifier`). Rendered by
 * `museum/[id]/edit/mapeditor/page.tsx`; the server enforces who may change
 * what (`map-permissions.ts`), the props only hide tools.
 */

import '@/lib/gltf-decoder'

import {
  ObjectCatalogPanel,
  useObjectGeneration,
} from '@/features/object-models/components/ObjectCatalogPanel'
import { MuseumCreationToolbar } from '@/features/map-editor/components/MuseumCreationToolbar'
import { MuseumServicesPanel } from '@/features/map-editor/components/MuseumServicesPanel'
import { MuseumServicesToolbar } from '@/features/map-editor/components/MuseumServicesToolbar'
import { MapLoading } from '@/features/map/components/MapLoading'
import { ModelGenerationNotifier } from '@/features/object-models/components/ModelGenerationNotifier'
import { loadableMap } from '@/features/map/lib/loadable-map'
import { RoomPanelClose } from '@/features/map-editor/components/RoomPanelClose'
import { withMuseumPanels } from '@/features/map-editor/lib/museum-panels'
import { loadMuseumEditorPlugins } from '@/features/map-editor/lib/plugins'
import { keepMuseumPluginInstalled } from '@/features/map-editor/lib/museum-plugin-installed'
import { builtinPlugin } from '@pascal-app/nodes'
import { CREATE_PARAM, PLACE_PARAM } from '@/features/museums/lib/museum-picker'
import {
  EditorMuseumContext,
  EditorViewerContext,
  type EditorViewer,
} from '@/features/map-editor/lib/editor-viewer'
import { placeableObjectAsset } from '@/features/object-models/lib/object-assets'
import { museumNavGeometry } from '@/features/map/lib/utils'
import { aimPlanPointer } from '@/features/map-editor/lib/plan-aim'
import { keepPlanDrops } from '@/features/map-editor/lib/plan-drop'
import { mapSaver, saveSceneOnExit } from '@/features/map-editor/lib/save-scene'
import { HiddenSceneFrames } from '@/features/map-editor/components/HiddenSceneFrames'
import { useEditedMuseum } from '@/features/map-editor/hooks/use-edited-museum'
import { NavMeshBuildNotifier } from '@/features/map-editor/components/NavMeshBuildNotifier'
import { payloadSdk } from '@/payload-sdk'
import { Box, Title, useComputedColorScheme } from '@mantine/core'
import type { ParsedBuildJson } from '@pascal-app/core'
import { activateCatalogItem, Editor, isViewVisible, useEditor, VIEW_3D } from '@pascal-app/editor'
import { snapLevelsToTruePositions } from '@pascal-app/viewer'
import { useMutation } from '@tanstack/react-query'
import { Amphora, Toilet } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'

/**
 * The walkable triangles of the mounted map, sent with each save; building
 * the navmeshes from them (10-19 s on several floors) is the server's job.
 * The navmesh is the building, not the editor's view of it: levels go back
 * to their real height and visibility for the extraction (a solo or exploded
 * level view would drop or lift them), then as they were.
 */
function buildingNavGeometry() {
  const restoreLevels = snapLevelsToTruePositions({ readOnly: true })
  try {
    return museumNavGeometry()
  } finally {
    restoreLevels()
  }
}

export function MapEditor({
  museumId,
  canManageStructure,
  viewer,
}: {
  museumId: string
  /** Signed-in editor, shared with Pascal-mounted panels via `EditorViewerContext`. */
  viewer: EditorViewer
  /**
   * Director (or super admin): building construction, services and
   * entrances/exits. Curators only place catalog objects; the server rejects
   * any other scene change (`guardCuratorMapEdits`), so hiding the tools here
   * is a convenience, not the enforcement.
   */
  canManageStructure: boolean
}) {
  const { t } = useTranslation('map-editor')
  // Map loading/error states are shared with `MapViewer` (common namespace).
  const { t: tCommon } = useTranslation()
  const sceneReady = useRef<{ promise?: Promise<void>; resolve?: () => void }>({})
  // True once the stored scene is on screen: the moment an object from the
  // objects search (`?place=`) can be put in hand.
  const [sceneLoaded, setSceneLoaded] = useState(false)
  const handleLoaderChange = useCallback((visible: boolean) => {
    if (visible) {
      // withResolvers parks the resolve handle next to the promise it settles.
      const ready = Promise.withResolvers<void>()
      sceneReady.current.promise ??= ready.promise
      sceneReady.current.resolve ??= ready.resolve
    } else {
      sceneReady.current.resolve?.()
      sceneReady.current = {}
      setSceneLoaded(true)
    }
  }, [])
  const { data: museum, isLoading, isError, rememberMap } = useEditedMuseum(museumId)

  // Draws one frame of the 3D viewer, for a save made while only the plan
  // shows; null while Pascal has no 3D scene.
  const drawHiddenFrame = useRef<(() => void) | null>(null)
  // The geometry whose navmeshes visitors are waiting for (the notifier).
  const [awaitedGeometry, setAwaitedGeometry] = useState<string | null>(null)
  // False once the editor is gone, so that no waiting save reads its scene.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])
  const storedKey = useRef<string | null>(null)
  useEffect(() => {
    storedKey.current = museum?.navMeshSource ?? null
  }, [museum?.navMeshSource])
  const saver = useRef<ReturnType<typeof mapSaver>>(null)
  const { mutateAsync } = useMutation({
    mutationKey: ['saveScene'],
    // One saver for the whole visit: it remembers the geometry it sent.
    mutationFn: (scene: ParsedBuildJson) =>
      (saver.current ??= mapSaver({
        museumId,
        isOpen: () => open.current,
        // Scene JSON loads before the renderer has built navigation geometry.
        loaded: () => sceneReady.current.promise,
        drawHiddenFrame: () =>
          drawHiddenFrame.current &&
          (() => {
            // Pascal draws its own frames while the 3D view shows.
            if (!isViewVisible(useEditor.getState(), VIEW_3D)) drawHiddenFrame.current?.()
          }),
        geometry: buildingNavGeometry,
        storedKey: () => storedKey.current,
        onGeometrySent: setAwaitedGeometry,
      }))(scene),
  })

  const [ready, setReady] = useState(false)

  useEditorColorScheme()

  // A museum without a map yet gets our markers' tools too.
  useEffect(() => keepMuseumPluginInstalled(), [])

  // A marker or object dragged on the plan stays where it is dropped.
  useEffect(() => keepPlanDrops(), [])

  // An object put on the plan of an upper floor lands where it was clicked.
  useEffect(() => aimPlanPointer(), [])

  useEffect(() => {
    // Shared with the map viewer: the registry accepts each plugin once (and
    // reloads the page if the viewer's render-only flavor got there first).
    // Pascal's node kinds come with the museum's own short panels.
    void loadMuseumEditorPlugins(withMuseumPanels(builtinPlugin)).then(() => setReady(true))
  }, [])

  // Reuse the hydrated query result: a fresh `findByID` here would duplicate
  // the request and, with a new inline closure each render, retrigger the
  // editor's load effect (`[onLoad, …]`) in a loop.
  // Some stored maps have site-polygon points serialized as `{"0":x,"1":z}`
  // objects instead of `[x, z]` pairs (see museum 6ad215d05b159f24a7616019),
  // which crashes FloorplanPanel's `polygon.map(([x, z]) => …)` — normalize.
  const handleLoad = useCallback(async () => {
    const map = (museum?.map as ParsedBuildJson) ?? null
    if (!map) {
      // Nothing to load, so no loader cycle will report it.
      setSceneLoaded(true)
      return null
    }
    for (const node of Object.values(map.nodes ?? {})) {
      const polygon = (node as { polygon?: { points?: unknown } })?.polygon
      if (Array.isArray(polygon?.points)) {
        polygon.points = polygon.points.map((p) => (Array.isArray(p) ? p : [p?.[0], p?.[1]]))
      }
    }
    // Markers saved as extra roots would be dropped by Pascal's setScene and
    // lost on the next save, and fallback-origin asset URLs fail: repair both.
    return loadableMap(map)
  }, [museum?.map])

  // Arrival from the objects search (`src/features/museums/lib/museum-picker.ts`): put the
  // picked object in hand (`?place=`), or open the new-object modal
  // (`?create=1`). Handled once, then the params are dropped so a reload
  // doesn't repeat it: with `history.replaceState`, never `router.replace`,
  // which re-renders the server page, refreshes the museum query and makes
  // Pascal reload the scene (back to select mode, unsaved edits gone).
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const openGeneration = useObjectGeneration()
  const arrivalHandled = useRef(false)
  useEffect(() => {
    const place = searchParams.get(PLACE_PARAM)
    const create = searchParams.get(CREATE_PARAM) === '1'
    if (!sceneLoaded || arrivalHandled.current || (!place && !create)) return
    arrivalHandled.current = true
    window.history.replaceState(null, '', pathname)
    if (create) openGeneration()
    if (place) {
      // Same read as the catalog panel (`objectLibraryOptions`): depth 2
      // reaches the model file the placeable asset points at.
      payloadSdk
        .findByID({ collection: 'objects', id: place, depth: 2, locale: 'en' })
        .then((object) => activateCatalogItem(placeableObjectAsset(object)))
        .catch(() => {
          // A stale or foreign id: the editor simply opens without an object in hand.
        })
    }
  }, [sceneLoaded, searchParams, pathname, openGeneration])

  if (!ready || isLoading) return <MapLoading />
  if (isError || !museum)
    return (
      <div role="alert">{tCommon('The map could not load. Reload the page to try again.')}</div>
    )

  return (
    <EditorMuseumContext.Provider value={museumId}>
      <EditorViewerContext.Provider value={viewer}>
        {/* `map-editor` scopes the globals.css rule hiding Pascal's Plugins entry. */}
        {/* Generations go on after their modal closes: this tells the user when one is ready. */}
        <ModelGenerationNotifier onOpen={openGeneration} />
        {/* Tells the editor when visitors' routes follow the saved map. */}
        <NavMeshBuildNotifier
          museumId={museumId}
          awaitedGeometry={awaitedGeometry}
          // The build may have failed: the next save sends the triangles
          // again, which queues it anew (the server skips one already built).
          onSlow={() => saver.current?.resendGeometry()}
        />
        {/* The page's main landmark and h1 (hidden: Pascal's own chrome titles
            the screen), which the editor page lacked (axe: landmark-one-main,
            page-has-heading-one). */}
        <Box component="main" className="map-editor h-dvh">
          <Title order={1} className="sr-only">
            {t('Map editor')}
          </Title>
          <Editor
            sidebarTabs={[
              {
                id: 'items',
                label: t('Objects'),
                component: ObjectCatalogPanel,
                icon: <Amphora size={24} />,
              },
              ...(canManageStructure
                ? [
                    {
                      id: 'services',
                      label: t('Services'),
                      component: MuseumServicesPanel,
                      icon: <Toilet size={24} />,
                    },
                  ]
                : []),
            ]}
            layoutVersion="v2"
            sceneOverlay={
              // Left: map construction. Right: museum service markers. Both are director tools.
              canManageStructure ? (
                <>
                  <MuseumCreationToolbar />
                  <MuseumServicesToolbar />
                </>
              ) : null
            }
            viewerSceneSlot={<HiddenSceneFrames drawRef={drawHiddenFrame} />}
            // Pascal's one slot beside the inspector, so the button can lie on it.
            viewerBanner={<RoomPanelClose />}
            isLoading={false}
            onLoad={handleLoad}
            onLoaderChange={handleLoaderChange}
            onSave={async (scene, options) => {
              rememberMap(scene as ParsedBuildJson)
              // `keepalive` marks Pascal's last save, as the editor goes away.
              if (options?.keepalive) await saveSceneOnExit(museumId, scene as ParsedBuildJson)
              else await mutateAsync(scene as ParsedBuildJson)
            }}
          />
        </Box>
      </EditorViewerContext.Provider>
    </EditorMuseumContext.Provider>
  )
}

/**
 * Pascal's chrome in the app's color scheme, while the editor is mounted.
 */
function useEditorColorScheme() {
  // Pascal sets no theme of its own: its chrome (and the menus and tooltips
  // it portals to <body>) follows a `.dark` ancestor. Mantine's computed
  // scheme (the visitor's system scheme, `defaultColorScheme="auto"`) is the
  // one source of truth, so the body gets `.dark` exactly when Mantine is
  // dark, and Pascal and Mantine's panels, modals and notifications always
  // match. A body that was already dark (set by something else) stays so.
  const scheme = useComputedColorScheme('dark')
  useEffect(() => {
    const { classList } = document.body
    if (scheme !== 'dark' || classList.contains('dark')) return
    classList.add('dark')
    return () => classList.remove('dark')
  }, [scheme])
}
