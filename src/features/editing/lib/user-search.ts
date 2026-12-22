/**
 * Editing: the query behind `UserPicker`, the "Person" field of a museum's
 * staff page.
 */
import type { Where } from 'payload'

/**
 * The users a typed text means: every word must be in the username, the first
 * or the last name, so "Ada Lovelace", "lovelace ada" and "@ada" all find her.
 * The whole text used to be looked for in each field on its own, and a full
 * name never matched any. The option's own label, "Ada Lovelace (@ada)", which
 * the field holds once she is chosen, finds her too.
 */
export function userSearchWhere(text: string): Where {
  const words = text.split(/[\s@()]+/).filter(Boolean)
  return {
    and: words.map((word): Where => ({
      or: [
        { username: { contains: word } },
        { 'name.firstName': { contains: word } },
        { 'name.lastName': { contains: word } },
      ],
    })),
  }
}
