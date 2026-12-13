/**
 * Repairs data older schemas left in MongoDB that today's Payload can't
 * read back, before the boot's seed writes those documents.
 */
import type { Field, Payload } from 'payload'

/** Names of a collection's join fields, including those inside rows, tabs and collapsibles. */
function joinFieldNames(fields: Field[]): string[] {
  return fields.flatMap((field) => {
    if (field.type === 'join') return [field.name]
    // Presentational containers keep their fields at the document's top level.
    if (field.type === 'row' || field.type === 'collapsible') return joinFieldNames(field.fields)
    if (field.type === 'tabs') {
      return field.tabs.flatMap((tab) =>
        'name' in tab && tab.name ? [] : joinFieldNames(tab.fields),
      )
    }
    return []
  })
}

/**
 * Join fields are never stored, but some were stored relationships once
 * (`museums.tours`, the users' authored contents and tours…): documents
 * saved back then still hold the array, and Payload throws while reading
 * such a document after any update ("Cannot set properties of undefined",
 * the join's populate expects `{ docs }`). Unsetting the stored values loses
 * nothing: a join is computed from the other side. Raw database writes on
 * purpose, through the native driver (Mongoose drops paths its schema lacks,
 * and a Local API update is exactly what fails). Idempotent.
 */
export async function unsetStaleJoinValues(payload: Payload) {
  for (const collection of payload.config.collections) {
    const names = joinFieldNames(collection.fields)
    const native = payload.db.collections[collection.slug]?.collection
    if (!names.length || !native) continue
    const { modifiedCount } = await native.updateMany(
      { $or: names.map((name) => ({ [name]: { $exists: true } })) },
      { $unset: Object.fromEntries(names.map((name) => [name, ''])) },
    )
    if (modifiedCount) {
      console.log(
        `${collection.slug}: stored legacy join values dropped from ${modifiedCount} documents`,
      )
    }
  }
}
