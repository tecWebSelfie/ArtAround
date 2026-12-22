// app/[lng]/layout.tsx
import { HttpsScript } from '@/features/shell/components/HttpsScript'
import { MantineColorSchemeScript } from '@/features/shell/components/MantineColorSchemeScript'
import { fallbackLng, generateI18nStaticParams, getResources, getT } from '@/i18n.server'
import { mantineHtmlProps } from '@mantine/core'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import type { Viewport } from 'next'
import { notFound } from 'next/navigation'
import { I18nProvider } from 'next-i18next/client'
import i18nConfig from '../../../i18n.config'
import { isSupportedLanguage } from '@/features/translation/lib/request-language'
import Providers from '../providers'

/**
 * The app follows the visitor's system scheme (Mantine `defaultColorScheme="auto"`,
 * DESIGN.md), so the browser does too: native controls and scrollbars pick
 * the matching scheme, and the browser chrome takes the page background of
 * each (Mantine's body: white, and dark.7 #242424). Change all three
 * together if the scheme policy changes.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#242424' },
  ],
  colorScheme: 'light dark',
}

export async function generateStaticParams() {
  return generateI18nStaticParams()
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lng]'>) {
  const { lng } = await params
  // The proxy skips paths with a dot, so any segment can arrive here (`e..n`,
  // `/evil.com`); `LanguageSwitcher` would throw a RangeError (500) on it.
  if (!isSupportedLanguage(lng)) notFound()
  const { i18n } = await getT()
  const resources = getResources(i18n, undefined, [lng, fallbackLng])

  return (
    <html lang={lng} {...mantineHtmlProps}>
      <head>
        <HttpsScript />
        <MantineColorSchemeScript />
      </head>
      <body>
        <Providers>
          {/* Top-left: the bottom-right default covered the navbar's assistant button.
            Hidden below `md` (frontend globals.css): there it covered Back. */}
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="top-left" />
          {/* tanstack query provider */}
          <I18nProvider
            language={lng}
            resources={resources}
            supportedLngs={i18nConfig.supportedLngs}
            defaultNS={i18nConfig.defaultNS}
            fallbackLng={i18nConfig.fallbackLng}
            i18nextOptions={i18nConfig.i18nextOptions}
          >
            {children}
          </I18nProvider>
        </Providers>
      </body>
    </html>
  )
}
