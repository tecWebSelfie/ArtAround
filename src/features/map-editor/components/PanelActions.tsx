'use client'

import type { AnyNode } from '@pascal-app/core'
import { useScene } from '@pascal-app/core'
import {
  ActionButton,
  ActionGroup,
  createEditorApi,
  duplicateNodeAndPickUp,
  PanelSection,
  triggerSFX,
} from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Copy, Move, RotateCw, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** Closes the inspector: Pascal shows it for the selected element. */
export const deselect = () => useViewer.getState().setSelection({ selectedIds: [] })

/**
 * The last section of the museum inspector panels (all but `WallPanel`):
 * Pascal's own move, duplicate and delete. `children` are the kind's own
 * actions, shown after Move.
 */
export function PanelActions({ node, children }: { node: AnyNode; children?: ReactNode }) {
  const { t } = useTranslation('map-editor')

  const move = () => {
    triggerSFX('sfx:item-pick')
    createEditorApi().engageMove(node)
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

/** The panels' "Rotate 45°": `onRotate` gets the angle to add, in radians. */
export function RotateAction({ onRotate }: { onRotate: (angle: number) => void }) {
  const { t } = useTranslation('map-editor')
  return (
    <ActionButton
      type="button"
      icon={<RotateCw size={14} />}
      label={t('Rotate 45°')}
      onClick={() => {
        triggerSFX('sfx:item-rotate')
        onRotate(Math.PI / 4)
      }}
    />
  )
}
