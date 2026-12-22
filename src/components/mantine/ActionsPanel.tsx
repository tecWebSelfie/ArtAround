'use client'

/**
 * Shared UI: the "Manage" (or "Create") button of a detail page and the panel
 * of tools it opens, so the page itself stays the visitor's. The same button,
 * under the title and its facts, on museum, tour, object and content pages.
 * The rows inside (`ActionRow`) may be rendered on the server and passed as
 * children. Used by `MuseumActions` and `ManageDocument`.
 */

import { Button, Drawer } from '@mantine/core'
import { useDisclosure, useMediaQuery } from '@mantine/hooks'
import { createContext, useContext, useRef, type ReactNode } from 'react'

const ActionsPanelContext = createContext<{ closeThen: (action: () => void) => void }>({
  closeThen: (action) => action(),
})

/**
 * For rows that act in the page instead of opening another one: `closeThen`
 * runs the action once the panel is gone, so a dialog or a form it opens
 * doesn't lose the focus to the panel's closing.
 */
export const useActionsPanel = () => useContext(ActionsPanelContext)

export function ActionsPanel({
  label,
  icon,
  title,
  children,
}: {
  label: string
  icon: ReactNode
  /** The document's name: what the tools inside act on. */
  title: string
  children: ReactNode
}) {
  const [opened, { open, close }] = useDisclosure(false)
  const afterClose = useRef<(() => void) | null>(null)
  const closeThen = (action: () => void) => {
    afterClose.current = action
    close()
  }
  // A sheet within the thumb's reach on phones; from `md` (`from-md`) a side
  // panel, since a full-width bottom sheet would lie far from its button.
  const desktop = useMediaQuery('(min-width: 62em)')
  return (
    <ActionsPanelContext value={{ closeThen }}>
      {/* `default`: the page's way forward stays the only filled button. */}
      <Button
        variant="default"
        leftSection={icon}
        onClick={open}
        aria-haspopup="dialog"
        className="min-w-fit max-[22.5rem]:flex-1"
      >
        {label}
      </Button>
      <Drawer
        opened={opened}
        onClose={close}
        onExitTransitionEnd={() => {
          const action = afterClose.current
          afterClose.current = null
          action?.()
        }}
        position={desktop ? 'right' : 'bottom'}
        size={desktop ? 'sm' : 'auto'}
        title={title}
        classNames={{
          // As tall as its rows, never the whole phone screen (it scrolls).
          content: 'below-md:h-auto below-md:max-h-[85dvh] below-md:rounded-t-xl',
          title: 'font-bold leading-snug',
        }}
      >
        {children}
      </Drawer>
    </ActionsPanelContext>
  )
}
