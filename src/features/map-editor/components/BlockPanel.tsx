'use client'

/**
 * The inspector of a block (counters, steps, plinths, benches), in place of
 * Pascal's (`museum-panels.tsx`): how high it stands and Pascal's actions.
 * Its shape is edited in Pascal's Edit Mode, which brings Pascal's panel back.
 */

import { deselect, PanelActions, RotateAction } from '@/features/map-editor/components/PanelActions'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import type { BlockNode } from '@pascal-app/core'
import { PanelSection, PanelWrapper, SliderControl } from '@pascal-app/editor'
import { useTranslation } from 'react-i18next'

export function BlockPanel({ node }: { node: BlockNode }) {
  const { t } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)

  return (
    <PanelWrapper
      icon="/icons/cube.webp"
      title={node.name || t('Block')}
      width={320}
      onClose={deselect}
    >
      <PanelSection title={t('Height')}>
        <SliderControl
          label={t('Height from the floor')}
          unit="m"
          precision={2}
          step={0.01}
          previewWhileTyping
          restoreOnCommit={false}
          value={shown.position[1]}
          onChange={(y) => preview({ position: [node.position[0], y, node.position[2]] })}
          onCommit={() => commit()}
          onCancel={cancel}
        />
      </PanelSection>

      <PanelActions node={node}>
        <RotateAction onRotate={(angle) => commit({ rotation: node.rotation + angle })} />
      </PanelActions>
    </PanelWrapper>
  )
}
