/**
 * What a signed-in person can do on a museum page (`MuseumPage.tsx`), behind
 * one button in the back row, apart from "Explore the map", so the
 * visitor's page stays the visitor's. Two jobs, never mixed: creating (any signed-in visitor: tours
 * and contents are user-generated) and managing the museum (its curators and
 * director). Same names as the tools of "Your museums" (`my-museums/page.tsx`,
 * hence the shared `user-page` keys). Metadata is edited in place (Info tab).
 */

import { ActionGroup, ActionRow } from '@/components/mantine/ActionRow'
import { ActionsPanel } from '@/components/mantine/ActionsPanel'
import { getT } from '@/i18n.server'
import { Stack } from '@mantine/core'
import {
  FilePlus,
  Map as MapIcon,
  Plus,
  QrCode,
  Route as RouteIcon,
  Settings2,
  Users,
} from 'lucide-react'
import type { Route } from 'next'
import type { MuseumEditing } from './MuseumPage'

export async function MuseumActions({
  museumId,
  museumName,
  editing,
}: {
  museumId: string
  museumName: string
  editing: MuseumEditing
}) {
  if (!editing.isSignedIn && !editing.canManageMap) return null
  const { t } = await getT('museum-page')
  const { t: tu } = await getT('user-page')
  const base = `/${editing.lng}`
  return (
    <ActionsPanel
      // Named by what this person finds inside.
      label={editing.canManageMap ? t('Manage') : t('Create')}
      icon={
        editing.canManageMap ? <Settings2 size={18} aria-hidden /> : <Plus size={18} aria-hidden />
      }
      title={museumName}
    >
      <Stack gap="lg">
        {editing.isSignedIn && (
          <ActionGroup title={t('Create')}>
            {/* The colors tours and contents wear everywhere (`LinkRow`). */}
            <ActionRow
              href={`${base}/tour/new?museum=${museumId}` as Route}
              icon={<RouteIcon size={20} aria-hidden />}
              color="grape"
              title={tu('New tour')}
              hint={t('Pick the stops and the order of the visit')}
            />
            {/* The museum goes along: it narrows the form's object picker. */}
            <ActionRow
              href={`${base}/content/new?museum=${museumId}` as Route}
              icon={<FilePlus size={20} aria-hidden />}
              color="teal"
              title={tu('New content')}
              hint={t('Tell the story of a work in this museum')}
            />
          </ActionGroup>
        )}
        {editing.canManageMap && (
          <ActionGroup title={t('Museum management')}>
            <ActionRow
              href={`${base}/museum/${museumId}/edit/mapeditor` as Route}
              icon={<MapIcon size={20} aria-hidden />}
              title={tu('Edit map')}
              hint={t('Place works, services and entrances')}
            />
            <ActionRow
              href={`${base}/museum/${museumId}/members` as Route}
              icon={<Users size={20} aria-hidden />}
              title={tu('Staff')}
              hint={t('Who works at the museum, and in which role')}
            />
            {/* A sheet of labels, one QR per object on the map, in the
                page's language. Scanned on site, each opens the app in this
                museum. */}
            <ActionRow
              download={`/api/qr-sheet?kind=museum-objects&id=${museumId}&lng=${editing.lng}`}
              icon={<QrCode size={20} aria-hidden />}
              title={tu('QR labels')}
              hint={t('A PDF to print, one code per work on the map')}
            />
          </ActionGroup>
        )}
      </Stack>
    </ActionsPanel>
  )
}
