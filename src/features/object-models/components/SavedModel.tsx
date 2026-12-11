'use client'

/**
 * The object's current model inside the generation modal: thumbnail, "Position"
 * and "Regenerate" actions. Rendered by `ObjectModelGeneration`.
 */

import type { AssetInput } from '@pascal-app/core'
import { Button, Group, Image, Paper, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import styles from './object-catalog.module.css'

/*
 * The object's saved model in the generation modal (`ObjectModelGeneration`):
 * in full with its actions, or, while a new one is on its way, small and
 * without them.
 */

/**
 * The saved model: its thumbnail, "Position" (in the map editor) and, for
 * those who manage the object, "Regenerate model" (a new preview to review).
 */
export function ReadyModel({
  asset,
  onPosition,
  onRegenerate,
}: {
  asset: AssetInput
  onPosition?: (asset: AssetInput) => void
  onRegenerate?: () => void
}) {
  const { t } = useTranslation('map-editor')
  return (
    <div className={styles.preview}>
      {/* Square box sized up front (`.preview img`), so the text and the
          button below don't jump when the picture arrives. */}
      {asset.thumbnail ? (
        <Image alt={asset.name} src={asset.thumbnail} width={512} height={512} />
      ) : null}
      <p>
        {onPosition
          ? t('Your object is ready to position on the map.')
          : t('This object has its 3D model.')}
      </p>
      <div className={styles.actions}>
        {onPosition ? (
          <Button onClick={() => onPosition(asset)} type="button">
            {t('Position')}
          </Button>
        ) : null}
        {onRegenerate ? (
          <Button variant="default" onClick={onRegenerate} type="button">
            {t('Regenerate model')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * The saved model while a new one is generated: small, without actions, so
 * the preview is the one thing to act on, and with the promise that it
 * stays until a new one is approved (closing the window changes nothing).
 */
export function CurrentModel({ asset }: { asset: AssetInput }) {
  const { t } = useTranslation('map-editor')
  return (
    <Paper withBorder p="sm" radius="md">
      <Group gap="sm" wrap="nowrap">
        {asset.thumbnail ? (
          <Image alt="" src={asset.thumbnail} w={56} h={56} radius="md" fit="contain" />
        ) : null}
        <Stack gap={2}>
          <Text size="sm" fw={600}>
            {t('Current model')}
          </Text>
          <Text size="xs" c="dimmed">
            {t('It stays in place until you approve a new one.')}
          </Text>
        </Stack>
      </Group>
    </Paper>
  )
}
