import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { ContentExpansion } from '@/features/content-expansion/components/ContentExpansion'
import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'
import { ContentUnlock } from '@/features/checkout/components/ContentUnlock'
import {
  contentObjectId,
  tourContentPath,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { redirect } from 'next/navigation'
import {
  getNavigationDocument,
  getNavigationTour,
  requireTourStep,
} from '@/features/tour-navigation/lib/data'
import { NavigationObjectActions } from '@/features/tour-navigation/components/NavigationObjectActions'
import { NavigationModal } from '@/features/tour-navigation/components/NavigationModal'
import { ContentVoiceBar } from '@/features/tour-navigation/components/ModalVoiceBar'

/** Direct/reloaded tour URLs render content in the parallel modal slot. */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lng: string; id: string; tourId: string; stepId: string; contentId: string }>
  searchParams: Promise<{ at?: string | string[]; to?: string | string[] }>
}) {
  const { lng, id, tourId, stepId, contentId } = await params
  const tour = await getNavigationTour(tourId, lng)
  const step = requireTourStep(tour, stepId, { lng, museumId: id }, await searchParams)
  const path = tourContentPath(lng, tour, step, contentId)
  if (path.endsWith('/open')) redirect(withNavigationPosition(path, await searchParams))
  const content = await getNavigationDocument('contents', contentId, lng)
  return (
    <NavigationModal
      kind="content"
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
      <ContentDetailsModalContent content={content} lng={lng} adaptable />
      {/* Locked: buying comes right after the locked notice. */}
      <ContentUnlock content={content} lng={lng} next={path} />
      {/* "Tell me more" pills and the extra text, right after the body. */}
      <ContentExpansion target="contents" id={content.id} locked={!content.body} />
      <NavigationObjectActions objectId={contentObjectId(content)} />
    </NavigationModal>
  )
}
