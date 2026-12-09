import { APIError, type CollectionBeforeOperationHook, type Config } from 'payload'

import { isSuperAdmin } from '@/access/museumRoles'
import { serverOwnedFields } from '@/hooks/serverOwnedFields'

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
const objectBodyOnly: CollectionBeforeOperationHook = ({ args, operation }) => {
  if (!WRITES.has(operation)) return args
  const data = (args as { data?: unknown }).data
  if (data !== undefined && (data === null || typeof data !== 'object' || Array.isArray(data))) {
    throw new APIError('The request body must be an object.', 400)
  }
  return args
}

/**
 * `?locale=all` asks for every localized field in every language: with the
 * app's ~24 languages the aggregation of the larger collections passes
 * Mongo's pipeline limit and answers 500 after burning the query (N77), and
 * anyone could repeat it. Only super admins may ask for it over REST/GraphQL;
 * the app's own Local API reads (e.g. tour-stop-cleanup) are unaffected.
 */
const localeAllForSuperAdmins: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== 'read' || req.payloadAPI === 'local') return args
  const requested = (req.query as { locale?: unknown } | undefined)?.locale
  if (requested === 'all' && !isSuperAdmin(req)) {
    throw new APIError('locale=all is not available.', 400)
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
        localeAllForSuperAdmins,
        ...(collection.hooks?.beforeOperation ?? []),
      ],
      beforeValidate: [serverOwnedFields, ...(collection.hooks?.beforeValidate ?? [])],
    },
  })),
})
