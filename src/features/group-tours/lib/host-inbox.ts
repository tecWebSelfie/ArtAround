'use client'

import { HOST_IDENTITY, HOST_ONLY_KEYS, HOST_ONLY_TOPIC } from '@/features/group-tours/lib/group'
import { useRoomContext } from '@livekit/components-react'
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client'
import { useCallback, useSyncExternalStore } from 'react'

/**
 * What guests send to the host alone (`HOST_ONLY_KEYS`: quiz result token,
 * reading requests), received on the host's device. Guests send their values
 * as a data message addressed to the host (GroupSync), again every time the
 * host connects, so a host who reloads gets everything back.
 *
 * The inbox lives as long as the room (GroupConnection starts it), not as
 * long as a component: the quiz board and the group panel mount later than
 * the messages arrive. The sender's identity is set by LiveKit, so a guest
 * can only fill its own entry.
 */

type Values = Record<string, string>
type Inbox = { values: ReadonlyMap<string, Values>; listeners: Set<() => void> }

const inboxes = new WeakMap<Room, Inbox>()
const EMPTY: ReadonlyMap<string, Values> = new Map()
/** Longest value kept: a result token is short, requests are at most 60 small entries. */
const MAX_VALUE_LENGTH = 8_000

function inboxOf(room: Room) {
  let inbox = inboxes.get(room)
  if (!inbox) {
    inbox = { values: EMPTY, listeners: new Set() }
    inboxes.set(room, inbox)
  }
  return inbox
}

/** The keys this inbox accepts from a message, as strings of a sane length. */
function readMessage(payload: Uint8Array): Values | null {
  try {
    const message = JSON.parse(new TextDecoder().decode(payload)) as unknown
    if (typeof message !== 'object' || message === null) return null
    const values: Values = {}
    for (const key of HOST_ONLY_KEYS) {
      const value = (message as Record<string, unknown>)[key]
      if (typeof value === 'string' && value.length <= MAX_VALUE_LENGTH) values[key] = value
    }
    return values
  } catch {
    return null
  }
}

/** Starts collecting guests' messages on the host's room; returns the cleanup. */
export function receiveGuestMessages(room: Room) {
  const inbox = inboxOf(room)
  const onData = (
    payload: Uint8Array,
    participant?: RemoteParticipant,
    _kind?: unknown,
    topic?: string,
  ) => {
    if (topic !== HOST_ONLY_TOPIC || !participant) return
    const values = readMessage(payload)
    if (!values) return
    inbox.values = new Map(inbox.values).set(participant.identity, values)
    for (const listener of inbox.listeners) listener()
  }
  room.on(RoomEvent.DataReceived, onData)
  return () => {
    room.off(RoomEvent.DataReceived, onData)
  }
}

/** The host's inbox, by guest identity; re-renders when a guest sends something. */
export function useHostInbox(): ReadonlyMap<string, Values> {
  const room = useRoomContext()
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = inboxOf(room)
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    [room],
  )
  return useSyncExternalStore(
    subscribe,
    () => inboxOf(room).values,
    () => EMPTY,
  )
}

/** Sends this guest's host-only values to the host. */
export function sendToHost(room: Room, values: Values) {
  return room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(values)), {
    reliable: true,
    destinationIdentities: [HOST_IDENTITY],
    topic: HOST_ONLY_TOPIC,
  })
}
