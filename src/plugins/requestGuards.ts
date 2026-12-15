/**
 * Hardening plugin: installs on every collection the guards against hostile REST input
 * (object-only bodies, field value types, server-owned fields), so a new collection
 * can't forget them. Registered last in `payload.config.ts`.
 */

import {
  APIError,
  type AfterErrorHook,
  type CollectionBeforeOperationHook,
  type Config,
} from 'payload'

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

/** A sort key: a field path, `-` first for descending. */
const SORT_KEY = /^-?[A-Za-z_][\w.]*$/

/**
 * An infinite `?limit=` (`1e400`) or a `?sort=` that names no field (`-`,
 * `$where`, `title,,-`) reached MongoDB and answered 500, logged as a server
 * error and open to anyone. A limit is a whole number and a sort lists field
 * paths, else 400.
 */
const plainLimitAndSort: CollectionBeforeOperationHook = (hookArgs) => {
  const { args, req } = hookArgs
  if (operationOf(hookArgs) !== 'read' || req.payloadAPI === 'local') return args
  const { limit, sort } = args as { limit?: unknown; sort?: unknown }
  if (limit !== undefined && !Number.isSafeInteger(limit)) {
    throw new APIError('The limit must be a whole number.', 400)
  }
  if (sort !== undefined) {
    const keys = (Array.isArray(sort) ? sort : [sort]).flatMap((key) => String(key).split(','))
    if (!keys.every((key) => SORT_KEY.test(key))) {
      throw new APIError('Sort by field names only.', 400)
    }
  }
  return args
}

/**
 * MongoDB's answers to a query it can't run: a field path starting with `$`
 * or empty (16410, 40352), a bad `$skip` (5107200), a misused operator such
 * as `near` on a text field (BadValue, 2).
 */
const BAD_QUERY_CODES = new Set([2, 16410, 40352, 5107200])

/**
 * A `where` the database can't use (`price > "abc"`, an object where text is
 * expected, `near` on a text field) fails inside Mongoose or MongoDB, past
 * every guard above, and answered 500: the client's mistake, not ours. Such
 * failures become a 400; any other error keeps its status.
 */
const badQueryIsClientError: AfterErrorHook = ({ error, result }) => {
  const { name, code } = error as { name?: string; code?: unknown }
  if (name !== 'CastError' && !(name === 'MongoServerError' && BAD_QUERY_CODES.has(code as number)))
    return
  return { response: { ...result, errors: [{ message: 'The query is not valid.' }] }, status: 400 }
}

export const requestGuardsPlugin = (config: Config): Config => ({
  ...config,
  hooks: {
    ...config.hooks,
    afterError: [badQueryIsClientError, ...(config.hooks?.afterError ?? [])],
  },
  collections: config.collections?.map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      beforeOperation: [
        objectBodyOnly,
        typedValuesOnly,
        localeAllForSuperAdmins,
        wholePageOnly,
        plainLimitAndSort,
        ...(collection.hooks?.beforeOperation ?? []),
      ],
      beforeValidate: [serverOwnedFields, ...(collection.hooks?.beforeValidate ?? [])],
    },
  })),
})
