import { expect, it } from 'vitest'
import config from '@/payload.config'

/**
 * Regression: "All locales" in the admin's export window never delivered the
 * file of a museum (the config file of "Change museum") or of a user: the
 * query was over MongoDB's 1000 stages and the download stayed open.
 */
it('exports in one language at a time', async () => {
  const { collections, localization } = await config
  const locale = collections
    .find(({ slug }) => slug === 'exports')
    ?.flattenedFields.find(({ name }) => name === 'locale')
  if (locale?.type !== 'select') throw new Error('no locale field')
  const values = locale.options.map((option) =>
    typeof option === 'string' ? option : option.value,
  )
  expect(values).toEqual(localization && localization.localeCodes)
  expect(locale.defaultValue).toBe('en')
})
