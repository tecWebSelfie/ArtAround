'use client'

/**
 * Map editor: lets a save draw frames of the 3D viewer while Pascal pauses it
 * behind the 2D plan (`sceneBuilt`, save-scene.ts). Mounted in the editor's
 * React Three Fiber scene (`viewerSceneSlot`); renders nothing.
 */
import { useThree } from '@react-three/fiber'
import { useEffect, type RefObject } from 'react'

/**
 * A millisecond per frame: enough for the systems that build geometry, too
 * little to put the scene's clock ahead of Pascal's own when it resumes.
 */
const STEP_SECONDS = 1 / 1000

export function HiddenSceneFrames({ drawRef }: { drawRef: RefObject<(() => void) | null> }) {
  const get = useThree((state) => state.get)
  useEffect(() => {
    drawRef.current = () => {
      const { advance, clock } = get()
      advance(clock.elapsedTime + STEP_SECONDS)
    }
    return () => {
      drawRef.current = null
    }
  }, [drawRef, get])
  return null
}
