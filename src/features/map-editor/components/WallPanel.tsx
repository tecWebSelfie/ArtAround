'use client'

/**
 * The museum's wall inspector, in place of Pascal's (`museum-panels.tsx`):
 * length, height, thickness and curve. What it leaves out (assembly,
 * skirting, mouldings, terrain) keeps its stored value.
 */

import { PanelChoice } from '@/features/map-editor/components/PanelChoice'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import { Text } from '@mantine/core'
import {
  type AnyNode,
  type AnyNodeId,
  getClampedWallCurveOffset,
  getMaxWallCurveOffset,
  getWallCurveLength,
  GROUND_SUPPORT_ID,
  normalizeWallCurveOffset,
  terrainSupportLift,
  useScene,
  type WallNode,
} from '@pascal-app/core'
import { resolveWallOpeningCeiling } from '@pascal-app/core/building'
import { PanelSection, PanelWrapper, SliderControl } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { useTranslation } from 'react-i18next'

/** Pascal's own limits and default for a wall, in metres. */
const MIN_HEIGHT = 0.1
const MIN_THICKNESS = 0.05
const DEFAULT_THICKNESS = 0.1
const MIN_LENGTH = 0.1

/** Doors, windows and works hung on a wall sit on its straight face: it can't curve under them. */
function blocksCurve(child: AnyNode | undefined) {
  if (!child) return false
  if (child.type === 'item')
    return child.asset.attachTo === 'wall' || child.asset.attachTo === 'wall-side'
  return child.type === 'door' || child.type === 'window' || child.type === 'lean-to-extension'
}

/**
 * What goes with a wall's height back to "follows the level", as in Pascal's
 * panel: a leftover base offset is dropped, and so is a ground support with no
 * terrain under it, which would sink the wall's base into the floor slab.
 */
function followLevelPatch(wall: WallNode): Partial<WallNode> {
  const onTerrain =
    wall.parentId != null &&
    terrainSupportLift(useScene.getState().nodes, wall.parentId, wall.start[0], wall.start[1]) !=
      null
  return {
    height: undefined,
    supportOffset: undefined,
    ...(wall.supportSlabId === GROUND_SUPPORT_ID && !onTerrain ? { supportSlabId: undefined } : {}),
  }
}

export function WallPanel({ node }: { node: WallNode }) {
  const { t, i18n } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)
  const canCurve = useScene(
    (state) => !node.children.some((id) => blocksCurve(state.nodes[id as AnyNodeId])),
  )
  // A wall that follows its level stores no height: this is the one it is drawn with.
  const levelHeight = useScene((state) => resolveWallOpeningCeiling(node, state.nodes, 0))

  const metres = (value: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: 'unit',
      unit: 'meter',
      maximumFractionDigits: 2,
    }).format(value)

  // The start stays where it is; the curve keeps its shape.
  const resizeLength = (length: number) => {
    const ratio = length / getWallCurveLength(node)
    if (!Number.isFinite(ratio)) return
    preview({
      end: [
        node.start[0] + (node.end[0] - node.start[0]) * ratio,
        node.start[1] + (node.end[1] - node.start[1]) * ratio,
      ],
      ...(node.curveOffset ? { curveOffset: getClampedWallCurveOffset(node) * ratio } : {}),
    })
  }

  const slider = {
    onCommit: () => commit(),
    onCancel: cancel,
    restoreOnCommit: false,
    previewWhileTyping: true,
    unit: 'm',
    precision: 2,
  }
  const maxCurve = Math.max(0.01, getMaxWallCurveOffset(shown))

  return (
    <PanelWrapper
      icon="/icons/wall.webp"
      title={node.name || t('Wall')}
      width={320}
      onClose={() => useViewer.getState().setSelection({ selectedIds: [] })}
    >
      <PanelSection title={t('Size and shape')}>
        <SliderControl
          {...slider}
          label={t('Length')}
          step={0.1}
          min={MIN_LENGTH}
          value={getWallCurveLength(shown)}
          onChange={resizeLength}
        />
        {/* The stack of layers a wall may have sets its thickness: read-only then. */}
        {node.assembly ? (
          <Text size="xs" c="dimmed">
            {t('Thickness: {{value}}, set by its layers', {
              value: metres(shown.thickness ?? DEFAULT_THICKNESS),
            })}
          </Text>
        ) : (
          <SliderControl
            {...slider}
            label={t('Thickness')}
            step={0.01}
            min={MIN_THICKNESS}
            value={shown.thickness ?? DEFAULT_THICKNESS}
            onChange={(thickness) => preview({ thickness })}
          />
        )}
        {canCurve && (
          <SliderControl
            {...slider}
            label={t('Curve')}
            step={0.1}
            min={-maxCurve}
            max={maxCurve}
            value={getClampedWallCurveOffset(shown)}
            onChange={(offset) => preview({ curveOffset: normalizeWallCurveOffset(node, offset) })}
          />
        )}
        <PanelChoice
          label={t('Height')}
          value={shown.height == null ? 'level' : 'custom'}
          options={[
            { value: 'level', label: t('Same as the floor') },
            { value: 'custom', label: t('Custom') },
          ]}
          onChange={(mode) => {
            if (mode === 'level') {
              if (node.height != null) commit(followLevelPatch(node))
            }
            // From the height it is drawn with, so the wall doesn't jump.
            else if (node.height == null) commit({ height: Math.max(MIN_HEIGHT, levelHeight) })
          }}
        />
        {shown.height == null ? (
          <Text size="xs" c="dimmed">
            {t('Now {{value}}', { value: metres(levelHeight) })}
          </Text>
        ) : (
          <SliderControl
            {...slider}
            label={t('Custom height')}
            step={0.1}
            min={MIN_HEIGHT}
            value={shown.height}
            onChange={(height) => preview({ height })}
          />
        )}
      </PanelSection>
    </PanelWrapper>
  )
}
