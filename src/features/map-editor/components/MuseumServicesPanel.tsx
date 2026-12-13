'use client'

import { SERVICE_META } from '@/features/map-editor/museum-plugin/markers'
import {
  collectMuseumMarkers,
  type ServiceMarker,
} from '@/features/map-editor/museum-plugin/markers-in-map'
import {
  SERVICE_NODE_TYPE,
  SERVICE_TYPES,
  type ServiceType,
} from '@/features/map-editor/museum-plugin/service-node'
import { useMuseumMarkersStore } from '@/features/map-editor/museum-plugin/services-store'
import { ActionIcon, Badge, Card, Group, Stack, Text, Tooltip } from '@mantine/core'
import { type AnyNode, type AnyNodeId, useScene } from '@pascal-app/core'
import { armToolMode, useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ServiceOpeningHoursField } from '@/features/map-editor/museum-plugin/components/ServiceOpeningHoursField'
import styles from './museum-services-panel.module.css'

/**
 * Services sidebar panel. Lists every service already present in the museum
 * map (they can be authored outside the editor), grouped by service type in
 * one scrollable list, each section with its own "add" action. Unplaced
 * services lead their section. The canvas toolbar's service icons don't
 * filter this list: they scroll to their section (`selectedService`).
 * Placed markers use Pascal's generic move flow; new or legacy unplaced
 * services use the shared marker tool for their first placement.
 */
export function MuseumServicesPanel() {
  const { t } = useTranslation('map-editor')
  // Literal `t()` calls (not a dynamic key) so the labels are extractable.
  const serviceLabel: Record<ServiceType, string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  const nodes = useScene((state) => state.nodes)
  const levelId = useViewer((state) => state.selection.levelId)
  const selectedService = useMuseumMarkersStore((state) => state.selectedService)
  const selectService = useMuseumMarkersStore((state) => state.selectService)
  const sections = useRef<Partial<Record<ServiceType, HTMLElement | null>>>({})

  // One pass over the scene: services bucketed by type, unplaced first
  // (they cannot be routed to yet, so they need attention).
  const byType = useMemo(() => {
    const groups = Object.fromEntries(SERVICE_TYPES.map((type) => [type, []])) as unknown as Record<
      ServiceType,
      ServiceMarker[]
    >
    for (const service of collectMuseumMarkers(nodes as unknown as Record<string, unknown>)
      .services) {
      groups[service.service].push(service)
    }
    for (const list of Object.values(groups))
      list.sort((a, b) => Number(a.placed) - Number(b.placed))
    return groups
  }, [nodes])

  // The toolbar asked for a type: bring its section into view, then clear the
  // request so picking the same icon again scrolls again.
  useEffect(() => {
    if (!selectedService) return
    sections.current[selectedService]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    selectService(null)
  }, [selectedService, selectService])

  const placeOrMoveService = (marker: ServiceMarker) => {
    const node = useScene.getState().nodes[marker.id as AnyNodeId]
    if (!node) return
    if (marker.placed) {
      // Pascal owns surface-aware repositioning once a marker has coordinates.
      useEditor.getState().setMovingNode(node)
    } else {
      // A legacy service has no valid starting position for the generic mover.
      useEditor.getState().setToolDefaults(SERVICE_NODE_TYPE, {
        nodeId: marker.id,
        service: marker.service,
      })
      armToolMode({ mode: 'build', tool: SERVICE_NODE_TYPE })
    }
  }

  const createService = (service: ServiceType) => {
    useEditor.getState().setToolDefaults(SERVICE_NODE_TYPE, { service })
    armToolMode({ mode: 'build', tool: SERVICE_NODE_TYPE })
  }

  const updateService = (nodeId: string, patch: Partial<ServiceMarker>) => {
    useScene.getState().updateNode(nodeId as AnyNodeId, patch as Partial<AnyNode>)
  }

  const removeService = (nodeId: string) => {
    useScene.getState().deleteNode(nodeId as AnyNodeId)
  }

  return (
    // The editor's panel header already names the tab, so no heading here.
    <Stack gap="md" p="sm" className="h-full overflow-y-auto">
      {SERVICE_TYPES.map((type) => {
        const meta = SERVICE_META[type]
        const services = byType[type]
        const addLabel = t('Add {{service}}', { service: serviceLabel[type] })
        return (
          <section
            key={type}
            ref={(element) => {
              sections.current[type] = element
            }}
            aria-labelledby={`services-${type}`}
            className="scroll-mt-(--mantine-spacing-sm)"
          >
            <Group justify="space-between" wrap="nowrap" mb="xs">
              <Group gap="xs" wrap="nowrap">
                <meta.Icon size={16} color={meta.hex} aria-hidden />
                <Text id={`services-${type}`} component="h3" fw={600} size="sm">
                  {serviceLabel[type]}
                </Text>
                <Badge size="xs" variant="light" color="gray">
                  {services.length}
                </Badge>
              </Group>
              <Tooltip label={addLabel}>
                <ActionIcon
                  aria-label={addLabel}
                  disabled={!levelId}
                  variant="default"
                  onClick={() => createService(type)}
                >
                  <Plus size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
            <Stack gap="xs">
              {services.length === 0 && (
                <Text c="dimmed" size="xs">
                  {t('None yet: add one and place it on the map.')}
                </Text>
              )}
              {services.map((node) => (
                <ServiceCard
                  key={node.id}
                  node={node}
                  label={serviceLabel[node.service]}
                  disabled={!levelId}
                  onPlace={() => placeOrMoveService(node)}
                  onRemove={() => removeService(node.id)}
                  onUpdate={(patch) => updateService(node.id, patch)}
                />
              ))}
            </Stack>
          </section>
        )
      })}
    </Stack>
  )
}

