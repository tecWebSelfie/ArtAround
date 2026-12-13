/**
 * `POST /api/rooms/token`: LiveKit token for a group room (host via `X-Host-Key`,
 * guest via a hashed `X-Guest-Id`) and sets the group cookie. Feature: Group
 * tours (docs/group-tours.md), used by `GroupConnection` as a `TokenSource`.
 */

import { GroupName, HOST_IDENTITY, ROOM_CODE_PATTERN } from '@/features/group-tours/lib/group'
import { findGroupRoom, groupToken, isHostKey } from '@/features/group-tours/lib/group-room'
import { allowRequest } from '@/lib/rate-limit'
import {
  GROUP_TOUR_COOKIE,
  GROUP_TOUR_TOKEN_HOURS,
  signGroupTourToken,
} from '@/features/permissions/lib/visibility'
import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { z } from 'zod'

/**
 * Token endpoint for group rooms, in LiveKit's standard endpoint format so the
 * browser uses `TokenSource.endpoint` (GroupProvider): the request body names
 * the room (the group code) and the participant; the response has
 * `server_url` and `participant_token`.
 *
 * Two headers say who is joining: `X-Host-Key` (only the host's device has
 * it) joins as the host; otherwise `X-Guest-Id`, a random id the device keeps,
 * so a reload is the same guest rather than a new one. Every participant sees
 * the others' identities, so a guest's is a hash of that id, never the id:
 * another device that reads it cannot ask for a token with it and take the
 * guest's place (N3).
 *
 * Joining also sets the group cookie (`src/features/permissions/lib/visibility.ts`): a signed,
 * short-lived token naming the room's tour, so the guests — who have no
 * account — can read a private class visit and its private contents.
 */

const Body = z.object({
  room_name: z.string().regex(ROOM_CODE_PATTERN),
  participant_name: GroupName,
})
const GuestId = z.string().regex(/^[\w-]{8,64}$/)

/** A guest's public identity: a hash of its secret device id. */
const guestIdentity = (deviceId: string) =>
  `guest-${createHash('sha256').update(deviceId).digest('hex').slice(0, 32)}`

export async function POST(request: Request) {
  if (!allowRequest(request, 30)) return NextResponse.json({ error: 'busy' }, { status: 429 })
  const body = Body.safeParse(await request.json().catch(() => null))
  const guestId = GuestId.safeParse(request.headers.get('X-Guest-Id'))
  if (!body.success || !guestId.success) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }
  const code = body.data.room_name
  try {
    const room = await findGroupRoom(code)
    if (!room) return NextResponse.json({ error: 'ended' }, { status: 404 })
    const host = isHostKey(room, request)
    const { serverUrl, token } = await groupToken(room, {
      identity: host ? HOST_IDENTITY : guestIdentity(guestId.data),
      name: body.data.participant_name,
    })
    const response = NextResponse.json(
      { server_url: serverUrl, participant_token: token },
      { headers: { 'Cache-Control': 'no-store' } },
    )
    const groupCookie = await signGroupTourToken(room.tourId, code)
    if (groupCookie) {
      response.cookies.set(GROUP_TOUR_COOKIE, groupCookie, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: GROUP_TOUR_TOKEN_HOURS * 3600,
      })
    }
    return response
  } catch (error) {
    console.error('Could not join a group room', error)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
