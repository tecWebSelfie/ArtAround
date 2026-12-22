/**
 * Payload collections `users` (the auth collection), `user-museum-memberships` (a
 * user's one role per museum) and `usersPropics`. Holds sign-up hardening and session
 * invalidation on password change. Features: Auth, Profile, Permissions
 * (docs/permissions-and-editing.md).
 */

import { LISTED_TOURS } from '@/features/permissions/lib/visibility'
import {
  anyone,
  asId,
  canManage,
  forgetMuseumRoles,
  isSuperAdmin,
  rankIn,
  superAdminOnly,
} from '@/access/museumRoles'
import {
  MUSEUM_FUNCTION_CURATOR,
  MUSEUM_FUNCTION_DIRECTOR,
  MUSEUM_FUNCTION_NONE,
  MUSEUM_FUNCTION_VERIFIED,
  type MuseumRole,
} from '@/fields/MuseumFunction'
import { User as UserType } from '@/payload-types'
import { anonymiseAttemptsOfDeletedUser } from '@/features/quiz/lib/quiz-ownership'
import { searchSyncAfterChange, searchSyncAfterDelete } from '@/features/search/lib/sync'
import { RASTER_IMAGE_MIME_TYPES } from '@/fields/inertUpload'
import { allowSignIn } from '@/lib/rate-limit'
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  usernameProblem,
} from '@/features/auth/lib/username'
import { BIO_MAX_LENGTH, NAME_MAX_LENGTH } from '@/features/auth/lib/profile-limits'
import { username } from 'payload/shared'
import type {
  Access,
  CollectionAfterChangeHook,
  CollectionAfterErrorHook,
  CollectionAfterLoginHook,
  CollectionAfterReadHook,
  CollectionBeforeChangeHook,
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  FieldAccess,
  FieldHook,
  PayloadRequest,
} from 'payload'
import { APIError, AuthenticationError, GroupField, LockedAuth, TypeWithID } from 'payload'

import { operationOf } from '@/hooks/operationOf'
import { nameTakenEmail } from '@/hooks/nameTakenEmail'
import { sanitizePublicSignup } from '@/hooks/sanitizePublicSignup'
import { enforcePasswordLength } from '@/hooks/enforcePasswordLength'

const USERS_COLLECTION_SLUG = 'users'

interface WithNameFields extends TypeWithID {
  firstName: string
  lastName: string
}

type NameFieldHook<R> = FieldHook<WithNameFields, R, WithNameFields>

/**
 * Trims a name before `required` checks it: the form trimmed, the REST API
 * didn't, so a name of only spaces passed and a profile read "   ".
 */
const trimName: NameFieldHook<unknown> = ({ value }) =>
  typeof value === 'string' ? value.trim() : value

const nameFieldsGroup: GroupField = {
  name: 'name',
  type: 'group',
  required: false,
  fields: [
    {
      name: 'firstName',
      type: 'text',
      required: true,
      maxLength: NAME_MAX_LENGTH,
      hooks: { beforeValidate: [trimName] },
    },
    {
      name: 'lastName',
      type: 'text',
      required: true,
      maxLength: NAME_MAX_LENGTH,
      hooks: { beforeValidate: [trimName] },
    },
    {
      name: 'fullName',
      type: 'text',
      virtual: true,
      required: true,
      hooks: {
        afterRead: [
          ({ siblingData }) =>
            [siblingData.firstName, siblingData.lastName].filter(Boolean).join(' '),
        ] satisfies NameFieldHook<string>[],
      },
    },
  ],
}

// Profiles are public (social-like browsing of creators), but every user only
// edits their own document. Super admins manage everyone from the admin panel.
const selfOrSuperAdmin: Access = ({ req }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  return { id: { equals: req.user.id } }
}

const sameUser = (req: PayloadRequest, id: string | number | null | undefined) =>
  Boolean(req.user) && id != null && String(req.user!.id) === String(id)

