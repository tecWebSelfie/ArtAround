'use client'

/**
 * Museum page (`MuseumActions.tsx`): the "Manage" / "Create" button and the
 * panel it opens. Client component only for the open state: the rows inside
 * are rendered on the server and passed as children.
 */

import { Button, Drawer } from '@mantine/core'
import { useDisclosure, useMediaQuery } from '@mantine/hooks'
import type { ReactNode } from 'react'

export function MuseumActionsDrawer({
  label,
  icon,
  title,
  children,
}: {
  label: string
  icon: ReactNode
  /** The museum's name: what the tools inside act on. */
  title: string
  children: ReactNode
}) {
  const [opened, { open, close }] = useDisclosure(false)
  // A sheet within the thumb's reach on phones; from `md` (`from-md`) a side
  // panel, since a full-width bottom sheet would lie far from its button.
  const desktop = useMediaQuery('(min-width: 62em)')
  return (
    <>
      {/* `default`: "Explore the map" beside it stays the only filled button. */}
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
        position={desktop ? 'right' : 'bottom'}
        size={desktop ? 'sm' : 'auto'}
        title={title}
        classNames={{
          // As tall as its rows, never the whole phone screen (it scrolls).
          content: 'below-md:h-auto below-md:max-h-[85dvh] below-md:rounded-t-xl',
          title: 'font-bold',
        }}
      >
        {children}
      </Drawer>
    </>
  )
}
