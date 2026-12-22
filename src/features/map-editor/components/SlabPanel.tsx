'use client'

/**
 * The museum's slab inspector, in place of Pascal's (`museum-panels.tsx`): how
 * high visitors walk and how thick it is. The openings that stairs and lifts
 * cut are Pascal's to keep; the rest (foundation, presets, scripts) is left out.
 */

import { deselect, PanelActions } from '@/features/map-editor/components/PanelActions'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import {
  clampSlabElevationForWalls,
  DEFAULT_LEVEL_HEIGHT,
  MIN_SLAB_THICKNESS,
  type SlabNode,
  useScene,
  type WallNode,
} from '@pascal-app/core'
import { PanelSection, PanelWrapper, SliderControl } from '@pascal-app/editor'
import { useTranslation } from 'react-i18next'

/** `elevation`, lowered where it would leave the floor's walls no height (Pascal's own rule). */
function belowWallTops(slab: SlabNode, elevation: number) {
  const { nodes } = useScene.getState()
  const level = slab.parentId ? nodes[slab.parentId as keyof typeof nodes] : undefined
  if (level?.type !== 'level') return elevation
  const children = level.children.map((id) => nodes[id as keyof typeof nodes])
  return clampSlabElevationForWalls(
    elevation,
    slab,
    children.filter((child): child is WallNode => child?.type === 'wall'),
    children.filter((child): child is SlabNode => child?.type === 'slab'),
    level.height ?? DEFAULT_LEVEL_HEIGHT,
    nodes,
  ).elevation
}

export function SlabPanel({ node }: { node: SlabNode }) {
  const { t } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)

  const slider = {
    onCommit: () => commit(),
    onCancel: cancel,
    restoreOnCommit: false,
    previewWhileTyping: true,
    unit: 'm',
    precision: 2,
    step: 0.01,
  }

  return (
    <PanelWrapper
      icon="/icons/floor.webp"
      title={node.name || t('Slab')}
      width={320}
      onClose={deselect}
    >
      <PanelSection title={t('Height and thickness')}>
        <SliderControl
          {...slider}
          label={t('Walking height')}
          min={-3}
          max={20}
          value={shown.elevation}
          onChange={(elevation) => preview({ elevation: belowWallTops(node, elevation) })}
        />
        {/* Grows downwards: what stands on the slab stays where it is. */}
        <SliderControl
          {...slider}
          label={t('Thickness')}
          min={MIN_SLAB_THICKNESS}
          value={shown.thickness}
          onChange={(thickness) => preview({ thickness })}
        />
      </PanelSection>

      <PanelActions node={node} />
    </PanelWrapper>
  )
}
