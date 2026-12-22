import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { ContentUnlock } from '@/features/checkout/components/ContentUnlock'
import { StepModal } from '@/features/tour-navigation/components/StepModal'
import {
  getNavigationDocument,
  getNavigationTour,
  requireTourStep,
} from '@/features/tour-navigation/lib/data'
import { tourNavigationPath } from '@/features/tour-navigation/lib/tour-navigation'
import { notFound } from 'next/navigation'
import { NavigationModal } from '@/features/tour-navigation/components/NavigationModal'
import { ContentVoiceBar } from '@/features/tour-navigation/components/ModalVoiceBar'

/** The `open` route is reserved for the next ordered tour item; completion advances the URL cursor. */
export default async function OpenStepModal({
  params,
  searchParams,
}: PageProps<'/[lng]/museum/[id]/navigation/tour/[tourId]/[stepId]'>) {
  const { lng, id: museumId, tourId, stepId } = await params
  const tour = await getNavigationTour(tourId, lng)
  const step = requireTourStep(tour, stepId, { lng, museumId }, await searchParams)
  const contentOrId = tour.contents[step]
  // `step` equal to the length is the tour's end, not a stop.
  if (contentOrId === undefined) notFound()
  const content = await getNavigationDocument(
    'contents',
    typeof contentOrId === 'object' ? contentOrId.id : contentOrId,
    lng,
  )

  return (
    <NavigationModal
      kind="stop"
      bar={
        content.body ? (
          <ContentVoiceBar
            content={{
              id: content.id,
              difficulty: content.difficulty,
              durationSeconds: content.durationSeconds,
            }}
          />
        ) : undefined
      }
    >
      <TranslationNotice collection="contents" id={content.id} lng={lng} />
      <StepModal
        step={content}
        nextHref={tourNavigationPath(lng, museumId, tourId, step + 1)}
        lastStep={step + 1 === tour.contents.length}
        quizFrom={tour.quiz?.questions?.length ? step + 1 : undefined}
        unlock={
          <ContentUnlock
            content={content}
            lng={lng}
            next={`${tourNavigationPath(lng, museumId, tourId, step)}/open`}
          />
        }
      />
    </NavigationModal>
  )
}
