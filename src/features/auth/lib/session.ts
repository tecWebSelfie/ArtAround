/**
 * Auth, server-only: `getSession`, `requireUser` and `asViewer` for pages and route
 * handlers. Read documents with `asViewer()` so Local API calls apply the visitor's
 * own permissions (paid bodies, private fields); without it they bypass access control.
 */

import 'server-only'

import config from '@/payload.config'
import type { User } from '@/payload-types'
import type { Route } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { docPermissions } from '@/features/permissions/lib/doc-access'
import { sameSitePath } from '@/lib/same-site-path'
import { createLocalReq, getPayload, NotFound, type SanitizedCollectionPermission } from 'payload'
import { cache } from 'react'

/**
 * Server-side session for frontend pages.
 *
 * Local API calls bypass access control by default, which would leak paid
 * bodies and private fields. Every page read made on behalf of a visitor goes
 * through `asViewer` (`user` + `overrideAccess: false`), so pages see exactly
 * what REST would return to the same visitor.
 */
export const getSession = cache(async () => {
  // The request headers come first on purpose: during `next build`, reading
  // them bails the shell prerender out to dynamic rendering BEFORE the
  // database connection is attempted, so a build environment without a
  // reachable MongoDB does not fail here (see docs/standalone-deploy.md).
  // At runtime the order changes nothing.
  const requestHeaders = await headers()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: requestHeaders })
  // MCP API keys can authenticate too; frontend pages only care about users.
  const viewer =
    user && user.collection === 'users' ? (user as User & { collection: 'users' }) : null
  return { payload, user: viewer }
})

/**
 * Editing pages need a signed-in visitor: anonymous ones are sent to sign in
 * and come back to `returnTo` afterwards.
 */
export async function requireUser(lng: string, returnTo: string) {
  const { user } = await getSession()
  if (!user) redirect(`/${lng}/login?next=${encodeURIComponent(returnTo)}` as Route)
  return user
}

/**
 * The sign-in and sign-up pages have nothing to offer who is signed in already
 * (in another tab): on to the page they were asked from (`?next=`, same-site
 * paths only), else to their profile.
 */
export async function leaveIfSignedIn(lng: string, next: string | string[] | undefined) {
  const { user } = await getSession()
  if (!user) return
  const path = sameSitePath(typeof next === 'string' ? next : null)
  redirect((path ?? `/${lng}/user/${user.id}`) as Route)
}

/** Local API options that apply the visitor's own permissions. */
export async function asViewer() {
  const { user } = await getSession()
  return { user, overrideAccess: false as const }
}

type PermissionSlug = 'museums' | 'objects' | 'contents' | 'tours' | 'users'

/**
 * Per-document permissions for the current visitor, computed by Payload from
 * the same access functions that guard writes (`docPermissions`). Pages use
 * it to decide which edit affordances to show, so the UI can never drift from
 * the server rules.
 */
const getDocPermissions = cache(
  async (collection: PermissionSlug, id: string): Promise<SanitizedCollectionPermission | null> => {
    const { payload, user } = await getSession()
    if (!user) return null
    const req = await createLocalReq({ user }, payload)
    // A missing document grants nothing: callers render their own 404 instead
    // of crashing on Payload's `NotFound` (e.g. a deleted tour's editor).
    return docPermissions(req, collection, id).catch((error: unknown) => {
      if (error instanceof NotFound) return null
      throw error
    })
  },
)

/** Whether the visitor may perform `operation` on the document (and, optionally, a field). */
export async function can(
  collection: PermissionSlug,
  id: string,
  operation: 'update' | 'delete',
  field?: string,
): Promise<boolean> {
  const permissions = await getDocPermissions(collection, id)
  if (!permissions?.[operation]) return false
  if (operation === 'update' && field) {
    // Sanitized permissions collapse "everything allowed" to `true` and omit denied keys.
    const fields = permissions.fields
    if (fields === true) return true
    const entry = fields?.[field]
    return entry === true || Boolean(entry?.update)
  }
  return true
}
