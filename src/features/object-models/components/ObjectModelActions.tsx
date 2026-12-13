'use client'

/**
 * Object page: "Generate/Regenerate 3D model" button for the object's managers
 * (the route decides who sees it; the endpoint checks again). Rendered by
 * `object/[id]/page.tsx`; opens `ObjectModelGeneration`.
 */

import { modelObjectOptions } from '@/features/object-models/lib/model-generation-client'
import type { EditorViewer } from '@/features/map-editor/lib/editor-viewer'
import type { Object as MuseumObject } from '@/payload-types'
import { Button } from '@mantine/core'
import { useModals } from '@mantine/modals'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'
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
  hasModel,
  viewer,
}: {
  objectId: string
  hasModel: boolean
  viewer: EditorViewer
}) {
  const { t } = useTranslation('map-editor')
  const modals = useModals()
  const client = useQueryClient()
  const router = useRouter()
  const [opening, setOpening] = useState(false)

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
    setOpening(true)
    try {
      // The source-locale document (the modal's prompt is its description).
      // "Regenerate" opens straight on the form that replaces the model.
      open(await client.query({ ...modelObjectOptions(objectId), staleTime: 0 }), hasModel)
    } finally {
      setOpening(false)
    }
  }

  return (
    <>
      <Button
        variant="default"
        loading={opening}
        leftSection={
          hasModel ? <RefreshCw size={16} aria-hidden /> : <Sparkles size={16} aria-hidden />
        }
        onClick={openForObject}
        type="button"
      >
        {hasModel ? t('Regenerate 3D model') : t('Generate 3D model')}
      </Button>
      <ModelGenerationNotifier
        onOpen={(object) => open(object)}
        placeable={false}
        onModelSaved={() => router.refresh()}
      />
    </>
  )
}
