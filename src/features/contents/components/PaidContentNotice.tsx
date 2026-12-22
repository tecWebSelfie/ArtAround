'use client'

/**
 * The notice that replaces a paid content's text for a visitor who hasn't
 * unlocked it (Contents feature). A client island so the hook-free
 * `ContentDetailsModalContent` says it in the visitor's language wherever it
 * renders: the content page, the map's content modals, the tour's step modal
 * and the quiz's drawer.
 */

import { Alert } from '@mantine/core'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function PaidContentNotice() {
  const { t } = useTranslation('editing')
  return (
    <Alert color="orange" icon={<Lock size={16} />}>
      {t('This content is paid. Unlock it to read the full text.')}
    </Alert>
  )
}
