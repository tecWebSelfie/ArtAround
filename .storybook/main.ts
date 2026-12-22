import type { StorybookConfig } from '@storybook/nextjs-vite'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { mergeConfig, type Plugin } from 'vite'

/**
 * Server Actions read Payload on the server, so a story must never load the
 * real module: an import of an `actions` module (relative, or the `@/features/
 * <feature>/actions` alias) resolves to the `__mocks__/actions.ts` beside that
 * module when there is one (features keep `actions.ts` and `__mocks__/` at
 * their root). Resolving here (not with `sb.mock`) also keeps Vite's
 * dependency scan from following the real module into Payload, whose
 * server-only dependencies can't be bundled for the browser.
 */
const serverActionMocks: Plugin = {
  name: 'server-action-mocks',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !/(^|\/)actions$/.test(source)) return null
    // Let Vite resolve the import first (relative or `@/` alias alike), then
    // look for the mock beside the module it found.
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
    if (!resolved || !/[\\/]actions\.tsx?$/.test(resolved.id)) return null
    const mock = path.join(path.dirname(resolved.id), '__mocks__', 'actions.ts')
    return existsSync(mock) ? mock : null
  },
}

const config: StorybookConfig = {
  staticDirs: ['../public'],
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: [
    '@chromatic-com/storybook',
    '@storybook/addon-vitest',
    '@storybook/addon-a11y',
    '@storybook/addon-docs',
    '@storybook/addon-mcp',
    '@storybook/addon-themes',
    'msw-storybook-addon',
  ],
  framework: '@storybook/nextjs-vite',
  features: {
    componentsManifest: true,
    experimentalRSC: true,
  },
  viteFinal: (viteConfig) =>
    mergeConfig(viteConfig, {
      plugins: [serverActionMocks],
      // Server Component stories translate with `getT` from `@/i18n.server`,
      // whose development loader reads the locale files with `fs`: a browser
      // can't, so stories get the same bundled instance the client components
      // use (src/mocks/i18n.server.ts → src/mocks/i18n.ts). An alias, applied
      // before tsconfig paths resolve `@/`.
      resolve: {
        alias: [
          {
            find: /^@\/i18n\.server$/,
            replacement: path.resolve(import.meta.dirname, '../src/mocks/i18n.server.ts'),
          },
        ],
      },
      // Stories can always offer the simulated GPS source (its D-pad); app
      // builds only do with NEXT_PUBLIC_GPS_SIMULATOR=true (see gps-source.ts).
      define: { 'process.env.NEXT_PUBLIC_GPS_SIMULATOR': JSON.stringify('true') },
      // The voice assistant's API routes live in the Next app: forward them to
      // a local `pnpm dev`, so the microphone button can be tried for real in Storybook.
      server: {
        proxy: {
          '/api/assistant': 'http://localhost:3000',
          '/api/speech': 'http://localhost:3000',
        },
      },
      optimizeDeps: {
        // Pascal publishes its editor as TSX. Optimize it with its CommonJS dependencies.
        extensions: ['.tsx'],
        // dnd-kit is reached only through the tour's stops editor: found late,
        // it made Vite re-bundle and reload the running story, which then fails.
        include: [
          '@pascal-app/editor',
          '@dnd-kit/dom',
          '@dnd-kit/react',
          '@dnd-kit/react/sortable',
        ],
        // Keep next/image out of that bundle. Pre-bundled, the real CommonJS
        // next/image reaches the editor's `import Image from 'next/image'` as
        // `{ __esModule, default }`, and React rejects the object
        // ("Element type is invalid … ControlModes"), so the map editor story
        // never renders. External, it resolves through the Next.js framework.
        // Read the patched widget ESM directly instead of retaining pre-patch optimized code.
        exclude: ['next/image', '@asammad48/react-map-place'],
        // The editor's node icons (1.1+) import Next's `match-remote-pattern`,
        // whose compiled picomatch reads Node's `__dirname` at load. Next's own
        // bundler defines it; the browser pre-bundle must too, or every story
        // that imports the editor fails to load.
        esbuildOptions: { define: { __dirname: '"/"' } },
      },
    }),
}
export default config
