/**
 * The generation modal: ties the job (`useModelGeneration`) to the form, steps
 * and saved model. Opened from `ObjectCatalogPanel` (map editor) and
 * `ObjectModelActions` (object page); see docs/interactive-object-models.md.
 */

import { modelErrorMessage } from '../lib/model-error'
import type { EditorViewer } from '@/features/map-editor/lib/editor-viewer'
import type { Object as MuseumObject } from '@/payload-types'
import type { AssetInput } from '@pascal-app/core'
import { Button, Textarea } from '@mantine/core'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './object-catalog.module.css'
import { useModelGeneration } from '../hooks/use-model-generation'
import { CurrentModel, ReadyModel } from './SavedModel'
import { GenerationForm } from './GenerationForm'
import { GenerationStatus, PreviewReview } from './GenerationSteps'

/**
 * The UI observes Payload jobs; server workflows own all generation and saving.
 *
 * Anyone may generate a missing model, but only the object's owner steers it
 * (prompt, reference images, revision feedback). For everyone else the form
 * offers a plain "generate from the object's data" action; the endpoint
 * enforces the same rule (`src/endpoints/objectModelGeneration.ts`).
 */
export function ObjectModelGeneration({
  object,
  onPosition,
  viewer,
  regenerate,
}: {
  object?: MuseumObject
  /** Puts the saved model in hand (the map editor); omitted elsewhere. */
  onPosition?: (asset: AssetInput) => void
  viewer: EditorViewer
  /** Opens on the form that replaces the saved model ("Regenerate" entry points). */
  regenerate?: boolean
}) {
  const id = useId()
  const { t } = useTranslation('map-editor')
  const {
    view,
    replacing,
    objectId,
    generation,
    job,
    pending,
    previewReady,
    operation,
    previewImage,
    canSteer,
    form,
    command,
    references,
    chooseReferences,
    submit,
    review,
    startRegeneration,
    cancelRegeneration,
  } = useModelGeneration({ object, viewer, regenerate })
  return (
    <div className={styles.form}>
      <GenerationStatus
        loading={generation.isLoading && Boolean(objectId)}
        failed={generation.isError}
        onRetry={() => generation.refetch()}
        job={job}
        pending={pending}
      />

      {view.asset && (
        <ReadyModel
          asset={view.asset}
          onPosition={onPosition}
          onRegenerate={view.canRegenerate ? startRegeneration : undefined}
        />
      )}

      {view.current && <CurrentModel asset={view.current} />}

      {previewReady ? (
        <PreviewReview
          replacing={replacing}
          image={previewImage}
          imageFailed={operation.isError}
          feedback={
            canSteer ? (
              <Textarea
                id={`${id}-feedback`}
                label={t('What would you like to change?')}
                maxLength={2000}
                {...form.getInputProps('feedback')}
              />
            ) : null
          }
          busy={command.isPending}
          onApprove={() => review('approve')}
          onRevise={canSteer ? () => review('revise') : undefined}
          canRevise={Boolean(form.values.feedback.trim())}
        />
      ) : null}

      {view.savingModel && <p role="status">{t('Loading saved model…')}</p>}
      {view.retrySave ? (
        <Button
          variant="default"
          loading={command.isPending}
          onClick={() => review('approve')}
          type="button"
        >
          {t('Retry saving model')}
        </Button>
      ) : null}
      {view.form ? (
        <GenerationForm
          idPrefix={id}
          existingName={view.existingName}
          wikidataId={object?.wikidataId ?? ''}
          markedFlat={Boolean(object?.flatWork?.surface)}
          canSteer={canSteer}
          form={form}
          onSubmit={submit}
          references={references}
          onReferences={chooseReferences}
          busy={form.submitting || command.isPending}
          onCancel={view.canRegenerate ? cancelRegeneration : undefined}
        />
      ) : null}
      {Object.entries({
        prompt: form.errors.prompt,
        feedback: form.errors.feedback,
        command: command.error && modelErrorMessage(t, command.error),
      }).map(([slot, message]) =>
        message ? (
          <p key={slot} className={styles.error} role="alert">
            {message}
          </p>
        ) : null,
      )}
    </div>
  )
}
