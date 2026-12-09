import { isSuperAdmin } from '@/access/museumRoles'
import type { CollectionBeforeValidateHook, Config } from 'payload'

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

/**
 * Installs `serverOwnedTimestamps` first in every collection's `beforeValidate`
 * (users included: their row is indexed too), plugin collections included
 * when registered after them, so no collection can forget it. Payload's own
 * internal collections are added after plugins and stay as they are.
 */
export const serverOwnedTimestampsPlugin = (config: Config): Config => ({
  ...config,
  collections: config.collections?.map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      beforeValidate: [serverOwnedTimestamps, ...(collection.hooks?.beforeValidate ?? [])],
    },
  })),
})
