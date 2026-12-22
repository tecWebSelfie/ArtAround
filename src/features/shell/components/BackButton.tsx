'use client'

/**
 * Back button of deep pages (tour, work, profile, editors) in the app shell.
 * Rendered by many route pages under `src/app/[lng]/(frontend)/`; its history
 * logic lives in `use-up-navigation`, and the language switcher is shown beside
 * it when a page asks for it.
 */

import { Button } from '@mantine/core'
import { ArrowLeft } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useUpNavigation } from '@/features/shell/hooks/use-up-navigation'
import { useTranslation } from 'react-i18next'
import i18nConfig from '@/../i18n.config'
import { LanguageSwitcher } from '@/features/shell/components/LanguageSwitcher'

/**
 * Back for a deep page (a tour, a work, a profile, an editor): returns where
 * the visitor came from when that was a page of the app, keeping its scroll
 * and state, skipping any museum map in between (`useUpNavigation`: a map is
 * left with its X, and stepping back into it looped); otherwise it opens
 * `href`, the page's parent (the tour's museum, a search page), so a visitor
 * landing from outside still has a way up.
 *
 * It is a real link to `href` (open in a new tab, crawlers, no JavaScript);
 * only a plain click is turned into a history step.
 *
 * `withLanguage` puts the language switcher at the other end of the same row
 * on phones, the place the GOV.UK/DWP language-toggle pattern uses (right,
 * level with Back, on every page). Visitor pages turn it on: a visitor who
 * lands on a work or a content from a QR code must be able to change
 * language right there, and below `md` these pages have no site header (it
 * carries the switcher from `md`, so the row's copy hides there). Editors
 * leave it off: switching language there would switch the edited locale.
 *
 * `manage` is the page's "Manage" button (`ManageDocument`, `MuseumActions`),
 * for its author or staff: up here, at the trailing edge of every detail page,
 * it stays apart from what the page offers its visitors.
 */
export function BackButton({
  href,
  label,
  withLanguage = false,
  manage,
}: {
  href: Route
  label?: string
  withLanguage?: boolean
  manage?: ReactNode
}) {
  const { t } = useTranslation('common')
  const onClick = useUpNavigation(href)

  const back = (
    <Button
      component={ProgressLink}
      href={href}
      onClick={onClick}
      variant="subtle"
      size="md"
      px="xs"
      className="self-start"
      leftSection={<ArrowLeft size={18} aria-hidden />}
    >
      {label ?? t('Back')}
    </Button>
  )
  if (!withLanguage) return back
  return (
    // Wraps where a long language can't fit "Back" and "Manage" on a 320px phone.
    <div className="flex flex-wrap items-center justify-between gap-(--mantine-spacing-xs) self-stretch">
      {back}
      <div className="ml-auto flex items-center gap-(--mantine-spacing-sm)">
        {manage}
        <div className="from-md:hidden">
          <LanguageSwitcher supportedLngs={i18nConfig.supportedLngs} />
        </div>
      </div>
    </div>
  )
}
