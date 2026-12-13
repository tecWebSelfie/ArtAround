/**
 * Tiny in-memory limiter for the AI routes (`/api/assistant`, `/api/speech`,
 * `/api/expand`, `/api/plan-tour`, `/api/transcribe`), which call paid speech and
 * language APIs, the group room routes (`/api/rooms`, `/api/rooms/token`) and
 * sign-in (`allowSignIn`): at most `limit` requests per client IP and route
 * per minute. Per server instance only; enough for one deployment. No
 * `server-only` guard: the Payload config imports it (Users), and the seed
 * bundles that config outside Next.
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

/** Anything with request headers: a route's `Request`, or Payload's `req`. */
type WithHeaders = { headers: Headers; url?: string }

/** This machine: Next writes the socket address when no proxy sent the header. */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

/**
 * The client's IP, or 'local' when it isn't known: no proxy configured, or a
 * request from this machine itself (development, CI, the boot's own checks).
 * Next fills `x-forwarded-for` with the socket address only when the request
 * has none, so behind the proxy the header is the proxy's.
 */
function clientIp(request: WithHeaders) {
  if (TRUSTED_PROXIES === 0) return 'local'
  const hops = (request.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean)
  const ip = hops.at(-TRUSTED_PROXIES)
  return ip && !LOOPBACK.has(ip) ? ip : 'local'
}

export function allowRequest(request: WithHeaders, limit: number, bucket?: string) {
  const ip = clientIp(request)
  // Counted per route, so many expansions don't use up the tour planner's budget.
  // A route whose path carries a secret guess (`/api/rooms/{code}`) passes a fixed
  // `bucket`, or each guessed code would get its own budget and nothing would be limited.
  const key = `${ip} ${bucket ?? new URL(request.url ?? '/', 'http://local').pathname}`
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= limit) return false
  recent.push(now)
  hits.set(key, recent)
  return true
}

/**
 * Sign-in attempts a client may make per minute: a whole class behind one
 * school Wi-Fi signs in at once, while guessing passwords at this pace stays
 * hopeless.
 */
const SIGN_INS_PER_MINUTE = 30

/**
 * Sign-in attempts per client IP, in place of Payload's per-account lockout,
 * which let anyone lock any account (N60). Without a known IP (no proxy in
 * front) clients can't be told apart, and one shared budget would lock
 * everybody out: nothing is limited then.
 */
export function allowSignIn(request: WithHeaders) {
  if (clientIp(request) === 'local') return true
  return allowRequest(request, SIGN_INS_PER_MINUTE, 'sign-in')
}
