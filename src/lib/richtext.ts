import { convertLexicalToHTML } from '@payloadcms/richtext-lexical/html'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

/**
 * Stored Lexical value → HTML, for read-only rendering and for seeding the
 * frontend rich-text editor (which submits HTML back through `<field>HTML`).
 * Missing, malformed or access-hidden values become an empty string, and so
 * does a document with nothing in it (a form saved with its text left empty),
 * so callers can tell "no text" without looking inside the HTML.
 */
export function lexicalToHTML(value: unknown): string {
  if (!value || typeof value !== 'object' || !('root' in value)) return ''
  const data = value as SerializedEditorState
  if (data.root?.children?.length === 0) return ''
  try {
    return convertLexicalToHTML({ data })
  } catch {
    return ''
  }
}
