import type { CollectionConfig, Field } from 'payload'

/**
 * Admin exports (import/export plugin) in one language at a time: without
 * "All locales". Payload reads each join once per language, and with all the
 * configured locales (183) a museum or a user takes more than the 1000 stages MongoDB allows
 * a query: the download never ended. The form already starts on the admin's
 * own language; `en`, the source language, is the default of a direct call.
 * An `overrideExportCollection` of the plugin.
 */
export function exportOneLocale({ collection }: { collection: CollectionConfig }) {
  return { ...collection, fields: collection.fields.map(withoutAllLocales) }
}

/** The plugin nests its select inside rows and collapsibles. */
function withoutAllLocales(field: Field): Field {
  if ('name' in field && field.name === 'locale' && field.type === 'select') {
    const options = field.options.filter(
      (option) => (typeof option === 'string' ? option : option.value) !== 'all',
    )
    return { ...field, options, defaultValue: 'en' } as Field
  }
  return 'fields' in field
    ? ({ ...field, fields: field.fields.map(withoutAllLocales) } as Field)
    : field
}
