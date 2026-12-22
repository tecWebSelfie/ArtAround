import { TranslationNotice } from '@/features/translation/components/TranslationNotice'
import { subjectsOfWork } from '@/features/subjects/lib/subjects'
import { ContentExpansion } from '@/features/content-expansion/components/ContentExpansion'
import { ObjectDetailsContent } from '@/features/objects/components/ObjectDetailsModal'
import { getNavigationDocument } from '@/features/tour-navigation/lib/data'
import { NavigationObjectActions } from '@/features/tour-navigation/components/NavigationObjectActions'
import { NavigationModal } from '@/features/tour-navigation/components/NavigationModal'
import { VoiceBar } from '@/features/tour-navigation/components/ModalVoiceBar'

/** Object details over the free map; reloads keep the map shell. */
export default async function Page({
  params,
}: {
  params: Promise<{ lng: string; id: string; objectId: string }>
}) {
  const { lng, objectId } = await params
  const object = await getNavigationDocument('objects', objectId, lng)
  return (
    <NavigationModal kind="work" bar={<VoiceBar />}>
      <TranslationNotice collection="objects" id={object.id} lng={lng} />
      <ObjectDetailsContent
        object={object}
        subjects={await subjectsOfWork(object, lng)}
        hideContents
        subjectLinks={false}
      />
      <ContentExpansion target="objects" id={object.id} />
      <NavigationObjectActions objectId={object.id} contents={object.contents} />
    </NavigationModal>
  )
}
