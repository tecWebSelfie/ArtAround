import { describe, expect, it } from 'vitest'
import { call } from './helpers'

/**
 * Nightly QA 2026-11-30, group tours (C3): a join link or QR with a broken
 * percent escape (`/en/room/%zz`, a truncated paste of a UTF-8 code such as
 * `%E0%A4%A`) answers 500 Internal Server Error instead of "this group has
 * ended" (404 / 200 join page). `RoomPage` runs `decodeURIComponent(raw)` on a
 * param Next already decoded, and the API route parses the same way; the same
 * 500 shows on `/en/museum/%zz`.
 *
 * Expected behavior: any malformed code is simply an unknown group (4xx or
 * the "group has ended" page), never a 5xx.
 */
describe('a room code with a malformed percent escape', () => {
  for (const path of ['/en/room/%zz', '/en/room/%E0%A4%A', '/api/rooms/%zz', '/en/museum/%zz']) {
    it(`${path} is not a server error`, async () => {
      const res = await call('GET', path)
      expect(res.status).toBeLessThan(500)
    })
  }
})