/**
 * Field-level read access of the private auth fields (`email`, `sessions`).
 *
 * Payload evaluates it in two places: with the document, to strip the field
 * from a response, and WITHOUT one (`getEntityPermissions({ fetchData: false })`)
 * to validate `where` / `sort` paths, which is what makes a filter on an
 * unreadable field a 400 on every API (REST, GraphQL, count, relation paths such
 * as `author.email`). A filter reveals the value as much as a response does, so
 * without a document only a super admin passes. Field access can only answer
 * yes or no, never "only for my own row", so not even a signed-in visitor may
 * filter on their own email (they read it from `/users/me` instead).
 */
const selfOrAdminField: FieldAccess = ({ req, doc }) =>
  isSuperAdmin(req) || (doc != null && sameUser(req, (doc as { id?: string | number }).id))

// Defence in depth for the email. Field access (`selfOrAdminField` on the
// redeclared `email` below) already strips it from every access-checked read,
// but Local API calls default to `overrideAccess: true`, which skips field
// access: server code that forgets `overrideAccess: false` would otherwise
// hand other people's emails to a page. This hook keeps the email out of those
// reads too. It cannot protect `where` (that is what the field access does).
const hidePrivateFields: CollectionAfterReadHook<UserType> = ({ doc, req }) => {
  if (!sameUser(req, doc.id) && !isSuperAdmin(req)) delete doc.email
  return doc
}

/**
 * The RBAC plugin adds `isSuperAdmin`, `roles` and `parent` to this collection
 * without field-level access, so self-update through REST could escalate.
 * Strip them unless a super admin (or a trusted Local API call without user,
 * e.g. the seed) is writing.
 */
const protectPrivilegedFields: CollectionBeforeChangeHook = ({ data, req, originalDoc }) => {
  if (!req.user || isSuperAdmin(req)) return data
  for (const field of ['isSuperAdmin', 'roles', 'parent'] as const) {
    if (originalDoc) data[field] = originalDoc[field]
    else delete data[field]
  }
  return data
}

/** Sign-in attempts per client IP (`allowSignIn`), 429 past the budget. */
const limitSignIns: CollectionBeforeOperationHook = (hookArgs) => {
  const { args, req } = hookArgs
  if (operationOf(hookArgs) === 'login' && !allowSignIn(req)) {
    throw new APIError('Too many sign-in attempts. Try again in a minute.', 429, null, true)
  }
  return args
}

/**
 * Every failed sign-in gets the same answer (N60): Payload's messages differ
 * between an existing and an unknown username, and a locked account had its
 * own, so they told anyone which usernames and emails are registered.
 */
const SIGN_IN_FAILED = 'The username, email or password is incorrect.'
const sameSignInFailure: CollectionAfterErrorHook = ({ error }) => {
  if (!(error instanceof AuthenticationError) && !(error instanceof LockedAuth)) return
  return { response: { errors: [{ message: SIGN_IN_FAILED }] }, status: 401 }
}

/** Auth fields this file writes, besides the generated `User` type. */
type AuthState = {
  hash?: string
  salt?: string
  resetPasswordToken?: string | null
  resetPasswordExpiration?: string | null
  sessions?: { id: string }[] | null
}

/**
 * A pending password-reset link stops working once the user proves they hold
 * the account: on sign-in here, on a password change in `endOtherSessions`
 * (N61). An old reset mail can't take the account over afterwards.
 */
const forgetResetToken: CollectionAfterLoginHook = async ({ req, user }) => {
  const state = user as AuthState
  if (!state.resetPasswordToken && !state.resetPasswordExpiration) return user
  await req.payload.db.updateOne({
    collection: USERS_COLLECTION_SLUG,
    id: user.id,
    data: { resetPasswordToken: null, resetPasswordExpiration: null },
    req,
  })
  return user
}

/**
 * A new password ends the sessions opened with the old one (N61): a reset is
 * what someone does after a suspected theft, and a stolen session must not
 * survive it. Payload's `reset-password` writes the user straight to the
 * database after `beforeValidate` (with the new `hash`, and no
 * `originalDoc`), then opens the new session: here every older one goes. A
 * password change by the signed-in user keeps the session it was made from,
 * and also voids a pending reset link.
 */
