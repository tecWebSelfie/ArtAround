import type { TextField } from 'payload'

/** Longer than any real address; a cap so a REST call can't store a megabyte. */
export const WEB_URL_MAX_LENGTH = 2048

/**
 * Whether `value` is a web address the app may link to: http or https only,
 * with a host. The pages render these as `<a href>`: a `javascript:` or
 * `data:` address was stored as given and only React's own blocking kept it
 * from running.
 */
export function isWebUrl(value: string): boolean {
  if (value.length > WEB_URL_MAX_LENGTH || !/^https?:\/\//i.test(value)) return false
  try {
    return new URL(value).hostname !== ''
  } catch {
    return false
  }
}

/**
 * A text field holding a link the pages show (a content's sources, a
 * museum's socials and ticket page): empty, or a web address (`isWebUrl`).
 */
export function webUrlField(field: Omit<TextField, 'type' | 'validate'>): TextField {
  return {
    ...field,
    type: 'text',
    maxLength: WEB_URL_MAX_LENGTH,
    validate: (value: string | null | undefined, { required }: { required?: boolean }) => {
      if (!value) return required ? 'This field is required.' : true
      return isWebUrl(value) || 'Use a web address starting with http:// or https://.'
    },
  } as TextField
}
