'use client'

/**
 * The museum's lift inspector, in place of Pascal's (`museum-panels.tsx`): the
 * floors it joins, its size and its walls. What it leaves out (doors, speed,
 * per-floor access, calling the cab) keeps its stored value.
 */

import { deselect, PanelActions, RotateAction } from '@/features/map-editor/components/PanelActions'
import { PanelChoice } from '@/features/map-editor/components/PanelChoice'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import { NativeSelect, Text } from '@mantine/core'
import {
  type ElevatorNode,
  getLevelDisplayName,
  type LevelNode,
  normalizeElevatorDimensions,
  resolveElevatorBuildingLevels,
  resolveElevatorServiceLevels,
  useScene,
} from '@pascal-app/core'
import {
  PanelSection,
  PanelWrapper,
  resolveElevatorSupportY,
  SliderControl,
} from '@pascal-app/editor'
import { useTranslation } from 'react-i18next'

/** The cab's sides, in metres: Pascal's own minimum, and more than any goods lift. */
const MIN_SIDE = 0.8
const MAX_SIDE = 6

export function ElevatorPanel({ node }: { node: ElevatorNode }) {
  const { t } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)

  // The door and the shaft follow the cab.
  const resize = (size: { width?: number; depth?: number }) =>
    preview({ ...size, ...normalizeElevatorDimensions({ ...node, ...size }) })

  const slider = {
    onCommit: () => commit(),
    onCancel: cancel,
    restoreOnCommit: false,
    previewWhileTyping: true,
    unit: 'm',
    precision: 2,
    step: 0.05,
    min: MIN_SIDE,
    max: MAX_SIDE,
  }

  return (
    <PanelWrapper
      icon="/icons/elevator.webp"
      title={node.name || t('Lift')}
      width={320}
      onClose={deselect}
    >
      <ElevatorFloorsSection node={node} update={commit} />

      <PanelSection title={t('Size and walls')}>
        <SliderControl
          {...slider}
          label={t('Width')}
          value={shown.width}
          onChange={(width) => resize({ width })}
        />
        <SliderControl
          {...slider}
          label={t('Depth')}
          value={shown.depth}
          onChange={(depth) => resize({ depth })}
        />
        <PanelChoice
          label={t('Walls')}
          value={shown.shaftStyle}
          options={[
            { value: 'solid', label: t('Solid') },
            { value: 'glass', label: t('Glass') },
          ]}
          onChange={(shaftStyle) => commit({ shaftStyle })}
        />
      </PanelSection>

      <PanelActions node={node}>
        <RotateAction onRotate={(angle) => commit({ rotation: node.rotation + angle })} />
      </PanelActions>
    </PanelWrapper>
  )
}

/** The floors the lift serves, first to last; the visitors' routes change floor there. */
function ElevatorFloorsSection({
  node,
  update,
}: {
  node: ElevatorNode
  update: (patch: Partial<ElevatorNode>) => void
}) {
  const { t } = useTranslation('map-editor')
  const nodes = useScene((state) => state.nodes)
  const floors = resolveElevatorBuildingLevels(node, nodes)
  const served = resolveElevatorServiceLevels(node, nodes)
  const [from, to] = [served[0], served.at(-1)]
  const above = (level: LevelNode | undefined) =>
    floors.filter((floor) => level && floor.level > level.level)
  const options = (levels: LevelNode[]) =>
    levels.map((level) => ({ value: level.id, label: getLevelDisplayName(level) }))

  /** Both ends are written, whichever way round (or older) they were stored. */
  const serve = (first: LevelNode | undefined, last: LevelNode | undefined) => {
    if (!first || !last) return
    const isServed = floors.some(
      ({ id, level }) => id === node.defaultLevelId && level >= first.level && level <= last.level,
    )
    const [x, , z] = node.position
    // The shaft starts on what stands under it at its lowest floor.
    const y = resolveElevatorSupportY({
      buildingId: first.parentId,
      preferredLevelId: first.id,
      x,
      z,
    })
    update({
      fromLevelId: first.id,
      toLevelId: last.id,
      defaultLevelId: isServed ? node.defaultLevelId : first.id,
      servedLevelIds: undefined,
      ...(first.id === from?.id ? {} : { position: [x, y, z] }),
    })
  }

  return (
    <PanelSection title={t('Floors')}>
      {floors.length > 1 ? (
        <>
          <NativeSelect
            size="xs"
            label={t('From floor')}
            value={from?.id}
            data={options(floors.filter((floor) => above(floor).length))}
            onChange={(event) => {
              const first = floors.find(({ id }) => id === event.currentTarget.value)
              const reachable = above(first)
              serve(first, reachable.find(({ id }) => id === to?.id) ?? reachable[0])
            }}
          />
          <NativeSelect
            size="xs"
            label={t('To floor')}
            value={to?.id}
            data={options(above(from))}
            onChange={(event) =>
              serve(
                from,
                floors.find(({ id }) => id === event.currentTarget.value),
              )
            }
          />
        </>
      ) : (
        <Text size="xs" c="dimmed">
          {t('There is only one floor: add another for this lift to reach.')}
        </Text>
      )}
    </PanelSection>
  )
}
