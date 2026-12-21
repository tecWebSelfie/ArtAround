import { getT } from '@/i18n.server'
import { Button, Container, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { MapPinOff } from 'lucide-react'
import type { Metadata } from 'next'
import { APP_NAME } from '@/lib/app-name'

/**
 * The site's own "page not found": rendered inside the frontend layout, so a
 * missing tour, content, object or museum (`notFound()` in its page) and an
 * unknown path (the `[...missing]` catch-all next to this file) keep the
 * header, the visitor's language and a way back. Without it Next showed its
 * bare black "404 | This page could not be found." screen.
 * A Server Component with a plain `<a>` (a server component cannot hand
 * `Link` to Mantine's client `Button`): Next sends this file with every
 * route under the segment.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT()
  return { title: t('Page not found') }
}

export default async function NotFound() {
  // `lng` is the request's language (route, then the proxy's header, then
  // the cookie); `i18n.language` is the shared instance's, not this page's.
  const { t, lng } = await getT()

  return (
    <Container component="main" size="sm" py="xl" className="w-full">
      {/* React hoists this into <head>. Next applies a nested not-found's
          metadata to the server HTML only: once hydrated, the tab fell back
          to the layout's bare "Artaround". */}
      <title>{`${t('Page not found')} · ${APP_NAME}`}</title>
      <Stack align="center" gap="sm" ta="center">
        <ThemeIcon size={56} radius="xl" variant="light" color="gray">
          <MapPinOff size={28} aria-hidden />
        </ThemeIcon>
        <Title order={1} size="h2">
          {t('Page not found')}
        </Title>
        <Text c="dimmed">{t('This page does not exist, or it was moved or removed.')}</Text>
        <Button component="a" href={`/${lng}/navigator`} mt="sm">
          {t('Go to the navigator')}
        </Button>
      </Stack>
    </Container>
  )
}
