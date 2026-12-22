'use client'

import {
  followHref,
  groupLocation,
  HOST_IDENTITY,
  isQuizLocation,
  isRetryableTokenError,
  isTourLocation,
  parseRoomMetadata,
  splitHostOnly,
} from '@/features/group-tours/lib/group'
import {
  addRequests,
  parseRequests,
  REQUESTS_ATTRIBUTE,
  requestsInUrl,
  stopOfLocation,
} from '@/features/group-tours/lib/group-requests'
import {
  RoomContext,
  useConnectionState,
  useLocalParticipant,
  useParticipantAttributes,
  useRemoteParticipant,
  useRoomContext,
  useRoomInfo,
  useSequentialRoomConnectDisconnect,
} from '@livekit/components-react'
import { Button } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  ConnectionState,
  DisconnectReason,
  Room,
  RoomEvent,
  TokenSource,
  type Participant,
} from 'livekit-client'
import type { Route } from 'next'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GroupContextValue, GroupMembership, GroupSettings } from './GroupProvider'
import { receiveGuestMessages, sendToHost } from '../lib/host-inbox'

/**
 * The LiveKit side of a group tour, split out of GroupProvider so that
 * `livekit-client` and `@livekit/components-react` are only downloaded by a
 * device that is in a group: GroupProvider (mounted in the frontend layout
 * for every page) loads this file with `next/dynamic` once it has a
 * membership, and renders it beside the page rather than around it, so the
 * page never remounts when the chunk arrives.
 *
 *   mount → new Room → TokenSource.endpoint('/api/rooms/token') → connect
 *   → reports the room, the host's attributes and the room settings up to
 *     GroupProvider, which shares them through its own React context
 *   → GroupSync: the host publishes where it is; guests follow it
 *
 * Unmounting (leaving, ending, switching groups) disconnects the room.
 */