const endOtherSessions: CollectionBeforeValidateHook = ({ data, originalDoc, operation, req }) => {
  if (operation !== 'update' || !data) return data
  const state = data as AuthState & { password?: string }
  if (!originalDoc && state.hash && state.salt) {
    state.sessions = []
    return data
  }
  if (!state.password || !originalDoc) return data
  const current = (req.user as { _sid?: string } | null)?._sid
  state.sessions = ((originalDoc as AuthState).sessions ?? []).filter(({ id }) => id === current)
  state.resetPasswordToken = null
  state.resetPasswordExpiration = null
  return data
}

export const Users: CollectionConfig = {
  slug: USERS_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'username',
  },
  auth: {
    // Visitors can authenticate with either their email or their username.
    // `allowEmailLogin` is required: with a plain `loginWithUsername: true`
    // Payload disables email-based login and only accepts `username`.
    loginWithUsername: {
      allowEmailLogin: true,
    },
    // No per-account lockout: five wrong passwords from anyone locked any
    // account for ten minutes, renewably, and the lock message told which
    // accounts exist (N60). Sign-ins are limited per client IP instead
    // (`limitSignIns`).
    maxLoginAttempts: 0,
  },
  access: {
    // Only RBAC super admins may open the Payload admin panel. This is
    // evaluated after authentication, so regular frontend accounts still
    // exist normally but are redirected to the admin login/unauthorized page.
    // Museum staff edit from the frontend (docs/permissions-and-editing.md).
    admin: ({ req }) => isSuperAdmin(req),
    read: anyone,
    // Public sign-up: `sanitizePublicSignup` strips what a visitor may not
    // choose on create, `protectPrivilegedFields` guards later updates.
    create: anyone,
    update: selfOrSuperAdmin,
    delete: selfOrSuperAdmin,
    // Payload's default lets any signed-in user unlock any account, which
    // would let a self-registered attacker clear the brute-force lockout of
    // a victim; only super admins may unlock.
    unlock: superAdminOnly,
  },
  hooks: {
    beforeOperation: [limitSignIns, enforcePasswordLength],
    beforeValidate: [sanitizePublicSignup, nameTakenEmail, endOtherSessions],
    beforeChange: [protectPrivilegedFields],
    afterRead: [hidePrivateFields],
    afterLogin: [forgetResetToken],
    afterError: [sameSignInFailure],
    // Directory entry: display name, username and the museums of their work.
    afterChange: [searchSyncAfterChange('users')],
    afterDelete: [anonymiseAttemptsOfDeletedUser, searchSyncAfterDelete('users')],
  },
  fields: [
    {
      // The auth-injected `username`, redeclared (merged like `email` below)
      // to enforce the rule the sign-up form only checked: the REST API took
      // any username, one character, with spaces, or someone else's email.
      // Payload's own check (required, max length) still runs after ours.
      name: 'username',
      type: 'text',
      validate: (value: string | null | undefined, args: Parameters<typeof username>[1]) => {
        const problem = typeof value === 'string' && value !== '' ? usernameProblem(value) : null
        if (problem === 'too-short') return `Use at least ${USERNAME_MIN_LENGTH} characters.`
        if (problem === 'too-long') return `Use at most ${USERNAME_MAX_LENGTH} characters.`
        if (problem === 'invalid') return 'Use letters, numbers, dots, dashes or underscores only.'
        return username(value, args)
      },
    },
    {
      // The auth-injected `email`, redeclared only to add field access: Payload
      // merges it with its base field (`mergeBaseFields`, a deep merge with
      // ours winning), so `required`, `unique` (the DB index), the
      // lowercase/trim hook and `validate: email` all stay. The access makes the
      // address private to its owner and super admins, in responses AND in
      // `where`/`sort` (see `selfOrAdminField`): no email oracle.
      name: 'email',
      type: 'email',
      access: { read: selfOrAdminField },
    },
    {
      // Same for the session ids Payload keeps on the user. Its base access
      // (`user?.id === doc?.id`) is true for an anonymous query, where both
      // sides are undefined, so `where[sessions.id]` was filterable by anyone.
      name: 'sessions',
      type: 'array',
      access: { read: selfOrAdminField },
      // Sub-fields come from Payload's base field (merged in).
      fields: [],
    },
    nameFieldsGroup,
    { name: 'description', type: 'text', required: false },
    {
      // Reverse of `contents.author`: authorship lives on the content, so
      // creating a content never requires editing the user.
      name: 'authoredContents',
      type: 'join',
      collection: 'contents',
      on: 'author',
      // Two levels, as `authoredTours`: the profile's content carousel needs
      // each content's own pictures populated (a join's default is 1, bare
      // ids). The works it talks about are filled in by the page
      // (`withContentObjects`, src/features/tour-navigation/lib/stop-objects.ts).
      maxDepth: 2,
    },
    {
      // Reverse of `tours.author`, without one visitor's own tours
      // (`LISTED_TOURS`: planned visits, visit copies), like `museums.tours`:
      // a profile lists what its person made to share, on every read of it.
      name: 'authoredTours',
      type: 'join',
      collection: 'tours',
      on: 'author',
      where: LISTED_TOURS,
      // Two levels, as `museums.tours`: the profile's tour deck needs each
      // tour's cover populated (a join's default is 1, bare ids). The page
      // narrows the tours to `TOUR_CARD_POPULATE` (src/features/tours/lib/tour-summary.ts).
      maxDepth: 2,
    },
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'usersPropics',
      required: false,
    },
    {
      name: 'bio',
      type: 'textarea',
      maxLength: BIO_MAX_LENGTH,
      // No default: an English placeholder was stored as every new account's
      // bio, shown on every language and pre-filled in the edit form. The
      // profile says "No bio yet" itself (`UserPage`).
      localized: true,
    },
    {
      // Every per-museum role (director, curator, verified) of this user.
      name: 'memberships',
      type: 'join',
      collection: 'user-museum-memberships',
      on: 'user',
    },
    {
      // Reverse view of the `purchases` collection: everything this user owns.
      name: 'purchases',
      type: 'join',
      collection: 'purchases',
      on: 'user',
      admin: {
        description:
          'Paid content and tours for this user. Read-only — written by the Stripe webhook.',
      },
    },
    {
      // Two levels for all three role joins: `UserBadges` reads each
      // membership's museum. A join's default depth (1) left it a bare id, so
      // the profile fell back to the generic role badge (and a verified-only
      // creator lost the badge entirely).
      name: 'curatorOf',
      type: 'join',
      collection: 'user-museum-memberships',
      on: 'user',
      where: { role: { equals: MUSEUM_FUNCTION_CURATOR } },
      maxDepth: 2,
    },
    {
      name: 'directorOf',
      type: 'join',
      collection: 'user-museum-memberships',
      on: 'user',
      where: { role: { equals: MUSEUM_FUNCTION_DIRECTOR } },
      maxDepth: 2,
    },
    {
      // The verified badge is per museum, granted by its curators/director.
      name: 'verifiedAt',
      type: 'join',
      collection: 'user-museum-memberships',
      on: 'user',
      where: { role: { equals: MUSEUM_FUNCTION_VERIFIED } },
      maxDepth: 2,
    },
    {
      name: 'highestStatus',
      type: 'select',
      virtual: true,
      options: [
        { label: 'Curator', value: MUSEUM_FUNCTION_CURATOR },
        { label: 'Director', value: MUSEUM_FUNCTION_DIRECTOR },
        { label: 'Verified', value: MUSEUM_FUNCTION_VERIFIED },
        { label: 'None', value: MUSEUM_FUNCTION_NONE },
      ],
      hooks: {
        afterRead: [
          ({ siblingData }) => {
            // Determine the highest status based on the user's memberships.
            if (siblingData.directorOf?.docs?.length) return MUSEUM_FUNCTION_DIRECTOR
            if (siblingData.curatorOf?.docs?.length) return MUSEUM_FUNCTION_CURATOR
            if (siblingData.verifiedAt?.docs?.length) return MUSEUM_FUNCTION_VERIFIED
            return MUSEUM_FUNCTION_NONE
          },
        ] as FieldHook<UserType, UserType['highestStatus'], UserType>[],
      },
    },
  ],
}

