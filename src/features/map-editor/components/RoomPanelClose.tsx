'use client'

/**
 * Closes the room's panel on a phone, where Pascal draws it with no close
 * button. Rendered by `MapEditor` over the map; globals.css (`.map-editor`)
 * makes the panel a sheet and shows this button on its corner, only while one
 * is open.
 */

import { ActionIcon } from '@mantine/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function RoomPanelClose() {
  const { t } = useTranslation('map-editor')
  return (
    <ActionIcon
      className="room-panel-close"
      variant="default"
      size={44}
      type="button"
      aria-label={t('Close the room')}
      onClick={() => {
        // The two ways Pascal opens a room: as a room, and as its zone.
        useEditor.getState().clearRoom()
        useViewer.getState().setSelection({ selectedIds: [], zoneId: null })
      }}
    >
      <X size={20} />
    </ActionIcon>
  )
}
