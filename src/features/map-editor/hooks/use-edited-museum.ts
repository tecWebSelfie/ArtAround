import { editorMuseumRead } from '@/features/map-editor/lib/editor-museum-read'
import { payloadSdk } from '@/payload-sdk'
import type { Museum } from '@/payload-types'
import type { ParsedBuildJson } from '@pascal-app/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

/**
 * The museum the map editor opens on (its stored map), read once per visit:
 * the page hydrates it, and nothing re-reads it while the editor is open.
 *
 * `rememberMap` takes each map the editor saves, for the next visit: the
 * browser's Back and Forward reopen the page as it was first served, so the
 * editor would start from the map before those saves and overwrite them. The
 * cache gets it only once the editor is closed (see the comment below).
 */
export function useEditedMuseum(museumId: string) {
  const queryClient = useQueryClient()
  const saved = useRef<ParsedBuildJson | null>(null)
  const closed = useRef(false)

  const cacheSaved = useCallback(() => {
    const map = saved.current
    if (!map) return
    queryClient.setQueryData<Museum>(
      ['museum', museumId],
      (museum) => museum && { ...museum, map: map as unknown as Museum['map'] },
    )
  }, [queryClient, museumId])

  const rememberMap = useCallback(
    (map: ParsedBuildJson) => {
      saved.current = map
      // Pascal sends its last save while unmounting, after this hook's cleanup.
      if (closed.current) cacheSaved()
    },
    [cacheSaved],
  )

  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
      cacheSaved()
    }
  }, [cacheSaved])

  const query = useQuery({
    queryKey: ['museum', museumId],
    queryFn: async () =>
      payloadSdk.findByID({
        collection: 'museums',
        id: museumId,
        // Only the scene and its build key, as the page prefetched them.
        ...editorMuseumRead,
      }),
    // Another map object makes Pascal reload the scene: undo history,
    // selection and the edits not saved yet would be gone each time the
    // director comes back to the tab, and a failed read would close the editor.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  return { ...query, rememberMap }
}
