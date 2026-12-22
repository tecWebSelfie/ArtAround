'use client'

/**
 * The museum's window inspector, in place of Pascal's (`museum-panels.tsx`):
 * type and size. What it leaves out (panes, sill, shutters, hardware, frame)
 * keeps its stored value.
 */

import { deselect, PanelActions } from '@/features/map-editor/components/PanelActions'
import { useNodePreview } from '@/features/map-editor/lib/use-node-preview'
import { NativeSelect } from '@mantine/core'
import type { WindowNode } from '@pascal-app/core'
import { windowTypeChange } from '@pascal-app/core/building'
import { ActionButton, PanelSection, PanelWrapper, SliderControl } from '@pascal-app/editor'
import { FlipHorizontal2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The smallest side a window can be given, in metres. */
const MIN_SIDE = 0.1

/** `size`, with the rounded corners and the arch of a shaped window kept inside it. */
function resized(node: WindowNode, size: { width?: number; height?: number }): Partial<WindowNode> {
  const { width, height } = { width: node.width, height: node.height, ...size }
  const maxRadius = Math.min(width, height) / 2
  if (node.openingShape === 'arch')
    return { ...size, archHeight: Math.min(node.archHeight, height) }
  if (node.openingShape === 'rounded')
    return {
      ...size,
      cornerRadius: Math.min(node.cornerRadius, maxRadius),
      openingCornerRadii: node.openingCornerRadii.map((radius) =>
        Math.min(radius, maxRadius),
      ) as WindowNode['openingCornerRadii'],
    }
  return size
}

export function WindowPanel({ node }: { node: WindowNode }) {
  const { t } = useTranslation('map-editor')
  const { shown, preview, commit, cancel } = useNodePreview(node)
  const isHole = shown.openingKind === 'opening'
  // Pascal stores an awning hinged at the bottom as a type of its own, and
  // lists the two as one.
  const type = shown.windowType === 'hopper' ? 'awning' : shown.windowType

  const changeType = (next: string) => {
    if (next === 'opening') commit({ openingKind: 'opening' })
    // The window the hole had before.
    else if (next === type) commit({ openingKind: 'window' })
    else
      commit({
        openingKind: 'window',
        ...windowTypeChange(node, next as WindowNode['windowType']),
      })
  }

  const slider = {
    onCommit: () => commit(),
    onCancel: cancel,
    restoreOnCommit: false,
    previewWhileTyping: true,
    unit: 'm',
    precision: 2,
    step: 0.01,
    min: MIN_SIDE,
  }

  return (
    <PanelWrapper
      icon="/icons/window.webp"
      title={node.name || t('Window')}
      width={320}
      onClose={deselect}
    >
      <PanelSection title={t('Type and size')}>
        <NativeSelect
          size="xs"
          label={t('Window type')}
          value={isHole ? 'opening' : type}
          onChange={(event) => changeType(event.currentTarget.value)}
          data={[
            { value: 'opening', label: t('Open hole, no window') },
            { value: 'fixed', label: t('Fixed window') },
            { value: 'casement', label: t('Casement window') },
            { value: 'tilt-turn', label: t('Tilt and turn window') },
            { value: 'sliding', label: t('Sliding window') },
            { value: 'awning', label: t('Awning window') },
            { value: 'single-hung', label: t('Sash window, one sash moves') },
            { value: 'double-hung', label: t('Sash window, both sashes move') },
            { value: 'louvered', label: t('Louvered window') },
            { value: 'bay', label: t('Bay window') },
            { value: 'bow', label: t('Bow window') },
          ]}
        />
        <SliderControl
          {...slider}
          label={t('Width')}
          value={shown.width}
          onChange={(width) => preview(resized(node, { width }))}
        />
        <SliderControl
          {...slider}
          label={t('Height')}
          value={shown.height}
          onChange={(height) => preview(resized(node, { height }))}
        />
      </PanelSection>

      <PanelActions node={node}>
        {!isHole && (
          <ActionButton
            type="button"
            icon={<FlipHorizontal2 size={14} />}
            label={t('Flip side')}
            onClick={() =>
              commit({
                side: node.side === 'front' ? 'back' : 'front',
                rotation: [node.rotation[0], node.rotation[1] + Math.PI, node.rotation[2]],
              })
            }
          />
        )}
      </PanelActions>
    </PanelWrapper>
  )
}
