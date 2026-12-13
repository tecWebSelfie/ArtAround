/**
 * Hardening (N9): GraphQL validation rules capping query depth, field count and
 * `limit` literals, since Payload's `maxComplexity` ignores joins. Registered in
 * `payload.config.ts`.
 */

import { GraphQLError, Kind, type SelectionSetNode, type ValidationRule } from 'graphql'

/**
 * Nightly QA 2026-11-19 (N9): Payload's `maxComplexity` doesn't weigh join
 * fields, so `author{authoredContents{docs{author{...}}}}` multiplies the work
 * ~10x per level and 4 levels kill the Node process. The app and the admin
 * panel use REST, so this rule only caps how deeply a GraphQL document may
 * nest fields (introspection `__` fields skipped, fragments followed).
 */
const MAX_GRAPHQL_DEPTH = 8
// Breadth caps (N9 follow-up): the same 2-join query under 30 aliases took
// ~9 s, so also bound the total field nodes per operation (aliases and
// fragment spreads expanded) and any literal `limit` argument. Limits passed
// through variables aren't visible to validation; Payload's own
// `defaultLimit`/`maxLimit` stay the bound there.
const MAX_GRAPHQL_FIELDS = 50
const MAX_GRAPHQL_LIMIT = 100
export const depthLimitRule: ValidationRule = (context) => ({
  OperationDefinition(operation) {
    const fragments = new Map(
      context
        .getDocument()
        .definitions.flatMap((d) =>
          d.kind === Kind.FRAGMENT_DEFINITION ? [[d.name.value, d] as const] : [],
        ),
    )
    let fieldCount = 0
    // Selections visited so far: fragments are re-expanded at every spread, so
    // a chain of fragments that each spread the next twice is exponential
    // even with no field in it. Past either budget the walk stops (the
    // operation is rejected below anyway when fields exceed the cap).
    let visited = 0
    let overBudget = false
    // `seen` guards against fragment cycles (reported separately by graphql-js).
    const depthOf = (set: SelectionSetNode, seen: ReadonlySet<string>): number => {
      visited += set.selections.length
      if (fieldCount > MAX_GRAPHQL_FIELDS || visited > MAX_GRAPHQL_FIELDS * 20) {
        overBudget = true
        return 0
      }
      return Math.max(
        0,
        ...set.selections.map((sel): number => {
          if (sel.kind === Kind.FIELD) {
            if (sel.name.value.startsWith('__')) return 0
            fieldCount++
            for (const arg of sel.arguments ?? []) {
              if (
                arg.name.value === 'limit' &&
                arg.value.kind === Kind.INT &&
                Number(arg.value.value) > MAX_GRAPHQL_LIMIT
              ) {
                context.reportError(
                  new GraphQLError(`Argument "limit" is above ${MAX_GRAPHQL_LIMIT}.`, {
                    nodes: [arg],
                  }),
                )
              }
            }
            return 1 + (sel.selectionSet ? depthOf(sel.selectionSet, seen) : 0)
          }
          if (sel.kind === Kind.INLINE_FRAGMENT) return depthOf(sel.selectionSet, seen)
          const fragment = fragments.get(sel.name.value)
          if (!fragment || seen.has(sel.name.value)) return 0
          return depthOf(fragment.selectionSet, new Set(seen).add(sel.name.value))
        }),
      )
    }
    const depth = depthOf(operation.selectionSet, new Set())
    if (overBudget || fieldCount > MAX_GRAPHQL_FIELDS) {
      context.reportError(
        new GraphQLError(
          `Query selects ${fieldCount} fields, the limit is ${MAX_GRAPHQL_FIELDS}.`,
          {
            nodes: [operation],
          },
        ),
      )
    }
    if (depth > MAX_GRAPHQL_DEPTH) {
      context.reportError(
        new GraphQLError(
          `Query is too deeply nested: ${depth} levels, the limit is ${MAX_GRAPHQL_DEPTH}.`,
          {
            nodes: [operation],
          },
        ),
      )
    }
  },
})
