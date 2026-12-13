/**
 * The operation a `beforeOperation` hook runs for, read as a plain string.
 * Payload still passes `'read'` to these hooks for `find` and `findByID` (only
 * `afterOperation` gets the new names), but the hook argument type marks its
 * `'read'` member `@deprecated`, and that warning fires on every `operation`
 * property access. Going through this accessor keeps the values we compare
 * against unchanged.
 */
export const operationOf = (arg: { operation: string }): string => arg.operation