/** One service: place/move it, its opening hours, remove it. */
function ServiceCard({
  node,
  label,
  disabled,
  onPlace,
  onRemove,
  onUpdate,
}: {
  node: ServiceMarker
  /** The type's label, shown when the service has no name of its own. */
  label: string
  disabled: boolean
  onPlace: () => void
  onRemove: () => void
  onUpdate: (patch: Partial<ServiceMarker>) => void
}) {
  const { t } = useTranslation('map-editor')
  const meta = SERVICE_META[node.service]
  return (
    <Card withBorder padding="sm" radius="md" className={node.placed ? undefined : styles.unplaced}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="center">
          <Group gap="xs" wrap="nowrap" align="center">
            <Tooltip
              label={
                node.placed ? t('Move this service on the map') : t('Place this service on the map')
              }
            >
              {/* The service's own icon (filled while it still
                  needs a position) tells the kinds apart. */}
              <ActionIcon
                aria-label={
                  node.placed
                    ? t('Move this service on the map')
                    : t('Place this service on the map')
                }
                color={meta.color}
                radius="xl"
                size="lg"
                variant={node.placed ? 'light' : 'filled'}
                disabled={disabled}
                onClick={onPlace}
              >
                <meta.Icon size={18} />
              </ActionIcon>
            </Tooltip>
            <Stack gap={2}>
              <Text fw={500} size="sm">
                {node.name ?? label}
              </Text>
              {!node.placed && (
                <Badge color="yellow" size="xs" variant="light">
                  {t('Not placed')}
                </Badge>
              )}
            </Stack>
          </Group>
          <Tooltip label={t('Remove this service')}>
            <ActionIcon
              aria-label={t('Remove this service')}
              color="red"
              size="sm"
              variant="subtle"
              onClick={(event) => {
                event.stopPropagation()
                onRemove()
              }}
            >
              <Trash2 size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <ServiceOpeningHoursField node={node} onUpdate={onUpdate} />
      </Stack>
    </Card>
  )
}
