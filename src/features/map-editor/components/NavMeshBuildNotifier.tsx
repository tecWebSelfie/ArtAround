'use client'

/**
 * Museum map editor: tells the editor when the visitors' routes follow the
 * map they saved. A save that changed the walkable triangles queues a
 * navmesh build on the server (`buildMuseumNavMeshes`, about 10-20 s, after
 * any build already running); meanwhile visitors keep the previous routes.
 * This polls the museum's `navMeshSource` (the build key the stored navmeshes
 * come from) until it names `awaitedGeometry`, with one notification
 * that turns from "updating" into "updated". A new save while waiting just
 * moves the target. Past `SLOW_AFTER_MS` the notification says so and stops
 * spinning; it still turns into "updated" when the build lands. A build that
 * failed for good is never retried on its own: `onSlow` makes the editor send
 * the triangles again with its next save, which queues a new build.
 */

import { payloadSdk } from '@/payload-sdk'
import { notifications } from '@mantine/notifications'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const POLL_MS = 4000
/** Polling once the build is slow: a failed build waits for the next save. */
const SLOW_POLL_MS = 30_000
/** A queued build plus a slow one: past this the wait is worth a word. */
const SLOW_AFTER_MS = 3 * 60_000
const NOTIFICATION_ID = 'navmesh-build'

export function NavMeshBuildNotifier({
  museumId,
  awaitedGeometry,
  onSlow,
}: {
  museumId: string
  /** The build key (`navBuildKey`) last sent, or null before any. */
  awaitedGeometry: string | null
  /** Called once a wait turns slow: the next save should resend the triangles. */
  onSlow?: () => void
}) {
  const { t } = useTranslation('map-editor')
  // The build whose wait passed `SLOW_AFTER_MS`: a newer one starts fresh.
  const [slowGeometry, setSlowGeometry] = useState<string | null>(null)
  const slowNow = slowGeometry !== null && slowGeometry === awaitedGeometry
  const shown = useRef(false)
  // Its own query, not the editor's `['museum', id]`: refreshing that one
  // would make Pascal reload the scene.
  const { data: source } = useQuery({
    queryKey: ['museum-navmesh-source', museumId],
    queryFn: async () =>
      (
        await payloadSdk.findByID({
          collection: 'museums',
          id: museumId,
          depth: 0,
          select: { navMeshSource: true },
        })
      ).navMeshSource ?? null,
    enabled: awaitedGeometry !== null,
    refetchInterval: (query) =>
      query.state.data === awaitedGeometry ? false : slowNow ? SLOW_POLL_MS : POLL_MS,
  })
  const waiting = awaitedGeometry !== null && source !== awaitedGeometry
  const slow = waiting && slowNow

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlowGeometry(awaitedGeometry), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [waiting, awaitedGeometry])

  // Read through a ref: a new callback each render must not re-fire it.
  const slowHandler = useRef(onSlow)
  useEffect(() => {
    slowHandler.current = onSlow
  })
  useEffect(() => {
    if (slow) slowHandler.current?.()
  }, [slow])

  useEffect(() => {
    if (waiting) {
      const notification = {
        id: NOTIFICATION_ID,
        loading: !slow,
        withCloseButton: slow,
        autoClose: false as const,
        title: slow
          ? t('Visitor routes are taking longer than usual')
          : t('Updating visitor routes…'),
        message: slow
          ? t('Your next save tries again: you can keep editing.')
          : t('Visitors keep the previous routes until the new ones are ready.'),
      }
      if (shown.current) notifications.update(notification)
      else notifications.show(notification)
      shown.current = true
    } else if (shown.current) {
      shown.current = false
      notifications.update({
        id: NOTIFICATION_ID,
        loading: false,
        withCloseButton: true,
        autoClose: 4000,
        title: t('Visitor routes updated'),
        message: t('Visitors now find their way on the saved map.'),
      })
    }
  }, [waiting, slow, t])

  return null
}
