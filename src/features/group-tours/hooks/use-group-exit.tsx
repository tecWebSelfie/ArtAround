'use client'

import { Text } from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import type { Route } from 'next'
import { useParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useGroup } from '../components/GroupProvider'

/**
 * Leaving and ending a group both ask first, with the same Mantine confirm
 * modal the rest of the app uses. Leaving keeps the visitor on the tour, on
 * their own from where they are; ending closes the room for everyone.
 */
export function useGroupExit() {
  const { t } = useTranslation('group')
  const group = useGroup()
  const router = useRouter()
  const { lng } = useParams<{ lng: string }>()

  const confirmLeave = () =>
    modals.openConfirmModal({
      title: t('Leave the group?'),
      centered: true,
      children: <Text size="sm">{t('You will continue the tour on your own.')}</Text>,
      labels: { confirm: t('Leave'), cancel: t('Stay') },
      onConfirm: () => group?.leave(),
    })

  // Errors are shown here, so the modal's callback can drop the promise.
  const end = async () => {
    if (!group) return
    try {
      await group.end()
      router.push(`/${lng}/navigator` as Route)
    } catch {
      notifications.show({ title: t('The group could not be ended. Try again.'), message: '' })
    }
  }

  const confirmEnd = () =>
    modals.openConfirmModal({
      title: t('End the group tour?'),
      centered: true,
      children: <Text size="sm">{t('Everyone leaves the group and continues on their own.')}</Text>,
      labels: { confirm: t('End for everyone'), cancel: t('Cancel') },
      confirmProps: { color: 'red.8' },
      onConfirm: () => void end(),
    })

  return { confirmLeave, confirmEnd }
}
