'use client'

/**
 * Modal shell for details opened over the map (work, content, step): centered
 * below md, docked side panel from md. Used by the navigation `@modal` route
 * pages under `museum/[id]/navigation/**` (feature: Tour navigation).
 */

import { useGroupSettings, useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'
import { useGroupExit } from '@/features/group-tours/hooks/use-group-exit'
import { Button, Divider, Group, Modal, Text, useMatches } from '@mantine/core'
import { useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { withNavigationPosition } from '@/features/tour-navigation/lib/tour-navigation'
import { useNavigationScope } from './TourNavigationShell'
import { useTranslation } from 'react-i18next'
import { AskProvider } from '@/features/content-expansion/lib/ask-context'
import classes from './navigation-desktop.module.css'

/**
 * Shared modal shell so closing a detail returns to the current map URL and
 * state: the tour step, or free navigation of the museum.
 *
 * In a group, a guest's modal is the host's: it opened when the host opened
 * it and closes when the host closes it (GroupProvider follows the host's
 * URL), so the guest gets no close button, Escape or outside click. Reading
 * stays free (Tell me more, reading options); "Leave the group" is the way out.
 *
 * Below md it is the centered modal over a dimmed map. From md up the same
 * dialog (same routes, close and guest rules) docks as a right-side panel
 * between the header and the navigation bar (`navigation-desktop.module.css`):
 * no dimming and no scroll lock, so the map stays visible and draggable beside
 * the text and a click on another object simply swaps the panel's content.
 *
 * The voice bar (`bar`, `ModalVoiceBar`) stays at the foot while the text
 * scrolls under it, and at the panel's foot when the text is short. The
 * questions written there are answered in the text, so both share `AskProvider`.
 *
 * Close is structural on purpose: the map shell's URL is the state (the tour
 * step, ?at/?to), so a detail dialog replaces back to the shell's base URL
 * instead of stacking history — Back from the map retraces the visit, not
 * every opened detail. The other half of the rule: an overlay above a stable
 * parent (the object modal over the museum page) closes temporally with
 * router.back(). New overlays pick their half deliberately: cursor-flow
 * shell → replace, stable parent → back.
 */
export function NavigationModal({
  kind,
  bar,
  children,
}: {
  /** What the dialog holds, named in its title: a work, a content, or the next stop. */
  kind: 'work' | 'content' | 'stop'
  /** The voice bar, when there is something to hear or ask about. */
  bar?: ReactNode
  children: ReactNode
}) {
  const router = useRouter()
  const navigation = useNavigationScope()
  const search = useSearchParams()
  const { t } = useTranslation('tour-navigation')
  const guest = useIsGroupGuest()
  // Behaviour only (the look is pure CSS, so there is no hydration flash):
  // the docked panel slides in from its own edge and leaves page scrolling
  // (the map's wheel zoom) alone.
  const docked = useMatches({ base: false, md: true })

  return (
    <Modal
      opened
      title={{ work: t('Artwork'), stop: t('Next stop'), content: t('Content') }[kind]}
      closeButtonProps={{ 'aria-label': t('Close') }}
      withCloseButton={!guest}
      closeOnEscape={!guest}
      closeOnClickOutside={!guest}
      // Mantine's default, said out loud: only then is `--mb-padding` set, which
      // the bar needs to reach the dialog's edges.
      padding="md"
      classNames={{
        overlay: classes.panelOverlay,
        inner: classes.panelInner,
        // A column, so the bar reaches the foot of a panel taller than its text.
        content: 'flex flex-col',
        body: 'flex flex-[1_0_auto] flex-col',
      }}
      lockScroll={!docked}
      transitionProps={docked ? { transition: 'slide-left', duration: 200 } : undefined}
      onClose={() => {
        if (guest || !navigation) return
        router.replace(withNavigationPosition(navigation.base, search.toString()))
      }}
    >
      <AskProvider>
        <div className="flex-[1_0_auto]">
          {children}
          {guest && <GuestModalFooter />}
        </div>
        {bar && (
          <div className="sticky bottom-0 z-1 -mx-(--mb-padding) mt-(--mantine-spacing-md) -mb-(--mb-padding) border-t border-(--mantine-color-default-border) bg-(--mantine-color-body) px-2.5 py-2.5">
            {bar}
          </div>
        )}
      </AskProvider>
    </Modal>
  )
}

function GuestModalFooter() {
  const { t } = useTranslation('group')
  const { hostName } = useGroupSettings()
  const { confirmLeave } = useGroupExit()
  return (
    <>
      <Divider my="md" />
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <Text size="sm" c="dimmed" role="status">
          {t('{{name}} will continue when ready', { name: hostName })}
        </Text>
        <Button variant="subtle" color="gray" size="compact-sm" onClick={confirmLeave}>
          {t('Leave the group')}
        </Button>
      </Group>
    </>
  )
}
