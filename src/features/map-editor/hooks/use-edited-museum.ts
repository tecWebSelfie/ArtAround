import { payloadSdk } from '@/payload-sdk'
import { useQuery } from '@tanstack/react-query'

/**
 * The museum the map editor opens on (its stored map), read once per visit:
 * the page hydrates it, and nothing re-reads it while the editor is open.
 */
export function useEditedMuseum(museumId: string) {
  return useQuery({
    queryKey: ['museum', museumId],
    queryFn: async () =>
      payloadSdk.findByID({
        collection: 'museums',
        id: museumId,
      }),
    // Another map object makes Pascal reload the scene: undo history,
    // selection and the edits not saved yet would be gone each time the
    // director comes back to the tab, and a failed read would close the editor.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
