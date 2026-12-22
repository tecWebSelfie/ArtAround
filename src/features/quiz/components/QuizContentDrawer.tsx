'use client'

/**
 * Quiz: drawer to re-read a content from the quiz or its results without
 * leaving the page. Opened by `TourQuiz` and `QuizResult`.
 */

import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'
import type { Content } from '@/payload-types'
import { getLocalizedDoc } from '@/payload-sdk'
import { Alert, Drawer, Loader, Stack } from '@mantine/core'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * "Read the content again" from the quiz or its results, without leaving the
 * page (and the visitor's place in it). Uses the public localized-read contract
 * (`getLocalizedDoc`), which serves the English fallback while a translation is
 * queued, like every other content view.
 */
export function QuizContentDrawer({
  contentId,
  lng,
  onClose,
}: {
  contentId: string | null
  lng: string
  onClose: () => void
}) {
  const { t } = useTranslation('tour-quiz')
  const [state, setState] = useState<
    { id: string; content: Content } | { id: string; error: true } | null
  >(null)

  useEffect(() => {
    if (!contentId) return
    const controller = new AbortController()
    getLocalizedDoc(
      { collection: 'contents', id: contentId, locale: lng },
      { signal: controller.signal },
    )
      .then((result) =>
        setState(
          'doc' in result ? { id: contentId, content: result.doc } : { id: contentId, error: true },
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setState({ id: contentId, error: true })
      })
    return () => controller.abort()
  }, [contentId, lng])

  // Ignore a previous content's state while the new one loads.
  const current = state?.id === contentId ? state : null
  let body: ReactNode = (
    <Stack align="center" py="xl">
      <Loader role="status" aria-label={t('Loading content')} />
    </Stack>
  )
  if (current && 'error' in current) {
    body = <Alert color="red">{t('This content could not be loaded.')}</Alert>
  } else if (current) {
    body = <ContentDetailsModalContent content={current.content} lng={lng} />
  }

  return (
    <Drawer
      opened={contentId !== null}
      onClose={onClose}
      position="right"
      size="lg"
      title={t('Read the content again')}
      closeButtonProps={{ 'aria-label': t('Close') }}
    >
      {body}
    </Drawer>
  )
}
