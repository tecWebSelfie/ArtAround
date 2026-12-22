'use client'

/**
 * Editing: the "Manage" button of a content, object or tour page, for whoever
 * may edit or delete the document (the server decides with `can()`; Payload
 * checks again on every call). Same button, place (the back row) and
 * panel as the museum page's `MuseumActions`, so people know where their tools
 * are.
 */

import { ActionRow } from '@/components/mantine/ActionRow'
import { ActionsPanel, useActionsPanel } from '@/components/mantine/ActionsPanel'
import { useProgressRouter } from '@/hooks/use-progress-router'
import { payloadSdk } from '@/payload-sdk'
import { Divider, Stack, Text } from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { Pencil, Settings2, Trash2 } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../lib/saving'
import { useEditableSection } from './EditableSection'

type Collection = 'contents' | 'objects' | 'tours'

export function ManageDocument({
  collection,
  id,
  name,
  canEdit,
  editHref,
  deleteRedirect,
  inTitle = false,
  children,
}: {
  collection: Collection
  id: string
  /** The document's title: heads the panel and the delete confirmation. */
  name: string
  canEdit: boolean
  /** The editor page; without it, editing opens in place (`EditableSection`). */
  editHref?: Route
  /** Where to go once deleted. Set only when the visitor may delete. */
  deleteRedirect?: Route
  /** In the title row instead of the back row (trial, content page only). */
  inTitle?: boolean
  /** More tools of this kind of document (`ActionRow`), after Edit. */
  children?: ReactNode
}) {
  const { t } = useTranslation('editing')
  const { editing } = useEditableSection()
  // Gone while the form is open, so nothing destructive competes with Save.
  if (editing || (!canEdit && !deleteRedirect)) return null
  return (
    <ActionsPanel
      label={t('Manage')}
      // A pencil where the icon stands alone: sliders are the app's filters.
      icon={inTitle ? <Pencil size={18} aria-hidden /> : <Settings2 size={18} aria-hidden />}
      title={name}
      inTitle={inTitle}
    >
      <Stack gap={4}>
        {canEdit && <EditRow collection={collection} href={editHref} />}
        {children}
        {deleteRedirect && (
          <>
            {/* The destructive one last, apart from the rest. */}
            {canEdit && <Divider my="xs" />}
            <DeleteRow collection={collection} id={id} name={name} redirectTo={deleteRedirect} />
          </>
        )}
      </Stack>
    </ActionsPanel>
  )
}

function EditRow({ collection, href }: { collection: Collection; href?: Route }) {
  const { t } = useTranslation('editing')
  const { closeThen } = useActionsPanel()
  const { edit } = useEditableSection()
  const { title, hint } = {
    contents: { title: t('Edit content'), hint: t('Title, text, difficulty and price') },
    objects: { title: t('Edit object'), hint: t('Name, description and picture') },
    tours: { title: t('Edit tour'), hint: t('Stops, order, texts and quiz') },
  }[collection]
  const row = { icon: <Pencil size={20} aria-hidden />, title, hint }
  return href ? (
    <ActionRow {...row} href={href} />
  ) : (
    <ActionRow {...row} onClick={() => closeThen(edit)} />
  )
}

/** Confirmed delete. Objects are never offered here: only super admins delete them. */
function DeleteRow({
  collection,
  id,
  name,
  redirectTo,
}: {
  collection: Collection
  id: string
  name: string
  redirectTo: Route
}) {
  const { t } = useTranslation('editing')
  const router = useProgressRouter()
  const { closeThen } = useActionsPanel()

  // Errors are shown here, so the modal's callback can drop the promise.
  const remove = async () => {
    try {
      await payloadSdk.delete({ collection, id })
      notifications.show({ message: t('Deleted') })
      router.push(redirectTo)
      router.refresh()
    } catch (error) {
      notifications.show({
        color: 'red',
        title: t('Could not delete'),
        message: errorMessage(error),
      })
    }
  }

  const confirm = () =>
    modals.openConfirmModal({
      title: t('Delete “{{name}}”?', { name }),
      centered: true,
      children: <Text size="sm">{t('This cannot be undone.')}</Text>,
      labels: { confirm: t('Delete'), cancel: t('Cancel') },
      confirmProps: { color: 'red.8' },
      onConfirm: () => void remove(),
    })

  return (
    <ActionRow
      danger
      icon={<Trash2 size={20} aria-hidden />}
      title={t('Delete')}
      hint={t('This cannot be undone.')}
      onClick={() => closeThen(confirm)}
    />
  )
}
