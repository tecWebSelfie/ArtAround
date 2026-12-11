'use client'

/**
 * Notifies the user when one of their model generations has a preview, a final
 * model or an error. Mounted by `MapEditor` and `ObjectModelActions`; see
 * docs/interactive-object-models.md.
 */

import { modelErrorMessage } from '../lib/model-error'
import {
  modelObjectOptions,
  objectLibraryKey,
  startedModelJobsOptions,
} from '@/features/object-models/lib/model-generation-client'
import { isFinalModelJob, type ObjectModelJob } from '@/features/object-models/lib/model-generation'
import type { Object as MuseumObject } from '@/payload-types'
import { Button, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** How far back the first read looks, so a client clock ahead of the server's misses nothing. */
const CLOCK_SLACK_MS = 5 * 60_000

type Outcome = 'preview' | 'model' | 'failed'

/** What a finished job means for the user; null while it is still running. */
function outcome(job: ObjectModelJob): Outcome | null {
  if (job.hasError) return 'failed'
  if (!job.completedAt) return null
  return isFinalModelJob(job) ? 'model' : 'preview'
}

/**
 * Tells the map editor's user when one of their model generations moves on,
 * wherever they are in the editor: the generation modal says "you can close
 * this window", so its own progress can't be the only signal. A preview
 * waits for the user's review (Mint's review mode: no final model, and no
 * credits spent on it, until they approve), so "Preview ready" is the
 * notification that matters most. Each notification reopens the object's
 * generation modal (`onOpen`), which resumes at the job's current step.
 *
 * Mounted once by the editor, and by the object page for its managers
 * (`ObjectModelActions`). Jobs already finished when it mounts are
 * recorded silently; only changes seen afterwards notify.
 */
export function ModelGenerationNotifier({
  onOpen,
  placeable = true,
  onModelSaved,
}: {
  onOpen: (object: MuseumObject) => void
  /** In the map editor a saved model is placed; elsewhere it is only shown. */
  placeable?: boolean
  /** A model was saved (e.g. the object page refreshes its 3D view). */
  onModelSaved?: () => void
}) {
  const { t } = useTranslation('map-editor')
  const client = useQueryClient()
  const [since] = useState(() => new Date(Date.now() - CLOCK_SLACK_MS).toISOString())
  const { data: jobs } = useQuery(startedModelJobsOptions(since))
  /** Job id → the outcome already handled (null: seen running). */
  const seen = useRef<Map<string, Outcome | null> | null>(null)

  useEffect(() => {
    if (!jobs) return
    const first = seen.current === null
    seen.current ??= new Map()
    for (const job of jobs) {
      const id = String(job.id)
      const result = outcome(job)
      const handled = seen.current.get(id)
      seen.current.set(id, result)
      if (first || !result || handled === result) continue
      void notify(job, result)
    }

    async function notify(job: ObjectModelJob, result: Outcome) {
      const objectId = job.input.objectId
      if (result === 'model') {
        // The catalog and any open modal pick up the saved model.
        await Promise.all([
          client.invalidateQueries({ queryKey: objectLibraryKey }),
          client.invalidateQueries({ queryKey: ['model-object', objectId] }),
        ])
        onModelSaved?.()
      }
      const object = await client.query(modelObjectOptions(objectId)).catch(() => null)
      const name = object?.name ?? t('Your object')
      const copy = {
        preview: {
          title: t('Preview ready: {{name}}', { name }),
          message: t('Review it to create the 3D model.'),
          action: t('Review the preview'),
        },
        model: {
          title: t('Model ready: {{name}}', { name }),
          message: placeable
            ? t('Your object is ready to position on the map.')
            : t('This object has its 3D model.'),
          action: placeable ? t('Position') : t('Open'),
        },
        failed: {
          title: t('Model generation failed: {{name}}', { name }),
          message: modelErrorMessage(t, job.error),
          action: t('Open'),
        },
      }[result]
      const id = `model-job-${job.id}-${result}`
      notifications.show({
        id,
        color: result === 'failed' ? 'red' : undefined,
        title: copy.title,
        // Actions wait for the user: these never close on their own.
        autoClose: false,
        message: (
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{copy.message}</Text>
            {object ? (
              <Button
                size="xs"
                variant="default"
                onClick={() => {
                  notifications.hide(id)
                  onOpen(object)
                }}
              >
                {copy.action}
              </Button>
            ) : null}
          </Stack>
        ),
      })
    }
    // `onOpen` may be a new function each render: harmless, `seen` keeps
    // every outcome to one notification.
  }, [jobs, client, t, onOpen, placeable, onModelSaved])

  return null
}
