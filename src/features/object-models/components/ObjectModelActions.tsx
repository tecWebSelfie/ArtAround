'use client'

/**
 * Object page: the "Manage" button for the object's managers, with
 * "Generate/Regenerate 3D model" among its tools (the route decides who sees it; the endpoint checks again). Rendered by
 * `object/[id]/page.tsx`; opens `ObjectModelGeneration`.
 */

import { modelObjectOptions } from '@/features/object-models/lib/model-generation-client'
import { ActionRow } from '@/components/mantine/ActionRow'
import { useActionsPanel } from '@/components/mantine/ActionsPanel'
import { ManageDocument } from '@/features/editing/components/ManageDocument'
import type { EditorViewer } from '@/features/map-editor/lib/editor-viewer'
import type { Object as MuseumObject } from '@/payload-types'
import { useModals } from '@mantine/modals'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { ModelGenerationNotifier } from './ModelGenerationNotifier'
import { ObjectModelGeneration } from './ObjectModelGeneration'

/**
 * The object page's 3D model action, for those who manage the object (the
 * page renders it only when they may update it; the endpoint checks again):
 * "Regenerate 3D model" when it has a generated model, "Generate 3D model"
 * when it has none (the automatic generation failed or stood down). Both
 * open the editor's generation modal (preview, review, approval), and the
 * notifier tells them when the preview or the model is ready, here as in
 * the map editor. A hand-uploaded model is never offered for regeneration.
 */
export function ObjectModelActions({
  objectId,
  name,
  hasModel,
  viewer,
}: {
  objectId: string
  name: string
  hasModel: boolean
  viewer: EditorViewer
}) {
  const { t } = useTranslation('map-editor')
  const modals = useModals()
  const client = useQueryClient()
  const router = useRouter()

  const open = useCallback(
    (object: MuseumObject, regenerate = false) => {
      modals.openModal({
        title: object.name,
        size: 'lg',
        closeButtonProps: { 'aria-label': t('Close') },
        // A model saved meanwhile shows in the page's 3D view.
        onClose: () => router.refresh(),
        // No "Position" here: placing belongs to the map editor.
        children: <ObjectModelGeneration viewer={viewer} object={object} regenerate={regenerate} />,
      })
    },
    [modals, router, t, viewer],
  )

  async function openForObject() {
    // The source-locale document (the modal's prompt is its description).
    // "Regenerate" opens straight on the form that replaces the model.
    open(await client.query({ ...modelObjectOptions(objectId), staleTime: 0 }), hasModel)
  }

  return (
    <>
      <ManageDocument collection="objects" id={objectId} name={name} canEdit>
        <ModelRow hasModel={hasModel} onOpen={() => void openForObject()} />
      </ManageDocument>
      {/* Outside the panel: it must keep watching while the panel is closed. */}
      <ModelGenerationNotifier
        onOpen={(object) => open(object)}
        placeable={false}
        onModelSaved={() => router.refresh()}
      />
    </>
  )
}

function ModelRow({ hasModel, onOpen }: { hasModel: boolean; onOpen: () => void }) {
  const { t } = useTranslation('map-editor')
  const { closeThen } = useActionsPanel()
  const Icon = hasModel ? RefreshCw : Sparkles
  return (
    <ActionRow
      icon={<Icon size={20} aria-hidden />}
      title={hasModel ? t('Regenerate 3D model') : t('Generate 3D model')}
      hint={t('With a preview to approve first')}
      onClick={() => closeThen(onOpen)}
    />
  )
}
