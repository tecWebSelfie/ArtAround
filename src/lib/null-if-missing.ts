import { Forbidden, NotFound } from 'payload'

/**
 * For `payload.findByID(…).catch(nullIfMissing)`: `null` for a document that
 * doesn't exist (a stale, mistyped or deleted id) or that the visitor may not
 * read. Anything else, such as a database that doesn't answer, keeps
 * propagating: read as "missing", it showed "page not found" (a 404) for a
 * museum or a work that is still there.
 */
export function nullIfMissing(error: unknown): null {
  if (error instanceof NotFound || error instanceof Forbidden) return null
  throw error
}
