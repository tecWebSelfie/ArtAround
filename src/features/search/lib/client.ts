/**
 * Search: the one Typesense client (server side only; the browser never holds a
 * key). Not marked `server-only` because the reindex script and Payload hooks
 * run outside Next's React tree. Guide: docs/search.md.
 */
import { Client } from 'typesense'

/**
 * The one Typesense client: Typesense Cloud in deployments, the compose
 * `typesense` node of `pnpm services:start` locally and in CI, both named by
 * the same TYPESENSE_* variables (.env.example).
 *
 * Every read and write goes through the Next server (server components, route
 * handlers, Payload hooks): the browser never talks to Typesense and no key is
 * ever exposed with a `NEXT_PUBLIC_` prefix. `TYPESENSE_API_KEY` is the admin
 * key of the cluster.
 *
 * There is no fallback in code: without `TYPESENSE_HOST` and
 * `TYPESENSE_API_KEY` the search is reported as unavailable instead of quietly
 * querying a Docker container. Reads then surface an error and writes are
 * skipped (a Payload save must still succeed without search).
 *
 * Not marked `server-only`: the reindex script and Payload hooks run outside
 * Next's React server tree. Never import it from a client component.
 */
export const SEARCH_COLLECTION_NAME = process.env.TYPESENSE_COLLECTION ?? 'artaround'

/** The two variables without which there is no cluster to talk to. */
export function isTypesenseConfigured() {
  return Boolean(process.env.TYPESENSE_HOST && process.env.TYPESENSE_API_KEY)
}

/**
 * Hybrid (semantic) search, opt-in: `TYPESENSE_SEMANTIC=true` adds the
 * auto-embedded field to the schema (`schema.ts`) and the vector side to every
 * text query (`query.ts`). Off by default because its built-in model needs
 * ~1.2 GB of RAM on the node and minutes to download on first use: CI and a
 * small cluster stay keyword-only. Schema and query read the same flag, so
 * turning it on (or off) needs a reindex, which the standalone boot runs at
 * every start (docs/search.md).
 */
export function isSemanticSearchEnabled() {
  return process.env.TYPESENSE_SEMANTIC === 'true'
}

/** Thrown by every read when the cluster is missing or unreachable. */
class SearchUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'SearchUnavailableError'
  }
}

let client: Client | null = null

export function typesense() {
  if (!isTypesenseConfigured()) {
    throw new SearchUnavailableError(
      'Typesense is not configured: set TYPESENSE_HOST and TYPESENSE_API_KEY.',
    )
  }
  client ??= new Client({
    nodes: [
      {
        host: process.env.TYPESENSE_HOST as string,
        // Typesense Cloud speaks HTTPS on 443; a self-hosted cluster can pass
        // other values through the environment.
        port: Number(process.env.TYPESENSE_PORT ?? 443),
        protocol: process.env.TYPESENSE_PROTOCOL ?? 'https',
      },
    ],
    apiKey: process.env.TYPESENSE_API_KEY as string,
    connectionTimeoutSeconds: 3,
    numRetries: 1,
    retryIntervalSeconds: 0.2,
    logLevel: 'warn',
  })
  return client
}

export function searchCollection() {
  return typesense().collections<Record<string, unknown>>(SEARCH_COLLECTION_NAME)
}