type MembershipDoc = { user: unknown; museum: unknown; role?: MuseumRole | null }

const currentMembership = (req: PayloadRequest, id: string | number | undefined) =>
  id
    ? (req.payload
        .findByID({ collection: 'user-museum-memberships', id, depth: 0, req })
        .catch(() => null) as Promise<MembershipDoc | null>)
    : Promise.resolve(null)

/**
 * Who may grant / change / revoke a membership, as plain collection access
 * so the frontend uses the SDK's typed CRUD (`payloadSdk.create/update/delete`).
 * Rule (`canManage`): only roles strictly below the actor's rank in that
 * museum, never the actor's own row, never the director seat (super admin).
 */
const createMembership: Access = async ({ req, data }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  const museum = asId(data?.museum)
  if (!museum || asId(data?.user) === String(req.user.id)) return false
  return canManage(await rankIn(req, museum), data?.role ?? null)
}

const updateMembership: Access = async ({ req, id, data }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  const current = await currentMembership(req, id)
  if (!current || asId(current.user) === String(req.user.id)) return false
  // Rows are re-assigned, never moved to another user or museum.
  if (data?.user && asId(data.user) !== asId(current.user)) return false
  if (data?.museum && asId(data.museum) !== asId(current.museum)) return false
  const actor = await rankIn(req, asId(current.museum))
  return (
    canManage(actor, current.role ?? null) && canManage(actor, data?.role ?? current.role ?? null)
  )
}

