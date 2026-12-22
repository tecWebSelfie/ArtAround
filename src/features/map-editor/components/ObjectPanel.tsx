'use client'

/**
 * The inspector of a museum object placed on the map, in place of Pascal's
 * (`museum-panels.tsx`): its size and which way it faces. Curators see it too:
 * placed objects are theirs to edit (`map-permissions.ts`). Where it stands is
 * changed by moving it, not by typing coordinates.
 */

import { deselect, PanelActions, RotateAction } from '@/features/map-editor/components/PanelActions'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import { Text } from '@mantine/core'
import { getScaledDimensions, type ItemNode } from '@pascal-app/core'
import { PanelSection, PanelWrapper, SliderControl } from '@pascal-app/editor'
import { useTranslation } from 'react-i18next'

/** The size slider's range, in percent of the model's own size. */
const MIN_SIZE = 10
const MAX_SIZE = 1000

const toDegrees = (radians: number) => Math.round((radians * 180) / Math.PI)

export function ObjectPanel({ node }: { node: ItemNode }) {
  const { t, i18n } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)
  const metres = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })

  /** One size for the three sides: an object stretched on one keeps its proportions. */
  const resize = (percent: number) => {
    const factor = percent / 100 / node.scale[0]
    preview({ scale: node.scale.map((side) => side * factor) as ItemNode['scale'] })
  }
  const turned = (angle: number): Partial<ItemNode> => ({
    rotation: [node.rotation[0], angle, node.rotation[2]],
  })

  const slider = {
    onCommit: () => commit(),
    onCancel: cancel,
    restoreOnCommit: false,
    previewWhileTyping: true,
    precision: 0,
    step: 1,
  }

  return (
    <PanelWrapper
      icon={node.asset.thumbnail || '/icons/item.webp'}
      title={node.name || node.asset.name}
      width={320}
      onClose={deselect}
    >
      <PanelSection title={t('Size and direction')}>
        <SliderControl
          {...slider}
          label={t('Size')}
          unit="%"
          min={MIN_SIZE}
          max={MAX_SIZE}
          value={shown.scale[0] * 100}
          onChange={resize}
        />
        <Text size="xs" c="dimmed">
          {t('Width × height × depth: {{value}} m', {
            value: getScaledDimensions(shown)
              .map((side) => metres.format(side))
              .join(' × '),
          })}
        </Text>
        {/* A work hung on a wall faces away from it. */}
        {!node.asset.attachTo && (
          <SliderControl
            {...slider}
            label={t('Rotation')}
            unit="°"
            min={-180}
            max={180}
            value={toDegrees(shown.rotation[1])}
            onChange={(degrees) => preview(turned((degrees * Math.PI) / 180))}
          />
        )}
      </PanelSection>

      <PanelActions node={node}>
        {!node.asset.attachTo && (
          <RotateAction
            onRotate={(angle) => {
              // Kept within the slider's half turn either way.
              const next = node.rotation[1] + angle
              commit(turned(next > Math.PI ? next - 2 * Math.PI : next))
            }}
          />
        )}
      </PanelActions>
    </PanelWrapper>
  )
}
