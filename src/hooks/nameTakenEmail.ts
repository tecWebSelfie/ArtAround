import type { CollectionBeforeValidateHook } from 'payload'
import { ValidationError } from 'payload'

/**
 * Users: says a sign-up failed because the EMAIL is taken. With usernames on,
 * Payload looks for either one in a single query and always blames the
 * username (`registerLocalStrategy`), so a visitor who already had an account
 * kept changing a username that was free. A taken username is left to
 * Payload, whose own check runs right after this one.
 */
export const nameTakenEmail: CollectionBeforeValidateHook = async ({
  collection,
  data,
  operation,
  req,
}) => {
  const email = data?.email
  if (operation !== 'create' || typeof email !== 'string' || !email.trim()) return data
  const { totalDocs } = await req.payload.count({
    collection: 'users',
    // Stored lowercased and trimmed (Payload's own field hook).
    where: { email: { equals: email.trim().toLowerCase() } },
    overrideAccess: true,
    req,
  })
  if (totalDocs > 0) {
    throw new ValidationError({
      collection: collection.slug,
      errors: [{ path: 'email', message: 'A user with the given email is already registered.' }],
    })
  }
  return data
}
