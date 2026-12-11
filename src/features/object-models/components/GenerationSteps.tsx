'use client'

/**
 * Read-only steps of the generation modal (job status, preview to approve or
 * revise). Rendered only by `ObjectModelGeneration`.
 */

import { isFinalModelJob } from '@/features/object-models/lib/model-generation'
import { modelErrorMessage } from '../lib/model-error'
import { Button, Image } from '@mantine/core'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './object-catalog.module.css'

/*
 * Steps of the generation modal (`ObjectModelGeneration`) that only show
 * what the job says: its status, and the preview to approve or revise.
 */

/** Where the generation job stands: loading, unreachable, failed, or running. */
export function GenerationStatus({
  loading,
  failed,
  onRetry,
  job,
  pending,
}: {
  loading: boolean
  failed: boolean
  onRetry: () => void
  job:
    { hasError?: boolean | null; error?: unknown; workflowSlug?: string | null } | null | undefined
  pending: boolean
}) {
  const { t } = useTranslation('map-editor')
  return (
    <>
      {loading ? <p role="status">{t('Checking generation status…')}</p> : null}
      {failed ? (
        <p className={styles.error} role="alert">
          {t('Could not load generation status.')}{' '}
          <Button variant="default" onClick={onRetry} type="button">
            {t('Retry')}
          </Button>
        </p>
      ) : null}
      {job?.hasError ? (
        <p className={styles.error} role="alert">
          {modelErrorMessage(t, job.error)}
        </p>
      ) : null}
      {pending ? (
        <div className={styles.status} role="status">
          <strong>
            {isFinalModelJob(job)
              ? t('Creating and saving your model…')
              : t('Preparing your preview…')}
          </strong>
          {/* `ModelGenerationNotifier` (mounted by the editor) keeps this promise. */}
          <p className={styles.hint}>
            {isFinalModelJob(job)
              ? t('You can close this window: we will let you know when the model is ready.')
              : t(
                  'You can close this window: we will let you know when the preview is ready to review. The 3D model is created only after you approve it.',
                )}
          </p>
        </div>
      ) : null}
    </>
  )
}

/**
 * The preview to review before the final model: approve it, or (the owner
 * only) describe a change and revise it.
 */
export function PreviewReview({
  replacing,
  image,
  imageFailed,
  feedback,
  busy,
  onApprove,
  onRevise,
  canRevise,
}: {
  /** The approved model replaces the object's current one. */
  replacing: boolean
  image: string | null | undefined
  imageFailed: boolean
  feedback: ReactNode
  busy: boolean
  onApprove: () => void
  onRevise?: () => void
  canRevise: boolean
}) {
  const { t } = useTranslation('map-editor')
  return (
    <section className={styles.preview} aria-label={t('Model preview')}>
      {image ? (
        <Image alt={t('Generated object preview')} src={image} width={512} height={512} />
      ) : (
        <p role="status">
          {imageFailed
            ? t('Could not load the preview image. Try reopening this window.')
            : t('Loading preview…')}
        </p>
      )}
      <p className={styles.hint}>{t('Review this preview before creating the final 3D model.')}</p>
      {feedback}
      <div className={styles.actions}>
        <Button loading={busy} onClick={onApprove} type="button">
          {replacing ? t('Approve and replace the model') : t('Approve and create model')}
        </Button>
        {onRevise ? (
          <Button variant="default" disabled={busy || !canRevise} onClick={onRevise} type="button">
            {t('Revise preview')}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