export default function GroupConnection({
  group,
  setMembership,
  onRoom,
  onHost,
  onSettings,
  onElsewhere,
}: {
  group: GroupContextValue
  setMembership: (membership: GroupMembership | null) => void
  onRoom: (room: Room | null) => void
  onHost: (attributes: Record<string, string>) => void
  onSettings: (settings: GroupSettings | null) => void
  onElsewhere: (elsewhere: boolean) => void
}) {
  const { t } = useTranslation('group')
  const [room] = useState(() => new Room())
  // Bumped by "Use this tab" to connect again (see `elsewhere` below).
  const [generation, setGeneration] = useState(0)
  const [elsewhere, setElsewhere] = useState(false)
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room)
  const { code, name, hostKey } = group.membership

  // The group is over: this device leaves it. The room's own page is rendered
  // on the server, so a guest still in the waiting room must read it again to
  // see that the group has ended, not the invitation to join it.
  const router = useRouter()
  const inWaitingRoom = usePathname().includes(`/room/${code}`)
  const onGroupOver = useEffectEvent((title: string) => {
    setMembership(null)
    notifications.show({ title, message: '' })
    if (inWaitingRoom) router.refresh()
  })

  // Components that use LiveKit hooks get the room through GroupRoom.
  useEffect(() => {
    onRoom(room)
    return () => onRoom(null)
  }, [room, onRoom])

  // LiveKit's standard token endpoint; the headers say whether this device is the host.
  const tokenSource = useMemo(
    () =>
      TokenSource.endpoint('/api/rooms/token', {
        headers: { 'X-Guest-Id': deviceGuestId(), ...(hostKey ? { 'X-Host-Key': hostKey } : {}) },
      }),
    [hostKey],
  )

  useEffect(() => {
    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let resume: (() => void) | undefined
    // One attempt: null once connected (or cancelled), else why it failed.
    const attempt = async () => {
      try {
        const { serverUrl, participantToken } = await tokenSource.fetch({
          roomName: code,
          participantName: name,
        })
        if (!cancelled) await connect(serverUrl, participantToken)
        return null
      } catch (error) {
        return cancelled ? null : connectFailure(code, error)
      }
    }
    void (async () => {
      let retryMs = 1_000
      while (!cancelled) {
        const failure = await attempt()
        if (cancelled || failure === null) return
        if (failure === 'ended') {
          onGroupOver(t('This group has ended'))
          return
        }
        if (failure === 'refused') {
          notifications.show({ title: t('Could not connect to the group'), message: '' })
          return
        }
        await new Promise<void>((resolve) => {
          resume = resolve
          retryTimer = setTimeout(resolve, retryMs)
        })
        retryMs = Math.min(retryMs * 2, 5_000)
      }
    })()
    return () => {
      cancelled = true
      clearTimeout(retryTimer)
      resume?.()
      void disconnect()
      onHost({})
    }
  }, [code, name, tokenSource, connect, disconnect, onHost, t, generation])

  // The host collects what guests send to it alone (quiz tokens, requests).
  const hosting = Boolean(hostKey)
  useEffect(() => (hosting ? receiveGuestMessages(room) : undefined), [room, hosting])

  // "End the group tour" deletes the room: every device leaves the group.
  // The same group opened in another tab of this browser has the same
  // identity, and LiveKit keeps only the newest connection: this tab is told
  // so (N69) and can take the group back, which in turn sends the other tab
  // here. Reconnecting by itself would make the two tabs evict each other forever.
  // A plain listener: LiveKit's `useEvents` typings reject a `Room` emitter.
  useEffect(() => {
    const onDisconnected = (reason?: DisconnectReason) => {
      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        setElsewhere(true)
        return
      }
      if (reason !== DisconnectReason.ROOM_DELETED) return
      onGroupOver(t('The group tour has ended'))
    }
    room.on(RoomEvent.Disconnected, onDisconnected)
    return () => {
      room.off(RoomEvent.Disconnected, onDisconnected)
    }
  }, [room, t])

  useEffect(() => {
    onElsewhere(elsewhere)
    if (!elsewhere) return
    notifications.show({
      id: OTHER_TAB_NOTICE,
      title: t('The group is open in another tab'),
      message: (
        <Button
          size="xs"
          variant="light"
          mt="xs"
          onClick={() => {
            setElsewhere(false)
            setGeneration((n) => n + 1)
          }}
        >
          {t('Use this tab')}
        </Button>
      ),
      autoClose: false,
      withCloseButton: false,
    })
    return () => {
      notifications.hide(OTHER_TAB_NOTICE)
    }
  }, [elsewhere, onElsewhere, t])
  useEffect(() => () => onElsewhere(false), [onElsewhere])

  return (
    <RoomContext.Provider value={room}>
      <SettingsWatcher onChange={onSettings} />
      <HostWatcher onChange={onHost} />
      {/* Reads the URL; its own Suspense keeps static pages static. */}
      <Suspense fallback={null}>
        <GroupSync group={group} />
      </Suspense>
    </RoomContext.Provider>
  )
}

const OTHER_TAB_NOTICE = 'group-open-in-another-tab'

