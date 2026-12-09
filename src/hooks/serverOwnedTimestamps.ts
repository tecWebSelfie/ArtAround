import { isSuperAdmin } from '@/access/museumRoles'
import type { CollectionBeforeValidateHook } from 'payload'

/**
 * Keeps `createdAt` / `updatedAt` server-owned for user-driven writes.
 *
 * Payload accepts both timestamps from the request body, and the search index
 * copies `createdAt` into `source_created_at`, the last key of the browsing
 * order (src/lib/search/query.ts): an author sending `createdAt: "2099-..."`
 * would pin their card at the top of every empty-query listing (or bury it).
 * Dropping the keys lets Payload stamp "now" on create and leave the stored
 * value alone on update.
 *
 * Trusted Local API calls without a user (seed, jobs) and super admins are
 * left untouched, so seeds can still backdate documents on purpose.
 */
export const serverOwnedTimestamps: CollectionBeforeValidateHook = ({ data, req }) => {
  if (!data || !req.user || isSuperAdmin(req)) return data
  delete data.createdAt
  delete data.updatedAt
  return data
}
