import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { ContentExpansion } from '@/features/content-expansion/components/ContentExpansion'
import { ContentVersion } from '@/features/content-expansion/components/ContentVersion'
import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'
import { ContentUnlock } from '@/features/checkout/components/ContentUnlock'
import {
  contentObjectId,
  museumNavigationPath,
} from '@/features/tour-navigation/lib/tour-navigation'
import { getNavigationDocument } from '../../../../../../../../../features/tour-navigation/lib/data'
import { NavigationObjectActions } from '../../../../../../../../../features/tour-navigation/components/NavigationObjectActions'
import { NavigationModal } from '../../../../../../../../../features/tour-navigation/components/NavigationModal'

/**
 * A content over the free map (also the target of the detail pages' "Find it
 * on the map", which presets `?to=` to its object). Same panel as in a tour.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ lng: string; id: string; contentId: string }>
}) {
  const { lng, id, contentId } = await params
  const content = await getNavigationDocument('contents', contentId, lng)
  return (
    <NavigationModal kind="content">
      <TranslationNotice collection="contents" id={content.id} lng={lng} />
      {/* Simpler / Shorter / For children: swaps the body for another version. */}
      <ContentVersion content={content}>
        <ContentDetailsModalContent content={content} lng={lng} />
      </ContentVersion>
      {/* Locked: buying comes right after the locked notice. */}
      <ContentUnlock
        content={content}
        lng={lng}
        next={`${museumNavigationPath(lng, id)}/content/${contentId}`}
      />
      <ContentExpansion target="contents" id={content.id} locked={!content.body} />
      <NavigationObjectActions objectId={contentObjectId(content)} />
    </NavigationModal>
  )
}
