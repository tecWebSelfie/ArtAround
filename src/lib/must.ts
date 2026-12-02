/**
 * Narrows an indexed read (`array[i]`, `record[key]`) that `noUncheckedIndexedAccess`
 * types as possibly `undefined`, where the surrounding code, a test fixture or seed
 * data guarantees presence. Throws a descriptive error instead of failing later on
 * `undefined`, so a broken assumption points at the real cause.
 */
export function must<T>(value: T | null | undefined, what = 'value'): T {
  if (value === null || value === undefined) throw new Error(`Expected ${what} to be defined`)
  return value
}
