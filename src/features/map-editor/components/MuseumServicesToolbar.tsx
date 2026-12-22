'use client'

import { EXIT_ENTRANCE_NODE_TYPE } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import type { ExitEntranceDirection } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { EXIT_ENTRANCE_META, SERVICE_META } from '@/features/map-editor/museum-plugin/markers'
import { SERVICE_TYPES, type ServiceType } from '@/features/map-editor/museum-plugin/service-node'
import { useMuseumMarkersStore } from '@/features/map-editor/museum-plugin/services-store'
import { ActionIcon, Divider, Paper, Tooltip } from '@mantine/core'
import { useScene } from '@pascal-app/core'
import { armToolMode, showSidebarPanel, useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { useTranslation } from 'react-i18next'
import styles from './museum-services-toolbar.module.css'

/**
 * Right-hand canvas toolbar for museum markers. Service icons open the services
 * sidebar panel at that service's section (services can be authored elsewhere,
 * so the panel lists everything already in the map, grouped by type); entrance/exit icons arm the shared marker placement tool
 * so staff draw them directly on the map.
 */
export function MuseumServicesToolbar() {
  const { t } = useTranslation('map-editor')
  // Literal `t()` calls (not `t(\`service.${type}\`)`) so `i18next-cli extract`
  // sees every label; the type-keyed lookup is only used for rendering.
  const serviceLabel: Record<ServiceType, string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  const markerLabel: Record<ExitEntranceDirection, string> = {
    entrance: t('Entrance'),
    exit: t('Exit'),
  }
  const levelId = useViewer((state) => state.selection.levelId)
  const readOnly = useScene((state) => state.readOnly)
  const toolMode = useEditor((state) => state.toolMode)
  const armedDirection = useEditor(
    (state) => state.toolDefaults[EXIT_ENTRANCE_NODE_TYPE]?.direction,
  )
  const hidden = useEditor(
    (state) => state.isPreviewMode || state.isCaptureMode || state.workspaceMode !== 'edit',
  )
  const selectService = useMuseumMarkersStore((state) => state.selectService)

  if (readOnly || hidden) return null

  /** Arm the marker tool with per-kind defaults (see `MarkerPlacementTool`). */
  const armMarker = (kind: string, defaults: Record<string, unknown>) => {
    useEditor.getState().setToolDefaults(kind, defaults)
    armToolMode({ mode: 'build', tool: kind })
  }

  return (
    <Paper className={styles.toolbar} role="group" aria-label={t('Museum services')}>
      {SERVICE_TYPES.map((type) => {
        const { Icon, color } = SERVICE_META[type]
        return (
          <Tooltip key={type} label={serviceLabel[type]} position="left">
            <ActionIcon
              aria-label={serviceLabel[type]}
              color={color}
              variant="default"
              size={44}
              type="button"
              onClick={() => {
                // Not a filter: the panel scrolls to this type's section.
                selectService(type)
                armToolMode({ mode: 'select' })
                showSidebarPanel('services')
              }}
            >
              <Icon size={20} />
            </ActionIcon>
          </Tooltip>
        )
      })}
      <Divider />
      {(['entrance', 'exit'] as const).map((direction) => {
        const { Icon, color } = EXIT_ENTRANCE_META[direction]
        // Both share one tool: only the direction being placed is lit.
        const armed =
          toolMode.mode === 'build' &&
          toolMode.tool === EXIT_ENTRANCE_NODE_TYPE &&
          armedDirection === direction
        return (
          <Tooltip key={direction} label={markerLabel[direction]} position="left">
            <ActionIcon
              aria-label={markerLabel[direction]}
              aria-pressed={armed}
              color={color}
              variant={armed ? 'light' : 'default'}
              size={44}
              type="button"
              disabled={!levelId}
              onClick={() => armMarker(EXIT_ENTRANCE_NODE_TYPE, { direction })}
            >
              <Icon size={20} />
            </ActionIcon>
          </Tooltip>
        )
      })}
    </Paper>
  )
}
