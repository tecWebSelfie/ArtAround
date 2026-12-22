import type { CollectionBeforeOperationHook } from 'payload'
import { ValidationError } from 'payload'
import { PASSWORD_MIN_LENGTH } from '@/features/auth/lib/password'

/**
 * Users: the password minimum, on every request that sets one (sign-up,
 * password change, reset). Payload's own minimum is a fixed 3 characters,
 * so the 8 the sign-up form asked for held only in the form: a REST call
 * took "abcd". `beforeOperation`, since `resetPassword` hashes the new
 * password before any validate hook sees it. Trusted server code (seeds,
 * Local API with `overrideAccess`) is left alone.
 */
export const enforcePasswordLength: CollectionBeforeOperationHook = ({
  args,
  collection,
  operation,
  overrideAccess,
}) => {
  if (overrideAccess) return args
  if (operation !== 'create' && operation !== 'update' && operation !== 'resetPassword') return args
  const password = (args as { data?: { password?: unknown } }).data?.password
  if (typeof password === 'string' && password.length < PASSWORD_MIN_LENGTH) {
    throw new ValidationError({
      collection: collection.slug,
      errors: [{ path: 'password', message: `Use at least ${PASSWORD_MIN_LENGTH} characters.` }],
    })
  }
  return args
}
