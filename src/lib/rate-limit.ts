import 'server-only'

/**
 * Tiny in-memory limiter for the AI routes (`/api/assistant`, `/api/speech`,
 * `/api/expand`, `/api/plan-tour`, `/api/transcribe`), which call paid speech and
 * language APIs, and the group room routes (`/api/rooms`, `/api/rooms/token`):
 * at most `limit` requests per client IP and route per minute. Per server
 * instance only; enough for one deployment.
 */
const WINDOW_MS = 60_000
const hits = new Map<string, number[]>()

/**
 * Reverse proxies in front of the app (`TRUSTED_PROXY_COUNT`, default 1; 0
 * when nothing sits in front, as in CI). Each appends the address it received
 * the request from to `X-Forwarded-For`, so the client's IP is the entry the
 * nearest trusted proxy wrote, counted from the right: the entries to its
 * left are whatever the client sent and could be anything (N10). Route
 * handlers don't see the connection's address, so with no proxy every caller
 * shares one budget.
 */
const TRUSTED_PROXIES = Math.max(0, Math.floor(Number(process.env.TRUSTED_PROXY_COUNT ?? 1) || 0))

function clientIp(request: Request) {
  if (TRUSTED_PROXIES === 0) return 'local'
  const hops = (request.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean)
  return hops.at(-TRUSTED_PROXIES) || 'local'
}

export function allowRequest(request: Request, limit: number, bucket?: string) {
  const ip = clientIp(request)
  // Counted per route, so many expansions don't use up the tour planner's budget.
  // A route whose path carries a secret guess (`/api/rooms/{code}`) passes a fixed
  // `bucket`, or each guessed code would get its own budget and nothing would be limited.
  const key = `${ip} ${bucket ?? new URL(request.url).pathname}`
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= limit) return false
  recent.push(now)
  hits.set(key, recent)
  return true
}
