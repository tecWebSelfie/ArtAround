import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import i18nConfig from '@/../i18n.config'

/**
 * Regression: client components can only read the namespaces the layout ships
 * (`ns` in i18n.config.ts). One missing from the list seemed to work, because
 * the server's shared instance also hands over whatever other pages loaded
 * before: the first visitors after a restart read the opening hours, checkout
 * errors and profile filters in English, in every language.
 */
it('ships every namespace a client component reads', () => {
  const src = path.resolve(process.cwd(), 'src')
  const missing = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.stories.tsx'))
    .flatMap((file) => {
      const code = readFileSync(path.join(src, file), 'utf8')
      // `useTranslation('ns')`, `useT('ns')` or a list of them.
      return [...code.matchAll(/\buse(?:Translation|T)\(\s*(\[[^\]]*\]|'[^']+')/g)]
        .flatMap(([, argument = '']) => [...argument.matchAll(/'([^']+)'/g)].map(([, ns]) => ns!))
        .filter((ns) => !i18nConfig.ns?.includes(ns))
        .map((ns) => `${ns} (${path.basename(file)})`)
    })
  expect(missing).toEqual([])
})
