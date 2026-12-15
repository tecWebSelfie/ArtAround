/**
 * Hardening plugin: installs on every collection the guards against hostile REST input
 * (object-only bodies, field value types, server-owned fields), so a new collection
 * can't forget them. Registered last in `payload.config.ts`.
 */

import { APIError, type CollectionBeforeOperationHook, type Config } from 'payload'

import { isSuperAdmin } from '@/access/museumRoles'
import { operationOf } from '@/hooks/operationOf'
import { serverOwnedFields } from '@/hooks/serverOwnedFields'
import { wrongTypedField } from '@/lib/field-value-types'

/**
 * Guards every collection needs against hostile REST input, installed once on
 * all of them (plugin collections included when registered after them) so a
 * new collection can't forget one. Payload's own internal collections are
 * added after plugins and keep Payload's behaviour.
 */

const WRITES = new Set(['create', 'update', 'updateByID'])

/**
 * A write whose body is not an object (`null`, `"x"`, `1`) used to reach the
 * RBAC plugin's field hooks, which read and assign properties on it and threw
 * a bare 500, anonymous sign-up included (N20). It is a client error.
 */
const objectBodyOnly: CollectionBeforeOperationHook = (hookArgs) => {
  const { args } = hookArgs
  if (!WRITES.has(operationOf(hookArgs))) return args
  const data = (args as { data?: unknown }).data
  if (data !== undefined && (data === null || typeof data !== 'object' || Array.isArray(data))) {
    throw new APIError('The request body must be an object.', 400)
  }
  return args
}

/**
 * A value of the wrong type for its field (`title: {a: 1}`, `price: "abc"`)
 * reached Payload's casts and hooks before its validation and answered a bare
 * 500 (N13, N80): it is a 400 naming the field. REST and GraphQL writes only;
 * the app's own Local API writes are trusted.
 */
const typedValuesOnly: CollectionBeforeOperationHook = (hookArgs) => {
  const { args, collection, req } = hookArgs
  if (!WRITES.has(operationOf(hookArgs)) || req.payloadAPI === 'local') return args
  const field = wrongTypedField(collection.fields, (args as { data?: unknown }).data)
  if (field) throw new APIError(`The value of ${field} has the wrong type.`, 400, null, true)
  return args
}

/**
 * `?locale=all` asks for every localized field in every language: with the
 * app's ~24 languages the aggregation of the larger collections passes
 * Mongo's pipeline limit and answers 500 after burning the query (N77), and
 * anyone could repeat it. Only super admins may ask for it over REST/GraphQL;
 * the app's own Local API reads (e.g. tour-stop-cleanup) are unaffected.
 */
const localeAllForSuperAdmins: CollectionBeforeOperationHook = (hookArgs) => {
  const { args, req } = hookArgs
  if (operationOf(hookArgs) !== 'read' || req.payloadAPI === 'local') return args
  const requested = (req.query as { locale?: unknown } | undefined)?.locale
  if (requested === 'all' && !isSuperAdmin(req)) {
    throw new APIError('locale=all is not available.', 400)
  }
  return args
}

/**
 * `?page=-5`, `?page=abc` or `?page=1e400` became a negative, NaN or infinite
 * `$skip` that MongoDB refuses: a 500 logged as a server error, open to
 * anyone. A page is a whole number (0 and 1 both mean the first), else 400.
 */
const wholePageOnly: CollectionBeforeOperationHook = (hookArgs) => {
  const { args, req } = hookArgs
  if (operationOf(hookArgs) !== 'read' || req.payloadAPI === 'local') return args
  const page = (args as { page?: unknown }).page
  if (page !== undefined && !(Number.isSafeInteger(page) && (page as number) >= 0)) {
    throw new APIError('The page must be a whole number.', 400)
  }
  return args
}

export const requestGuardsPlugin = (config: Config): Config => ({
  ...config,
  collections: config.collections?.map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      beforeOperation: [
        objectBodyOnly,
        typedValuesOnly,
        localeAllForSuperAdmins,
        wholePageOnly,
        ...(collection.hooks?.beforeOperation ?? []),
      ],
      beforeValidate: [serverOwnedFields, ...(collection.hooks?.beforeValidate ?? [])],
    },
  })),
})
