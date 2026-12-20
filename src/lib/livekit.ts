import 'server-only'

import { RoomServiceClient } from 'livekit-server-sdk'

/**
 * LiveKit server settings shared by every token route: group rooms
 * (`src/features/group-tours/lib/group-room.ts`) and the conversational
 * audio guide (`src/features/assistant/lib/guide-room.ts`). Throws when
 * the deployment has no LiveKit, so a route answers 503 instead of minting
 * a token nobody can use.
 */
export function livekitConfig() {
  const url = process.env.LIVEKIT_URL
  const key = process.env.LIVEKIT_API_KEY
  const secret = process.env.LIVEKIT_API_SECRET
  if (!url || !key || !secret) throw new Error('LiveKit is not configured')
  return { url, key, secret }
}

let service: RoomServiceClient | undefined
/** One client per server process (it rewrites the `ws(s)://` URL to HTTP itself). */
export function roomService() {
  if (!service) {
    const { url, key, secret } = livekitConfig()
    service = new RoomServiceClient(url, key, secret)
  }
  return service
}
