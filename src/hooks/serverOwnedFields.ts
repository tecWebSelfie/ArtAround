/**
 * Permissions: `beforeValidate` hook that drops client-sent `createdAt`, `updatedAt` and
 * `createdBy` (N14), so ownership and the search browsing order stay server-owned.
 * Installed on every collection by `plugins/requestGuards.ts`; seeds and super admins bypass.
 */

import { isSuperAdmin } from '@/access/museumRoles'
import type { CollectionBeforeValidateHook } from 'payload'

/**
 * Keeps `createdAt` / `updatedAt` and `createdBy` server-owned for user-driven
 * writes.
 *
 * `createdBy` is the RBAC plugin's ownership field, which several access rules
 * are built on (quiz questions, objects): a client value would let a user
 * record somebody else as the creator (N14). Dropped here, the plugin's own
 * hook stamps the caller on create and an update keeps the stored value.
 *
 * Payload accepts both timestamps from the request body, and the search index
 * copies `createdAt` into `source_created_at`, the last key of the browsing
 * order (src/features/search/lib/query.ts): an author sending `createdAt: "2099-..."`
 * would pin their card at the top of every empty-query listing (or bury it).
 * Dropping the keys lets Payload stamp "now" on create and leave the stored
 * value alone on update.
 *
 * Trusted Local API calls without a user (seed, jobs) and super admins are
 * left untouched, so seeds can still backdate documents on purpose.
 */
export const serverOwnedFields: CollectionBeforeValidateHook = ({ data, req }) => {
  if (data && req.user && !isSuperAdmin(req)) {
    delete data.createdAt
    delete data.updatedAt
    delete data.createdBy
  }
  return data
}
