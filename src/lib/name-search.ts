import type { Where } from 'payload'

/**
 * The `where` of a search-as-you-type on documents' names (the forms'
 * pickers, the map editor's object library), as clauses for an `and`: every
 * word typed, in any order, also inside a word still being typed. Nothing
 * typed adds no clause.
 */
export function nameSearch(typed: string): Where[] {
  const text = typed.trim().replace(/\s+/g, ' ')
  return text ? [{ name: { like: text } }] : []
}
