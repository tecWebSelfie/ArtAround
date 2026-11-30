'use client'

import '@/lib/gltf-decoder'

import { Box, BoxProps } from '@mantine/core'
import {
  AnyNode,
  materializeRegisteredNodeDefaults,
  sceneRegistry,
  useScene,
  type AnyNodeId,
  type ParsedBuildJson,
} from '@pascal-app/core'
import { RenderErrorBoundary } from '@/components/RenderErrorBoundary'
import { MapLoading } from '@/components/pascal/MapLoading'
import { openMuseumDoors } from '@/lib/pascal/doors'
import { loadableMap } from '@/lib/pascal/loadable-map'
import { loadMuseumPlugins } from '@/lib/pascal/plugins'
import { Viewer, type HoverStyles } from '@pascal-app/viewer'
import { CameraControls, type CameraControlsImpl } from '@react-three/drei'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box3, Sphere } from 'three'

/** Hosts the shared Pascal museum scene used by both editing and visitor flows. */
export function MapViewer({
  map,
  children,
  orbitEnabled = true,
  onSceneReadyChange,
  selectionManager = 'default',
  renderPaused = false,
  hoverStyles,
  ...props
}: {
  map: ParsedBuildJson
  children?: React.ReactNode
  orbitEnabled?: boolean
  onSceneReadyChange?: (ready: boolean) => void
  selectionManager?: 'default' | 'custom'
  /**
   * Stops drawing frames while the map is fully covered (the QR scanner's
   * full-screen camera), keeping the scene mounted to resume as it was. A
   * covered map still rendering its post-processing starves the page: on a
   * slow device the scanner then gets too few frames to decode a code.
   */
  renderPaused?: boolean
  /**
   * How Pascal draws its hover outline (the post-processing pass the editor
   * uses for hovered nodes). The visitor map reuses it to outline its works:
   * see `WorkOutlines` in the navigation map.
   */
  hoverStyles?: HoverStyles
} & BoxProps) {
  const { t } = useTranslation()
  const setScene = useScene((state) => state.setScene)
  const controls = useRef<CameraControlsImpl>(null)
  const [loadedMap, setLoadedMap] = useState<ParsedBuildJson | null>(null)
  // The map whose load failed: an error for an earlier map clears itself
  // when `map` changes, with no reset inside the effect.
  const [failedMap, setFailedMap] = useState<ParsedBuildJson | null>(null)
  // The map framed by the camera below. Until then the canvas stays hidden:
  // the scene draws as it streams in, from the camera's default spot next to
  // the origin, so the first frames were a close-up of one room (or the
  // visitor's character) that jumped to the whole museum once ready.
  const [framedMap, setFramedMap] = useState<ParsedBuildJson | null>(null)
  const handleSceneReadyChange = useCallback(
    (ready: boolean) => {
      onSceneReadyChange?.(ready)
      if (!ready) return
      // Shown once ready, framed or not: without camera controls there is
      // nothing to frame, and a canvas kept hidden would hide the fallback.
      setFramedMap(map)
      if (!controls.current) return
      const bounds = new Box3()
      // The site's horizon is presentation scenery, not the museum's bounds.
      for (const node of Object.values(useScene.getState().nodes)) {
        if (node.type === 'site') continue
        const object = sceneRegistry.nodes.get(node.id)
        if (object) bounds.expandByObject(object)
      }
      if (!bounds.isEmpty()) {
        void controls.current.setLookAt(20, 20, 20, 0, 0, 0, false)
        const sphere = bounds.getBoundingSphere(new Sphere())
        sphere.radius *= 1.1
        void controls.current.fitToSphere(sphere, false)
      }
    },
    [onSceneReadyChange, map],
  )

  useEffect(() => {
    let cancelled = false
    let closeDoors: (() => void) | undefined

    // Once per page: this effect runs again for every new `map` object, and
    // Pascal rejects a plugin loaded twice (src/lib/pascal/plugins.ts).
    void loadMuseumPlugins()
      .then(() => {
        if (cancelled) return
        // Legacy markers and asset URLs repaired (setScene drops root markers).
        const scene = loadableMap(map)
        const nodes: Record<AnyNodeId, AnyNode> = {}
        // Plugin-registered kinds (e.g. museum service markers) are not members
        // of the `AnyNode` union, so `AnyNode.parse` rejects them. Materialize
        // their registered defaults first, then keep `AnyNode.parse` for the
        // built-in kinds and fall back to the stored node for plugin kinds.
        for (const [id, value] of Object.entries(materializeRegisteredNodeDefaults(scene.nodes))) {
          const node = AnyNode.safeParse(value)
          nodes[id as AnyNodeId] = (node.success ? node.data : value) as AnyNode
        }
        // Doors drawn open, as the 2D plan draws them and the navmesh routes
        // through them: set before the scene mounts, so they build open.
        closeDoors = openMuseumDoors(nodes)
        setScene(nodes, scene.rootNodeIds as AnyNodeId[], {
          collections: map.collections,
          materials: map.materials,
          installedPlugins: map.installedPlugins,
          hasExplicitPluginInstallState: map.installedPlugins !== undefined,
        })
        setLoadedMap(map)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        console.error('MapViewer: the map could not load', error)
        setFailedMap(map)
      })

    return () => {
      cancelled = true
      // Pascal's door state is a shared store: the map editor must find
      // the doors as stored.
      closeDoors?.()
    }
  }, [map, setScene])

  if (failedMap === map)
    return <div role="alert">{t('The map could not load. Reload the page to try again.')}</div>
  if (loadedMap !== map) return <MapLoading />

  return (
    <Box pos="relative" {...props}>
      {/* Without WebGL the viewer throws while its canvas mounts: only the
          map gives way, so a tour keeps its text, audio and controls. The
          boundary sits outside the fading box, which never shows then. */}
      <RenderErrorBoundary
        fallback={<div role="alert">{t('The 3D view is not available on this device.')}</div>}
      >
        {/* The loading state stays under the scene until it is framed, so
            the wait shows a museum being built, not an empty box. */}
        {framedMap !== map && (
          <div className="absolute inset-0">
            <MapLoading />
          </div>
        )}
        {/* Hidden, not unmounted, until framed; then a short fade (none when
            the visitor asks for reduced motion) over the loading state:
            `relative` lifts it above that absolute layer. */}
        <Box
          className={`relative size-full motion-safe:transition-opacity motion-safe:duration-300 ${framedMap === map ? 'opacity-100' : 'opacity-0'}`}
        >
          <Viewer
            selectionManager={selectionManager}
            onSceneReadyChange={handleSceneReadyChange}
            renderPaused={renderPaused}
            hoverStyles={hoverStyles}
          >
            <CameraControls ref={controls} makeDefault enabled={orbitEnabled} />
            {children}
          </Viewer>
        </Box>
      </RenderErrorBoundary>
    </Box>
  )
}
