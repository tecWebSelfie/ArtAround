'use client'

/**
 * QR: client page of `/scan` (and the museum navigation `scan` routes): opens
 * the camera scanner and routes a scanned app URL to its page or map modal.
 * Scanner itself is `Scanner.tsx`; navigation URL rules in `features/tour-navigation`.
 */

import i18nConfig from '@/../i18n.config'
import { QrScanner } from '@/features/qr/components/Scanner'
import {
  Button,
  Center,
  CloseButton,
  Group,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import type { ScannerErrorKind } from '@yudiel/react-qr-scanner'
import { CameraOff } from 'lucide-react'
import type { Route } from 'next'
import { useParams, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { OBJECT_ID, setMuseumMode } from '@/features/museums/lib/museum-cookie'
import { inLanguage } from '@/lib/app-url'
import {
  parseNavigationPathname,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { useProgressRouter } from '@/hooks/use-progress-router'

/**
 * The QR scanner, always on its own page (`/[lng]/scan`): the camera never
 * shares the screen with the map, whose controls and directions made it
 * confusing. A museum navigation opens it with `?from=` set to the map URL it
 * left (tour cursor, `at`, `to`, … included, see `navigationScanPath`):
 * - a canonical object/content code opens over that same map as its
 *   contextual modal, with the position intact (the tour's next stop as
 *   `/open`, which the content modal itself redirects to);
 * - any other code opens as its own page; closing returns to the map.
 * Without `from` (the navigator home's "Scan"), a scanned link opens as an
 * ordinary page and closing returns to the navigator.
 */
export function QrScanPage() {
  const router = useProgressRouter()
  const { t } = useTranslation('tour-navigation')
  const { lng: currentLng } = useParams<{ lng: string }>()
  const navigation = returnNavigation(useSearchParams().get('from'))
  const close = () => {
    router.replace(navigation?.href ?? (`/${currentLng}/navigator` as Route))
  }
  // Why the camera didn't start, if it didn't. The page used to keep only
  // the empty viewfinder, with nothing saying no code would ever be read.
  const [cameraError, setCameraError] = useState<ScannerErrorKind | null>(null)
  // A code that isn't ours (a shop's, a Wi-Fi one) was ignored without a
  // word, so the visitor kept waiting: say so while the camera sees it, and
  // for a few seconds after. The scanner reports it at every detection.
  const [foreignCode, setForeignCode] = useState(false)
  const foreignTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(foreignTimer.current), [])
  const showForeignCode = () => {
    setForeignCode(true)
    clearTimeout(foreignTimer.current)
    foreignTimer.current = setTimeout(() => setForeignCode(false), 4000)
  }
  if (cameraError) {
    return <CameraProblem kind={cameraError} onRetry={() => setCameraError(null)} onClose={close} />
  }
  return (
    <QrScanner
      onError={(error) => setCameraError(error.kind)}
      // Codes may be language-free (`/tour/42`): match and open them in the
      // app's current language (inLanguage).
      isAllowedPath={(pathname) =>
        ALLOWED_QR_PATTERNS.some(({ match }) => match.test(inLanguage(pathname, currentLng)))
      }
      onScan={(url) => {
        const pathname = inLanguage(url.pathname, currentLng)
        // From a navigation, a canonical object/content code opens straight
        // in that map's modal. Not through the canonical URL: from this page
        // no navigation interceptor applies, so it would open as a full page.
        const canonical = CANONICAL_DETAIL.exec(pathname)
        if (navigation && canonical) {
          router.replace(
            withNavigationPosition(
              `${navigation.pathname}/${canonical[2]}/${canonical[3]}`,
              navigation.search,
            ),
          )
          return
        }
        // A group's QR code opens its join page as is; other museum links
        // keep the position the visitor came with.
        const target = (
          GROUP_ROOM.test(pathname) || !navigation
            ? pathname
            : withNavigationPosition(pathname, navigation.search)
        ) as Route
        // A printed code names the museum it hangs in (`?museum=`): the app
        // opens in it, as `src/proxy.ts` does for the phone's own camera.
        // The refresh brings the header and lists into that museum too.
        const museum = url.searchParams.get('museum')
        if (museum && OBJECT_ID.test(museum)) {
          void setMuseumMode({ id: museum, name: null }).then((locked) => {
            router.replace(target)
            if (locked) router.refresh()
          })
          return
        }
        router.replace(target)
      }}
      onClose={close}
      onInvalid={showForeignCode}
      styles={{
        container: {
          position: 'fixed',
          inset: '0',
        },
      }}
      components={{
        zoom: true,
        torch: true,
      }}
    >
      {/* The page's h1, for screen readers: the camera is the page. */}
      <Title order={1} className="sr-only">
        {t('Scan a QR code')}
      </Title>
      <Stack p="md" align="end">
        <CloseButton
          aria-label={t('Close the scanner')}
          onClick={close}
          size={'lg'}
          className="border solid rounded-full bg-(--mantine-color-white)"
        />
      </Stack>
      {/* Always in the tree, so screen readers announce the change. */}
      <div
        role="status"
        className="pointer-events-none absolute inset-x-0 top-[4.5rem] flex justify-center px-(--mantine-spacing-md)"
      >
        {foreignCode && (
          <Paper shadow="md" radius="md" px="md" py="sm" maw={420}>
            <Text fw={600}>{t("This code isn't an Artaround link")}</Text>
            <Text size="sm" c="dimmed">
              {t('Point the camera at a code by the entrance or next to a work.')}
            </Text>
          </Paper>
        )}
      </div>
    </QrScanner>
  )
}

/**
 * What to do when the camera can't start: blocked by the visitor or the
 * browser, missing, busy in another app, or not available on this page.
 * "Try again" mounts the scanner anew (after allowing the camera, say);
 * closing goes back as the scanner's own close button does.
 */
function CameraProblem({
  kind,
  onRetry,
  onClose,
}: {
  kind: ScannerErrorKind
  onRetry: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const [title, description] =
    kind === 'permission-denied' || kind === 'security'
      ? [
          t('The camera is blocked'),
          t("Allow this site to use the camera in your browser's settings, then try again."),
        ]
      : kind === 'no-camera' || kind === 'overconstrained'
        ? [t('No camera found'), t('This device has no camera the scanner can use.')]
        : kind === 'in-use'
          ? [
              t('The camera is busy'),
              t('Another app is using the camera: close it, then try again.'),
            ]
          : [
              t('The camera could not start'),
              t("Try again, or scan the code with your phone's camera app."),
            ]
  return (
    <Center mih="100dvh" p="md">
      <Stack align="center" gap="sm" ta="center" maw={420}>
        <ThemeIcon size={56} radius="xl" variant="light" color="gray">
          <CameraOff size={28} aria-hidden />
        </ThemeIcon>
        <Title order={1} size="h3">
          {title}
        </Title>
        <Text c="dimmed">{description}</Text>
        <Group justify="center" mt="xs">
          <Button variant="default" onClick={onClose} aria-label={t('Close the scanner')}>
            {t('Close')}
          </Button>
          <Button onClick={onRetry}>{t('Try again')}</Button>
        </Group>
      </Stack>
    </Center>
  )
}

/**
 * Dichiara un pattern scansionabile. `Route<T>` risolve al pattern stesso solo
 * se corrisponde a una pagina esistente, a `never` altrimenti: una pagina
 * rinominata o cancellata rompe la build qui invece di fallire in silenzio.
 */
function scannable<T extends string>(pattern: T & Route<T>, match: RegExp) {
  return { pattern, match }
}

const lng = i18nConfig.supportedLngs.join('|')

const ALLOWED_QR_PATTERNS = [
  scannable(
    '/[lng]/museum/[id]/navigation/tour/[tourId]/[stepId]',
    new RegExp(`^/(${lng})/museum/([^/]+)/navigation/tour/([^/]+)/([^/]+)$`),
  ),
  scannable('/[lng]/museum/[id]/navigation', new RegExp(`^/(${lng})/museum/([^/]+)/navigation$`)),
  // Codes printed before tours moved under their museum: the route handler at
  // `tour/[id]/navigation/[[...rest]]` redirects them (308) to the URL above.
  {
    pattern: '/[lng]/tour/[id]/navigation/[[...rest]]',
    match: new RegExp(`^/(${lng})/tour/([^/]+)/navigation/([^/]+)$`),
  },
  scannable('/[lng]/tour/[id]', new RegExp(`^/(${lng})/tour/([^/]+)$`)),
  scannable('/[lng]/object/[id]', new RegExp(`^/(${lng})/object/([^/]+)$`)),
  scannable('/[lng]/content/[id]', new RegExp(`^/(${lng})/content/([^/]+)$`)),
  scannable('/[lng]/museum/[id]', new RegExp(`^/(${lng})/museum/([^/]+)$`)),
  // Group tours: the host's "Show QR code" (ShareGroup).
  scannable('/[lng]/room/[code]', new RegExp(`^/(${lng})/room/([^/]+)$`)),
]

const GROUP_ROOM = new RegExp(`^/(${lng})/room/`)

/** A canonical object/content page: `[, lng, kind, id]`. */
const CANONICAL_DETAIL = new RegExp(`^/(${lng})/(object|content)/([^/]+)$`)

/**
 * The navigation map named by `?from=`, split for building URLs on it: only
 * a same-site path of a museum navigation counts (`parseNavigationPathname`),
 * so a crafted link can't send the visitor elsewhere after a scan.
 */
function returnNavigation(from: string | null) {
  if (!from?.startsWith('/') || from.startsWith('//')) return null
  const url = new URL(from, 'https://app.invalid')
  if (!parseNavigationPathname(url.pathname)) return null
  const pathname = url.pathname.replace(/\/$/, '')
  const search = url.searchParams.toString()
  return { pathname, search, href: withNavigationPosition(pathname, search) }
}
