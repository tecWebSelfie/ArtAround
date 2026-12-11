import { expect, test } from '@playwright/test'
import { RoomServiceClient } from 'livekit-server-sdk'
import { createHash } from 'node:crypto'

/**
 * Nightly QA 2026-12-04, group tours (C4): host variant of N54. The token of
 * `POST /api/rooms/token` is valid 6 h and only names the room by its CODE
 * (`groupToken`, src/features/group-tours/lib/group-room.ts), not by the room instance. A group
 * with a chosen name ("Fenice rossa") can be opened again as soon as the
 * first one ended (same code). The HOST token (identity `host`) of the ended
 * group still joins the new group, so its holder is the new group's host in
 * everybody's eyes ("Guests trust only the participant whose identity is
 * host"): its `path` / `quiz` attributes move the guests of a group whose
 * host key it never had. (A guest token joining a later group is N54.)
 *
 * Expected: a token minted for an ended room cannot join a later room, so no
 * participant with identity `host` appears in room B.
 * Actual: the stale token connects and `host` is listed in room B.
 *
 * Fixed (2026-12-10, maintainer's choice): each group has its own LiveKit
 * room, `<code>-<random>`, so the stale token names A's room, not B's. Room B
 * is found by its metadata (the hash of B's host key).
 */
test.setTimeout(120_000)
const svc = new RoomServiceClient('http://localhost:7880', 'devkey', 'secret')
const UMD = 'node_modules/livekit-client/dist/livekit-client.umd.js'

test('a host token of an ended group does not become host of the next group of that name', async ({
  browser,
}) => {
  const origin = process.env.NIGHTLY_BASE_URL ?? 'http://localhost:3000'
  const ip = () => ({
    'x-forwarded-for': `10.97.${Math.floor(Math.random() * 250)}.${Date.now() % 250}`,
  })
  const tour = (
    await (
      await fetch(`${origin}/api/tours?where[visitableStops][greater_than]=1&limit=1&depth=0`)
    ).json()
  ).docs[0].id
  const open = async (name: string) =>
    (await (
      await fetch(`${origin}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...ip() },
        body: JSON.stringify({ tourId: tour, name: 'Anna', groupName: name }),
      })
    ).json()) as { code: string; hostKey: string }
  const groupName = `qa1204 reuse ${Date.now() % 100000}`
  const a = await open(groupName)
  const tokenRes = await fetch(`${origin}/api/rooms/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Host-Key': a.hostKey,
      'X-Guest-Id': 'qa1204-host-dev',
      ...ip(),
    },
    body: JSON.stringify({ room_name: a.code, participant_name: 'Anna' }),
  })
  const stale = (await tokenRes.json()) as { server_url: string; participant_token: string }
  // The first group ends; the same name is opened again by someone else.
  await fetch(`${origin}/api/rooms/${a.code}`, {
    method: 'DELETE',
    headers: { 'X-Host-Key': a.hostKey },
  })
  const b = await open(groupName)
  expect(b.code).toBe(a.code)
  expect(b.hostKey).not.toBe(a.hostKey)
  const page = await browser.newPage()
  try {
    await page.goto(`${origin}/api/rooms/${b.code}`)
    await page.addScriptTag({ path: UMD })
    await page.evaluate(
      async ({ url, token }) => {
        // oxlint-disable-next-line typescript/no-explicit-any -- UMD global of the injected script
        const room = new (window as any).LivekitClient.Room()
        await room.connect(url, token).catch(() => {})
        // oxlint-disable-next-line typescript/no-explicit-any
        await room.localParticipant?.setAttributes({ path: '/evil' }).catch(() => {})
      },
      { url: stale.server_url, token: stale.participant_token },
    )
    await page.waitForTimeout(1_000)
    const hashB = createHash('sha256').update(b.hostKey).digest('hex')
    const [roomB] = (await svc.listRooms()).filter(
      (r) => r.name.startsWith(`${b.code}-`) && r.metadata.includes(hashB),
    )
    expect(roomB).toBeDefined()
    const identities = (await svc.listParticipants(roomB!.name)).map((p) => p.identity)
    expect(identities).not.toContain('host')
  } finally {
    await fetch(`${origin}/api/rooms/${b.code}`, {
      method: 'DELETE',
      headers: { 'X-Host-Key': b.hostKey },
    })
    for (const room of await svc.listRooms()) {
      if (room.name.startsWith(`${b.code}-`)) await svc.deleteRoom(room.name).catch(() => {})
    }
    await page.close()
  }
})
