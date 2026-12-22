'use client'

/**
 * The museum's staircase inspector, in place of Pascal's (`museum-panels.tsx`):
 * the floors it joins, its shape and its width. What it leaves out (risers,
 * headroom checks, structure, railings) keeps its stored value.
 */

import { deselect, PanelActions } from '@/features/map-editor/components/PanelActions'
import { PanelChoice } from '@/features/map-editor/components/PanelChoice'
import {
  changeStairShape,
  readStairShape,
  resizeStairWidth,
  type StairShape,
  stairWidth,
  turnStair,
} from '@/features/map-editor/lib/stair-shape'
import { NativeSelect, Text } from '@mantine/core'
import {
  type AnyNodeId,
  getLevelDisplayName,
  type LevelNode,
  servesAsRoofLevel,
  type StairNode,
  useScene,
} from '@pascal-app/core'
import {
  ActionButton,
  getStairLevelOptions,
  PanelSection,
  PanelWrapper,
  resolveStairFromLevelId,
  resolveStairToLevelId,
  SliderControl,
  triggerSFX,
} from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { RotateCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** The narrowest a staircase can be made, in metres. */
const MIN_WIDTH = 0.5

export function StairPanel({ node }: { node: StairNode }) {
  const { t } = useTranslation('map-editor')
  const nodes = useScene((state) => state.nodes)
  const [doesNotFit, setDoesNotFit] = useState(false)
  const current = readStairShape(node, nodes)
  const shape = current?.shape ?? 'straight'
  const isCurved = shape === 'curved' || shape === 'spiral'
  const width = stairWidth(node, nodes)

  const update = (patch: Partial<StairNode>) => useScene.getState().updateNode(node.id, patch)

  return (
    <PanelWrapper
      icon="/icons/stairs.webp"
      title={node.name || t('Stairs')}
      width={320}
      onClose={deselect}
    >
      <StairFloorsSection node={node} update={update} />

      <PanelSection title={t('Shape and width')}>
        <NativeSelect
          size="xs"
          label={t('Shape')}
          value={shape}
          onChange={(event) =>
            setDoesNotFit(!changeStairShape(node.id, event.currentTarget.value as StairShape))
          }
          error={doesNotFit && t("This shape doesn't fit between these floors.")}
          data={[
            { value: 'straight', label: t('Straight') },
            { value: 'l', label: t('L-shaped, with a landing') },
            { value: 'u', label: t('U-shaped, with a landing') },
            { value: 'curved', label: t('Curved') },
            { value: 'spiral', label: t('Spiral') },
          ]}
        />
        {/* `stairEnds` (tour-navigation) joins floors through flights only. */}
        {isCurved && (
          <Text size="xs" c="dimmed">
            {t("Visitors' directions don't go through curved or spiral stairs.")}
          </Text>
        )}
        {(shape === 'l' || shape === 'u') && (
          <PanelChoice
            label={t('Turns')}
            value={current?.turn ?? 'left'}
            options={[
              { value: 'left', label: t('Left') },
              { value: 'right', label: t('Right') },
            ]}
            onChange={(turn) => turnStair(node, turn)}
          />
        )}
        {isCurved && (
          <PanelChoice
            label={t('Turns')}
            value={node.sweepAngle < 0 ? 'counterclockwise' : 'clockwise'}
            options={[
              { value: 'clockwise', label: t('Clockwise') },
              { value: 'counterclockwise', label: t('Counterclockwise') },
            ]}
            onChange={(turn) =>
              update({ sweepAngle: Math.abs(node.sweepAngle) * (turn === 'clockwise' ? 1 : -1) })
            }
          />
        )}
        {/* Written while dragging, not previewed: the flights change with the
            stair. The slider itself makes one undo step of the gesture. */}
        <SliderControl
          label={t('Width')}
          unit="m"
          precision={2}
          step={0.05}
          min={Math.min(MIN_WIDTH, width)}
          value={width}
          onChange={(next) => resizeStairWidth(node.id, next)}
        />
      </PanelSection>

      <PanelActions node={node}>
        <ActionButton
          type="button"
          icon={<RotateCw size={14} />}
          label={t('Rotate 45°')}
          onClick={() => {
            triggerSFX('sfx:item-rotate')
            update({ rotation: node.rotation + Math.PI / 4 })
          }}
        />
      </PanelActions>
    </PanelWrapper>
  )
}

/** The floors the stair joins; the visitors' routes change floor there. */
function StairFloorsSection({
  node,
  update,
}: {
  node: StairNode
  update: (patch: Partial<StairNode>) => void
}) {
  const { t } = useTranslation('map-editor')
  const nodes = useScene((state) => state.nodes)
  // Pascal's roof level is no floor to climb to.
  const floors = getStairLevelOptions(nodes, node).filter(
    (level) => !servesAsRoofLevel(nodes, level),
  )
  const from = floors.find(({ id }) => id === resolveStairFromLevelId(nodes, node, floors))
  const toId = resolveStairToLevelId(nodes, node, from?.id, floors)
  const above = (level: LevelNode | undefined) =>
    floors.filter((floor) => level && floor.level > level.level)
  const arrivals = above(from)
  const options = (levels: LevelNode[]) =>
    levels.map((level) => ({ value: level.id, label: getLevelDisplayName(level) }))

  /**
   * Moves the stair to the floor it starts from. Pascal's panel only renames
   * its start: the steps stay drawn on the old floor, away from where the
   * visitors' routes would then look for them.
   */
  const changeFrom = (id: string) => {
    const level = floors.find((floor) => floor.id === id)
    const next = above(level)
    if (!level || !next[0]) return
    update({
      parentId: level.id,
      fromLevelId: level.id,
      toLevelId: next.some((floor) => floor.id === toId) ? toId : next[0].id,
      totalRise: undefined,
      // A slab of the floor it left.
      supportSlabId: undefined,
    })
    useViewer.getState().setSelection({ levelId: level.id, selectedIds: [node.id as AnyNodeId] })
  }

  return (
    <PanelSection title={t('Floors')}>
      {arrivals.length ? (
        <>
          <NativeSelect
            size="xs"
            label={t('From floor')}
            value={from?.id}
            // Nothing to climb to from the top floor.
            data={options(floors.filter((floor) => above(floor).length))}
            onChange={(event) => changeFrom(event.currentTarget.value)}
          />
          <NativeSelect
            size="xs"
            label={t('To floor')}
            value={toId ?? undefined}
            data={options(arrivals)}
            // The stair rises as far as the floor chosen, whatever height it had.
            onChange={(event) =>
              update({
                toLevelId: event.currentTarget.value as LevelNode['id'],
                totalRise: undefined,
              })
            }
          />
          {node.totalRise != null && (
            <ActionButton
              type="button"
              label={t('Rise up to the floor')}
              onClick={() => update({ totalRise: undefined })}
            />
          )}
        </>
      ) : (
        <Text size="xs" c="dimmed">
          {t('There is no floor above: add one for these stairs to reach.')}
        </Text>
      )}
    </PanelSection>
  )
}
