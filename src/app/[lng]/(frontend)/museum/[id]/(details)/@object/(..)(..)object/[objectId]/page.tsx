import { subjectsOfWork } from '@/features/subjects/lib/subjects'
import { ObjectDetailsContent } from '@/features/objects/components/ObjectDetailsModal'
import { getLocalizedPageDocument } from '@/features/translation/lib/localized-page'
import { loadObjectRelated } from '@/features/objects/lib/object-related'
import { redirect } from 'next/navigation'
import { navigationModalTarget } from '@/features/tour-navigation/lib/intercept'
import { ObjectModal as Modal } from './Modal'

// NOTE: no generateStaticParams here. This is an INTERCEPTED route — its URL
// is /{lng}/object/[objectId] (the (..)(..) pops out of
// museum/[id]/@object), so it has no museum `id` param and only renders on a
// client-side navigation FROM the museum page; hard loads of that URL are
// served by src/app/[lng]/(frontend)/object/[id]/page.tsx instead. Enumerating
// params here (the previous version read the museum id from a param that does
// not exist on this route) failed `next build` type validation.

export default async function ObjectModal({
  params,
  searchParams,
}: {
  params: Promise<{ lng: string; objectId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { lng, objectId } = await params
  // This interceptor sits on `/[lng]/museum/[id]`, so Next also applies it to
  // navigations leaving the museum's map (`…/navigation/...`, free or tour):
  // there the object belongs over the map, not in this details modal.
  const overMap = await navigationModalTarget('object', objectId, await searchParams)
  if (overMap) redirect(overMap)
  // The same reads as the object page: its localized text and photo, then
  // what surrounds it, as the visitor (the modal used to read the raw
  // document with access overridden, listing even private contents).
  const object = await getLocalizedPageDocument('objects', objectId, lng)
  const [subjects, related] = await Promise.all([
    subjectsOfWork(object, lng),
    loadObjectRelated(object, lng),
  ])
  return (
    <Modal size="lg" centered>
      {/* The museum is the page beneath: no row back to it. */}
      <ObjectDetailsContent
        object={object}
        subjects={subjects}
        related={{ ...related, museum: null }}
      />
    </Modal>
  )
}
