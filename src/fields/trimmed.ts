import type { FieldHook } from 'payload'

/**
 * A text field's `beforeValidate` hook that trims the value, so `required`
 * and uniqueness checks see what a reader sees. The editors trim before
 * saving; the REST API didn't, so a title of only spaces passed and
 * "Title " sat beside "Title" (contents' one-title-per-author rule).
 */
export const trimText: FieldHook = ({ value }) => (typeof value === 'string' ? value.trim() : value)
