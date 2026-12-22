/**
 * Text matching for the lists filtered in the browser (map commands, the tour
 * editor's stops, the museum and language switchers) and for spoken phrases.
 * The site's own search is Typesense's (docs/search.md), not this.
 */

/** Lowercase, accents and punctuation removed, single spaces ("Cos'è?" → "cos e"). */
export function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .trim()
}

/**
 * Whether `text` has every word typed, in any order and accents aside:
 * "raffaello cecilia" and "caffe" find what a person means by them. An empty
 * query matches everything.
 */
export function matchesWords(text: string, query: string) {
  const target = normalize(text)
  return normalize(query)
    .split(' ')
    .every((word) => target.includes(word))
}
