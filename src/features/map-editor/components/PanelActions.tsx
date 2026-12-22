'use client'

import type { AnyNode } from '@pascal-app/core'
import { useScene } from '@pascal-app/core'
import {
  ActionButton,
  ActionGroup,
  duplicateNodeAndPickUp,
  PanelSection,
  triggerSFX,
  useEditor,
} from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Copy, Move, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** Closes the inspector: Pascal shows it for the selected element. */
export const deselect = () => useViewer.getState().setSelection({ selectedIds: [] })

/**
 * The last section of the museum inspector panels (`DoorPanel`, `WindowPanel`,
 * `StairPanel`): Pascal's own move, duplicate and delete. `children` are the
 * kind's own actions, shown after Move.
 */
export function PanelActions({
  node,
  children,
}: {
  node: Extract<AnyNode, { type: 'door' | 'window' | 'stair' }>
  children?: ReactNode
}) {
  const { t } = useTranslation('map-editor')

  const move = () => {
    triggerSFX('sfx:item-pick')
    useEditor.getState().setMovingNode(node)
    deselect()
  }

  const remove = () => {
    triggerSFX('sfx:item-delete')
    useScene.getState().deleteNode(node.id)
    deselect()
  }

  return (
    <PanelSection title={t('Actions')}>
      <ActionGroup className="grid grid-cols-2">
        <ActionButton type="button" icon={<Move size={14} />} label={t('Move')} onClick={move} />
        {children}
        <ActionButton
          type="button"
          icon={<Copy size={14} />}
          label={t('Duplicate')}
          onClick={() => duplicateNodeAndPickUp(node)}
        />
        <ActionButton
          type="button"
          icon={<Trash2 size={14} />}
          label={t('Delete')}
          onClick={remove}
        />
      </ActionGroup>
    </PanelSection>
  )
}
