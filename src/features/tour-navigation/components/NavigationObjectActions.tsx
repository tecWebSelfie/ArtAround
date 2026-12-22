'use client'

/**
 * Explicit "go there / set my position" actions shown in work and content
 * panels. Used by the navigation `@modal` object and content route pages
 * (feature: Tour navigation).
 */

import type { Object as MuseumObject } from '@/payload-types'
import { Button, Stack } from '@mantine/core'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import {
  navigationContentPath,
  withNavigationValue,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { useNavigationScope } from './TourNavigationShell'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'

/**
 * Shared actions for object and content panels; choosing a place is always explicit.
 * Group guests get none: position and destination are the host's (GroupProvider).
 */
export function NavigationObjectActions({
  objectId,
  contents,
  navigate = true,
}: {
  objectId: string | null
  contents?: MuseumObject['contents']
  /**
   * Offer "Navigate here". Off in a tour's step modal: the route already
   * leads to that stop, and its own "Go to next step" is the one primary.
   */
  navigate?: boolean
}) {
  const navigation = useNavigationScope()
  const { lng } = useParams<{ lng: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { t } = useTranslation('tour-navigation')
  const guest = useIsGroupGuest()
  if (!navigation || guest) return null
  // Tour step or free navigation: actions stay on the map the visitor is on.
  const { base, scope, data } = navigation
  const href = (path: string) => withNavigationPosition(path, search.toString())
  const contentHref = (id: string) => href(navigationContentPath(lng, scope, id))
  const setPosition = (id: string | null) =>
    router.replace(withNavigationValue(base, search.toString(), 'at', id), { scroll: false })
  const navigateTo = (id: string | null) =>
    router.replace(withNavigationValue(base, search.toString(), 'to', id), { scroll: false })
  const canLocate = objectId !== null && data.placedObjectIds.has(objectId)
  // String relationships are common in shallow Payload reads; the catalog has
  // the localized title summary without loading the full content document.
  const catalogContents = data.catalog.find((object) => object.id === objectId)?.contents
  return (
    <Stack>
      {contents?.map((content) => (
        <Button
          variant="subtle"
          key={typeof content === 'string' ? content : content.id}
          onClick={() =>
            router.push(contentHref(typeof content === 'string' ? content : content.id))
          }
        >
          {typeof content === 'string'
            ? (catalogContents?.find(({ id }) => id === content)?.title ?? t('Read content'))
            : content.title}
        </Button>
      ))}
      <Button
        variant={navigate ? 'default' : 'subtle'}
        disabled={!canLocate}
        onClick={() => objectId && setPosition(objectId)}
      >
        {t('Set as my position')}
      </Button>
      {navigate && (
        <Button disabled={!canLocate} onClick={() => objectId && navigateTo(objectId)}>
          {canLocate ? t('Navigate here') : t('This object is not placed on the map')}
        </Button>
      )}
    </Stack>
  )
}
