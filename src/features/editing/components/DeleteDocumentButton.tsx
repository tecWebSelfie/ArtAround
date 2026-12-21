'use client'

import { payloadSdk } from '@/payload-sdk'
import { Button, Text, type ButtonProps } from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { Trash2 } from 'lucide-react'
import type { Route } from 'next'
import { useTranslation } from 'react-i18next'
import { errorMessage, translateRefusal } from '../lib/saving'
import { useProgressRouter } from '@/hooks/use-progress-router'

/**
 * Confirmed delete for contents and tours. Shown only when the server says
 * the visitor may delete (`can(…, 'delete')`); Payload re-checks on the call.
 * Objects are never offered here: only super admins delete them.
 */
export function DeleteDocumentButton({
  collection,
  id,
  name,
  redirectTo,
  size,
}: {
  collection: 'contents' | 'tours'
  id: string
  name: string
  redirectTo: Route
  /** `xs` beside an `EditableSection`'s Edit button, so the owner row matches. */
  size?: ButtonProps['size']
}) {
  const { t } = useTranslation('editing')
  const router = useProgressRouter()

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
        message: translateRefusal(t, errorMessage(error)),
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
    <Button
      variant="subtle"
      color="red"
      size={size}
      // Icon after the word, like Edit and Sign out.
      rightSection={<Trash2 size={size === 'xs' ? 14 : 16} />}
      onClick={confirm}
    >
      {t('Delete')}
    </Button>
  )
}