/** A stable random id per device: a reload rejoins as the same guest. */
function deviceGuestId() {
  try {
    const saved = window.localStorage.getItem('aa-guest-id')
    if (saved) return saved
    const id = crypto.randomUUID()
    window.localStorage.setItem('aa-guest-id', id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

/**
 * The group's settings, from the room metadata the server wrote when the host
 * opened it: the host's name, and whether the host sees everyone's quiz score.
 */
function SettingsWatcher({ onChange }: { onChange: (settings: GroupSettings | null) => void }) {
  const { metadata } = useRoomInfo()
  useEffect(() => {
    const room = parseRoomMetadata(metadata)
    onChange(room ? { hostName: room.hostName, showResults: room.showResults } : null)
  }, [metadata, onChange])
  useEffect(() => () => onChange(null), [onChange])
  return null
}

/**
 * Remembers the host's attributes, so guests stay put while the host's device
 * is away. Two components because `useParticipantAttributes` needs a
 * participant, and the host may not be connected.
 */
function HostWatcher({ onChange }: { onChange: (attributes: Record<string, string>) => void }) {
  const host = useRemoteParticipant(HOST_IDENTITY)
  return host ? <HostAttributes participant={host} onChange={onChange} /> : null
}

function HostAttributes({
  participant,
  onChange,
}: {
  participant: Participant
  onChange: (attributes: Record<string, string>) => void
}) {
  const { attributes } = useParticipantAttributes({ participant })
  useEffect(() => {
    if (attributes) onChange({ ...attributes })
  }, [attributes, onChange])
  return null
}

/**
 * The host publishes where it is in the tour; each guest goes there.
 * Guests keep their own language, wheelchair route and reading choices
 * (`followHref`). Inside the group quiz, guests move freely between its
 * questions and their results.
 */
function GroupSync({ group }: { group: GroupContextValue }) {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const { lng } = useParams<{ lng: string }>()
  const { localParticipant } = useLocalParticipant()
  const room = useRoomContext()
  const { membership, host } = group
  const location = groupLocation(pathname, search)
  const inTour = isTourLocation(location, membership.tourId)
  const connected = useConnectionState() === ConnectionState.Connected

  useEffect(() => {
    if (membership.role !== 'host' || !membership.started || !connected || !inTour) return
    // Other pages (marketplace, account) don't move the group.
    void localParticipant.setAttributes({ path: location }).catch(() => {})
  }, [membership.role, membership.started, connected, inTour, location, localParticipant])

  // "Who asked what" (src/features/group-tours/lib/group-requests.ts): a guest's reading requests
  // at the current stop — read from their own URL state — join their
  // `requests` attribute, which the host's group panel lists.
  const requests = membership.attributes?.[REQUESTS_ATTRIBUTE]
  const publish = group.publish
  useEffect(() => {
    if (membership.role !== 'guest' || !inTour) return
    const stop = stopOfLocation(location)
    const kinds = requestsInUrl(search)
    if (stop === null || !kinds.length) return
    const next = addRequests(parseRequests(requests), kinds, stop, Date.now())
    if (next) publish({ [REQUESTS_ATTRIBUTE]: JSON.stringify(next) })
  }, [membership.role, inTour, location, search, requests, publish])

  // Saved attributes (`publish`) go out on every (re)connect and every change:
  // to everyone as attributes, except the host-only ones (`HOST_ONLY_KEYS`),
  // which go to the host alone, again whenever the host's device connects.
  const { shared, hostOnly } = splitHostOnly(membership.attributes)
  const sharedJson = JSON.stringify(shared)
  const hostOnlyJson = JSON.stringify(hostOnly)
  useEffect(() => {
    if (connected && sharedJson !== '{}') {
      void localParticipant.setAttributes(JSON.parse(sharedJson)).catch(() => {})
    }
  }, [connected, sharedJson, localParticipant])
  const hostSid = useRemoteParticipant(HOST_IDENTITY)?.sid
  useEffect(() => {
    if (membership.role !== 'guest' || !connected || !hostSid || hostOnlyJson === '{}') return
    void sendToHost(room, JSON.parse(hostOnlyJson)).catch(() => {})
  }, [membership.role, connected, hostSid, hostOnlyJson, room])

  const hostPath = host.path
  useEffect(() => {
    if (membership.role !== 'guest' || !hostPath || location === hostPath) return
    // The path is whatever the host's client published: follow it only inside
    // the group's own tour (the host side already publishes just those).
    if (!isTourLocation(hostPath, membership.tourId)) return
    if (
      isQuizLocation(hostPath, membership.tourId) &&
      isQuizLocation(location, membership.tourId)
    ) {
      return
    }
    router.replace(followHref(hostPath, lng, pathname, search) as Route, { scroll: false })
  }, [membership.role, membership.tourId, hostPath, location, lng, pathname, search, router])

  return null
}

/**
 * Why joining the room failed. A transient token/server failure must not
 * strand a reloading host offline: only an explicitly missing or ended room
 * ends the membership (`ended`), a refusal (another 4xx) won't change by
 * asking again (`refused`), and 5xx/429 are worth retrying (`retry`).
 */
async function connectFailure(code: string, error: unknown) {
  const ended = await fetch(`/api/rooms/${code}`, { cache: 'no-store' }).then(
    (response) => response.status === 404 || response.status === 410,
    () => false,
  )
  if (ended) return 'ended'
  return isRetryableTokenError(error) ? 'retry' : 'refused'
}
