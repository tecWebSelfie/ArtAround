'use client'

/**
 * The museum's door inspector, in place of Pascal's (`museum-panels.tsx`):
 * type, size, which way it opens, and how far it is open. What it leaves out
 * (hardware, leaf segments, frame, trim) keeps its stored value.
 */

import { PanelChoice } from '@/features/map-editor/components/PanelChoice'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import { NativeSelect } from '@mantine/core'
import {
  type DoorNode,
  doorPositionForFacing,
  isOperationDoorType,
  useInteractive,
  useScene,
} from '@pascal-app/core'
import { doorTypeChange } from '@pascal-app/core/building'
import {
  ActionButton,
  ActionGroup,
  duplicateNodeAndPickUp,
  PanelSection,
  PanelWrapper,
  SliderControl,
  triggerSFX,
  useEditor,
} from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Copy, FlipHorizontal2, Move, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Pascal's own limits for the door sliders, in metres. */
const MIN_WIDTH = 0.5
const MAX_WIDTH = 3
const MIN_HEIGHT = 1

const SWING_TYPES: DoorNode['doorType'][] = ['hinged', 'double', 'french']

export function DoorPanel({ node }: { node: DoorNode }) {
  const { t } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)
  const isPassage = shown.openingKind === 'opening'

  const deselect = () => useViewer.getState().setSelection({ selectedIds: [] })

  /**
   * The action menu's Open/Close only previews a door (`useInteractive`) and
   * hides the stored state: dropped as soon as the stored one is edited.
   */
  const showStoredOpening = () => useInteractive.getState().removeDoorOpenState(node.id)

  const changeType = (type: string) => {
    showStoredOpening()
    if (type === 'opening') commit({ openingKind: 'opening' })
    // The leaf the passage had before: it comes back at the passage's size.
    else if (type === node.doorType) commit({ openingKind: 'door' })
    else
      commit({
        openingKind: 'door',
        ...doorTypeChange(node, type as Parameters<typeof doorTypeChange>[1]),
      })
  }

  // A door stands on the floor (its position is its centre), and its handle
  // keeps its relative height, inside the leaf.
  const resizeHeight = (height: number) =>
    preview({
      height,
      position: [node.position[0], height / 2, node.position[2]],
      handleHeight: Math.min(
        Math.max((node.handleHeight * height) / node.height, 0.5),
        Math.max(0.5, height - 0.1),
      ),
    })

  const flip = () => {
    const rotation: DoorNode['rotation'] = [
      node.rotation[0],
      node.rotation[1] + Math.PI,
      node.rotation[2],
    ]
    commit({
      side: node.side === 'front' ? 'back' : 'front',
      rotation,
      position: doorPositionForFacing(node, rotation),
    })
  }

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

  const slider = { onCommit: () => commit(), onCancel: cancel, restoreOnCommit: false }

  return (
    <PanelWrapper
      icon="/icons/door.webp"
      title={node.name || t('Door')}
      width={320}
      onClose={deselect}
    >
      <PanelSection title={t('Type and size')}>
        <NativeSelect
          size="xs"
          label={t('Door type')}
          value={isPassage ? 'opening' : shown.doorType}
          onChange={(event) => changeType(event.currentTarget.value)}
          data={[
            { value: 'opening', label: t('Open passage, no door') },
            { value: 'hinged', label: t('Single door') },
            { value: 'double', label: t('Double door') },
            { value: 'french', label: t('French door') },
            { value: 'folding', label: t('Folding door') },
            { value: 'sliding', label: t('Sliding door') },
            { value: 'pocket', label: t('Pocket door') },
            { value: 'barn', label: t('Barn door') },
          ]}
        />
        <SliderControl
          {...slider}
          previewWhileTyping
          label={t('Width')}
          unit="m"
          precision={2}
          step={0.01}
          min={MIN_WIDTH}
          // A wider passage already on the map must not shrink at the first touch.
          max={Math.max(MAX_WIDTH, node.width)}
          value={shown.width}
          onChange={(width) => preview({ width })}
        />
        <SliderControl
          {...slider}
          previewWhileTyping
          label={t('Height')}
          unit="m"
          precision={2}
          step={0.01}
          min={MIN_HEIGHT}
          value={shown.height}
          onChange={resizeHeight}
        />
      </PanelSection>

      {!isPassage && (
        <DoorOpeningSection
          shown={shown}
          commit={commit}
          preview={(patch) => {
            showStoredOpening()
            preview(patch)
          }}
          slider={slider}
        />
      )}

      <PanelSection title={t('Actions')}>
        <ActionGroup className="grid grid-cols-2">
          <ActionButton type="button" icon={<Move size={14} />} label={t('Move')} onClick={move} />
          {!isPassage && (
            <ActionButton
              type="button"
              icon={<FlipHorizontal2 size={14} />}
              label={t('Flip side')}
              onClick={flip}
            />
          )}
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
    </PanelWrapper>
  )
}

/** Which way the door opens, and how far it is open. */
function DoorOpeningSection({
  shown,
  commit,
  preview,
  slider,
}: {
  shown: DoorNode
  commit: (patch: Partial<DoorNode>) => void
  preview: (patch: Partial<DoorNode>) => void
  /** How the panel's sliders store and cancel what they preview. */
  slider: { onCommit: () => void; onCancel: () => void; restoreOnCommit: boolean }
}) {
  const { t } = useTranslation('map-editor')
  const isSwing = SWING_TYPES.includes(shown.doorType)
  const slides = !isSwing && shown.doorType !== 'folding'
  // Swing doors store an angle, every other kind a share from 0 to 1.
  const isOperation = isOperationDoorType(shown.doorType)
  const sides = [
    { value: 'left' as const, label: t('Left') },
    { value: 'right' as const, label: t('Right') },
  ]

  return (
    <PanelSection title={t('Opening')}>
      {shown.doorType === 'hinged' && (
        <PanelChoice
          label={t('Hinges')}
          value={shown.hingesSide}
          options={sides}
          // The handle stays on the free edge, opposite the hinges.
          onChange={(hingesSide) =>
            commit({ hingesSide, handleSide: hingesSide === 'left' ? 'right' : 'left' })
          }
        />
      )}
      {isSwing && (
        <PanelChoice
          label={t('Opens')}
          value={shown.swingDirection}
          options={[
            { value: 'inward', label: t('Inward') },
            { value: 'outward', label: t('Outward') },
          ]}
          onChange={(swingDirection) => commit({ swingDirection })}
        />
      )}
      {slides && (
        <PanelChoice
          label={t('Slides to')}
          value={shown.slideDirection}
          options={sides}
          onChange={(slideDirection) => commit({ slideDirection })}
        />
      )}
      {/* Visitors' routes go through a door only when it is stored open
          (`tour-navigation/lib/doors.ts`). */}
      <SliderControl
        {...slider}
        label={t('How far open')}
        unit={isOperation ? '%' : '°'}
        step={5}
        min={0}
        max={isOperation ? 100 : 90}
        value={Math.round(
          isOperation ? shown.operationState * 100 : (shown.swingAngle * 180) / Math.PI,
        )}
        onChange={(value) =>
          preview(
            isOperation ? { operationState: value / 100 } : { swingAngle: (value * Math.PI) / 180 },
          )
        }
      />
    </PanelSection>
  )
}