const deleteMembership: Access = async ({ req, id }) => {
  if (!req.user) return false
  if (isSuperAdmin(req)) return true
  const current = await currentMembership(req, id)
  if (!current || asId(current.user) === String(req.user.id)) return false
  return canManage(await rankIn(req, asId(current.museum)), current.role ?? null)
}

/** One director per museum: appointing one (super admin only) replaces the previous. */
const singleDirector: CollectionAfterChangeHook = async ({ doc, req, context }) => {
  if (doc.role !== MUSEUM_FUNCTION_DIRECTOR || context.skipSingleDirector) return doc
  await req.payload.delete({
    collection: 'user-museum-memberships',
    where: {
      and: [
        { museum: { equals: asId(doc.museum) } },
        { role: { equals: MUSEUM_FUNCTION_DIRECTOR } },
        { id: { not_equals: doc.id } },
      ],
    },
    context: { skipSingleDirector: true },
    req,
  })
  return doc
}

/**
 * One row per (user, museum): the user's single role in that museum.
 * Public to read (badges are shown on profiles). Independent of the RBAC
 * plugin's global roles, which only drive the admin panel.
 */
export const UserMuseumMembership: CollectionConfig = {
  slug: 'user-museum-memberships',
  indexes: [{ unique: true, fields: ['user', 'museum'] }],
  access: {
    read: anyone,
    create: createMembership,
    update: updateMembership,
    delete: deleteMembership,
  },
  hooks: {
    afterChange: [singleDirector, ({ doc, req }) => (forgetMuseumRoles(req), doc)],
    afterDelete: [({ doc, req }) => (forgetMuseumRoles(req), doc)],
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      hasMany: false,
      required: true,
      index: true,
    },
    {
      // The user's role in this museum: source of truth for every
      // per-museum rule (`src/access/museumRoles.ts`).
      name: 'role',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Director', value: MUSEUM_FUNCTION_DIRECTOR },
        { label: 'Curator', value: MUSEUM_FUNCTION_CURATOR },
        { label: 'Verified creator', value: MUSEUM_FUNCTION_VERIFIED },
      ],
    },
    {
      name: 'museum',
      type: 'relationship',
      relationTo: 'museums',
      hasMany: false,
      required: true,
      index: true,
    },
  ],
}

export const UsersPropics: CollectionConfig = {
  slug: 'usersPropics',
  // Avatars are raster pictures only; the allow-list plus the inert headers
  // every upload gets (src/plugins/uploadsDir.ts) close
  // the stored-XSS hole of arbitrary visitor files (N36).
  upload: { mimeTypes: RASTER_IMAGE_MIME_TYPES },
  access: {
    read: anyone,
    create: ({ req }) => Boolean(req.user),
    update: superAdminOnly,
    delete: superAdminOnly,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
}
