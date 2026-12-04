'use client'

import '@/lib/gltf-decoder'

import { ObjectCatalogPanel, useObjectGeneration } from '@/components/pascal/ObjectCatalogPanel'
import { MuseumCreationToolbar } from '@/components/pascal/MuseumCreationToolbar'
import { MuseumServicesPanel } from '@/components/pascal/MuseumServicesPanel'
import { MuseumServicesToolbar } from '@/components/pascal/MuseumServicesToolbar'
import { MapLoading } from '@/components/pascal/MapLoading'
import { ModelGenerationNotifier } from '@/components/pascal/ModelGenerationNotifier'
import { loadableMap } from '@/lib/pascal/loadable-map'
import { loadMuseumEditorPlugins } from '@/lib/pascal/plugins'
import { builtinPlugin } from '@pascal-app/nodes'
import { CREATE_PARAM, PLACE_PARAM } from '@/lib/museum-picker'
import {
  EditorMuseumContext,
  EditorViewerContext,
  type EditorViewer,
} from '@/lib/pascal/editor-viewer'
import { placeableObjectAsset } from '@/lib/pascal/object-assets'
import { generateMuseumNavMeshesFromSceneRegistry, sceneMounted } from '@/lib/pascal/utils'
import { payloadSdk } from '@/payload-sdk'
import { Box } from '@mantine/core'
import type { ParsedBuildJson } from '@pascal-app/core'
import { activateCatalogItem, Editor } from '@pascal-app/editor'
import { snapLevelsToTruePositions } from '@pascal-app/viewer'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Amphora, Toilet } from 'lucide-react'
import { createNavMesh } from 'navcat'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'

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
  const {
    data: museum,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['museum', museumId],
    queryFn: async () =>
      payloadSdk.findByID({
        collection: 'museums',
        id: museumId,
      }),
  })

  const { mutateAsync } = useMutation({
    mutationKey: ['saveScene'],
    mutationFn: async (scene: ParsedBuildJson) => {
      // Scene JSON loads before the renderer has built navigation geometry:
      // wait for the loader, then for every node's meshes (sceneMounted).
      await sceneReady.current.promise
      await sceneMounted()
      // The navmesh is the building, not the editor's view of it: levels go
      // back to their real height and visibility for the extraction (a solo
      // or exploded level view would drop or lift them), then as they were.
      const restoreLevels = snapLevelsToTruePositions({ readOnly: true })
      let navMeshes: ReturnType<typeof generateMuseumNavMeshesFromSceneRegistry>
      try {
        navMeshes = generateMuseumNavMeshesFromSceneRegistry()
      } finally {
        restoreLevels()
      }
      return payloadSdk.update({
        collection: 'museums',
        id: museumId,
        data: {
          // Doors are saved as stored (the director sets them with the door
          // panel's "Open" slider), and the navmesh reads those same fields.
          map: scene,
          navMesh: navMeshes?.pedestrian ?? createNavMesh(),
          navMeshWheelchair: navMeshes?.wheelchair ?? createNavMesh(),
        },
      })
    },
  })

  const [ready, setReady] = useState(false)

  useDarkEditorScheme()

  useEffect(() => {
    // Shared with the map viewer: the registry accepts each plugin once (and
    // reloads the page if the viewer's render-only flavor got there first).
    void loadMuseumEditorPlugins(builtinPlugin).then(() => setReady(true))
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

  // Arrival from the objects search (`src/lib/museum-picker.ts`): put the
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
        <Box className="map-editor h-dvh">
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
            isLoading={false}
            onLoad={handleLoad}
            onLoaderChange={handleLoaderChange}
            onSave={async (scene) => {
              await mutateAsync(scene as ParsedBuildJson)
            }}
          />
        </Box>
      </EditorViewerContext.Provider>
    </EditorMuseumContext.Provider>
  )
}

/**
 * The editor's dark scheme, for Pascal and Mantine alike, while it is mounted.
 */
function useDarkEditorScheme() {
  // Pascal 1.1 sets no theme of its own: its chrome follows a `.dark`
  // ancestor, and its menus and tooltips portal to <body>, so the editor
  // keeps the dark chrome it always had by marking the body while mounted.
  // A body that was already dark (set by something else) stays dark after.
  // Mantine follows suit: its panels, modals and notifications would
  // otherwise stay light (the visitor's system scheme) over the dark editor,
  // light cards and saturated buttons on the neutral chrome. Only the
  // attribute is set, not Mantine's stored preference (`setColorScheme`
  // would keep the rest of the app dark after a closed tab). Mantine's
  // provider writes the attribute too (after this effect on the first mount,
  // and on a system scheme change), so an observer puts dark back and keeps
  // the provider's latest value to restore when the editor unmounts.
  useEffect(() => {
    const { classList } = document.body
    const root = document.documentElement
    const attribute = 'data-mantine-color-scheme'
    let restore = root.getAttribute(attribute)
    const forceDark = () => {
      const current = root.getAttribute(attribute)
      if (current === 'dark') return
      restore = current
      root.setAttribute(attribute, 'dark')
    }
    forceDark()
    const observer = new MutationObserver(forceDark)
    observer.observe(root, { attributes: true, attributeFilter: [attribute] })
    const addedDark = !classList.contains('dark')
    if (addedDark) classList.add('dark')
    return () => {
      observer.disconnect()
      if (addedDark) classList.remove('dark')
      if (restore) root.setAttribute(attribute, restore)
    }
  }, [])
}
