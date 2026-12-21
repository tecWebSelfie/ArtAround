'use client'

/**
 * Modal of a tour step: the next ordered content, confirmed to advance (or to
 * the quiz after the last stop). Used by the tour `@modal/open` route page
 * (feature: Tour navigation, docs/tour-quiz.md).
 */

import type { ReactNode } from 'react'

import { ContentExpansion } from '@/features/content-expansion/components/ContentExpansion'
import { ContentVersion } from '@/features/content-expansion/components/ContentVersion'
import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'
import { DetailCover } from '@/components/mantine/DetailCover'
import { stopPicture } from '@/features/tours/lib/tour-summary'
import { Content } from '@/payload-types'
import { Button, Stack } from '@mantine/core'
import type { Route } from 'next'
import { useParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'next/navigation'
import {
  contentObjectId,
  tourQuizPath,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { NavigationObjectActions } from './NavigationObjectActions'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'

/**
 * Shows the next ordered content, headed by the artwork it is about, and
 * advances only when the visitor confirms ("Go to next step", the modal's
 * one filled action).
 * On the last stop of a tour with a quiz, completing goes straight to the quiz
 * (with the completed cursor as `from`), which is the tour's final step.
 * In a group only the host moves on; guests follow (GroupProvider).
 */
export function StepModal({
  step: content,
  nextHref,
  lastStep = false,
  quizFrom,
  unlock,
}: {
  step: Content
  nextHref?: Route
  lastStep?: boolean
  /** Set when the tour has a quiz: the completed cursor the last stop's action passes to it. */
  quizFrom?: number
  /** Purchase action for a locked paid stop, rendered by the server page (`ContentUnlock`). */
  unlock?: ReactNode
}) {
  const router = useRouter()
  const search = useSearchParams()
  // `id` is the museum in the museum-owned tour URL; the tour is `tourId`.
  const { lng, tourId } = useParams<{ lng: string; tourId: string }>()
  const { t } = useTranslation('tour-navigation')
  const toQuiz = lastStep && quizFrom !== undefined
  let nextLabel = t('Go to next step')
  if (toQuiz) nextLabel = t('Complete and go to the quiz')
  else if (lastStep) nextLabel = t('Complete tour')
  const guest = useIsGroupGuest()
  // The work this stop talks about, so the visitor can recognise it on the
  // wall before reading (the content's own image, else the work's photo).
  const picture = stopPicture(content)
  return (
    <Stack>
      {/* Shorter than DetailCover's own default (this modal holds more
          than the picture), and svh: the modal scrolls, and dvh would
          recrop the picture — it reads as a zoom — when the browser
          collapses its URL bar mid-scroll. */}
      {picture && (
        <DetailCover
          pictures={[picture]}
          title={content.title}
          lightbox={false}
          height="clamp(120px, 26svh, 280px)"
          // The stop's work whole, as the text describes it.
          fit="contain"
        />
      )}
      <ContentVersion content={content}>
        <ContentDetailsModalContent content={content} lng={lng} />
      </ContentVersion>
      {unlock}
      <ContentExpansion target="contents" id={content.id} locked={!content.body} />
      <NavigationObjectActions objectId={contentObjectId(content)} navigate={false} />
      {nextHref && !guest && (
        <Button
          onClick={() => {
            const params = new URLSearchParams(search)
            params.delete('to')
            // Completing a stop confirms the visitor is standing at it, so the
            // avatar moves there: heading to stop 5 shows them at stop 4. A stop
            // about no object leaves the previous position as it was.
            const stopObject = contentObjectId(content)
            if (stopObject) params.set('at', stopObject)
            if (toQuiz && quizFrom !== undefined) {
              router.push(tourQuizPath(lng, tourId, quizFrom, params.toString()))
              return
            }
            router.replace(withNavigationPosition(nextHref, params.toString()) as Route)
          }}
        >
          {nextLabel}
        </Button>
      )}
    </Stack>
  )
}
