'use client'

import { MAX_UPLOAD_BYTES, RASTER_IMAGE_MIME_TYPES } from '@/fields/inertUpload'
import type { PictureCollection } from '@/lib/picture'
import { payloadSdk } from '@/payload-sdk'
import {
  AspectRatio,
  Box,
  Button,
  FileButton,
  Image,
  Input,
  Overlay,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * The cover picture field of the editing forms (object, content, tour): a
 * wide, cover-shaped picker (16:9, like the picture will be shown at the
 * top of the page) whose whole area opens the file chooser, so it reads as
 * "this is where the picture goes" instead of a row of small buttons. With
 * a picture the removal moves into the card, like the media controls on
 * the detail pages. The picked file stays in the browser until the form is
 * saved; `saveCover` then uploads it to the document's picture collection
 * (which derives the card and cover sizes, src/fields/imageUpload.ts) and
 * returns the id to store.
 */

/** A picture already stored: its upload document's id and preview URL. */
export type CurrentImage = { id: string; url?: string | null }

/** What the author did: nothing (`null`), picked a new file, or removed it. */
export type CoverChange = null | File | 'remove'

export function CoverImageInput({
  current,
  change,
  onChange,
}: {
  current?: CurrentImage | null
  change: CoverChange
  onChange: (change: CoverChange) => void
}) {
  const { t } = useTranslation('editing')
  const emptyField = useRef<() => void>(null)
  // The last file chosen was not a picture the server takes: said here at once,
  // rather than by the server (in English) once the whole form is saved.
  const [refused, setRefused] = useState(false)
  // A blob URL for the picked file's preview, derived from the file and
  // revoked when replaced or unmounted.
  const pickedUrl = useMemo(
    () => (change instanceof File ? URL.createObjectURL(change) : null),
    [change],
  )
  useEffect(() => () => void (pickedUrl && URL.revokeObjectURL(pickedUrl)), [pickedUrl])

  const previewUrl = pickedUrl ?? (change === 'remove' ? null : current?.url)

  return (
    <Input.Wrapper
      label={t('Cover image')}
      labelElement="div"
      error={
        refused &&
        t('This file cannot be used. Choose a JPEG, PNG, WebP, GIF or AVIF picture of up to 50 MB.')
      }
      errorProps={{ role: 'alert' }}
    >
      {/* `isolate`: Mantine's Overlay (z-index 200) stays inside this card
          instead of covering the site header (100) as the page scrolls. */}
      <Box pos="relative" w="100%" maw="30rem" className="isolate">
        <FileButton
          accept={RASTER_IMAGE_MIME_TYPES.join(',')}
          resetRef={emptyField}
          onChange={(file) => {
            if (!file) return
            // The list above is only a hint to the file chooser ("All files").
            const usable =
              RASTER_IMAGE_MIME_TYPES.includes(file.type) && file.size <= MAX_UPLOAD_BYTES
            setRefused(!usable)
            if (usable) onChange(file)
            // Left in the field, the same file could not be chosen again after
            // "Remove image": the browser reports only a changed value.
            emptyField.current?.()
          }}
        >
          {(props) => (
            <UnstyledButton
              {...props}
              w="100%"
              aria-label={previewUrl ? t('Change image') : undefined}
              className="mantine-focus-auto cursor-pointer rounded-(--mantine-radius-md)"
            >
              {/* Dashed while empty, like every slot that waits to be
                  filled; solid once it holds a picture. */}
              <Paper
                radius="md"
                withBorder={!previewUrl}
                // A dashed edge is not one of Mantine's border props:
                // one utility class, no extra styles.
                className={`overflow-hidden transition-colors ${
                  previewUrl ? '' : 'border-dashed hover:bg-(--mantine-color-default-hover)'
                }`}
              >
                <AspectRatio ratio={16 / 9}>
                  {previewUrl ? (
                    <Image
                      src={previewUrl}
                      alt=""
                      fit="cover"
                      h="100%"
                      w="100%"
                      // Named like a picture but not one: the browser can't draw it.
                      onError={() => {
                        if (!pickedUrl) return
                        setRefused(true)
                        onChange(null)
                      }}
                    />
                  ) : (
                    <Stack
                      gap={4}
                      align="center"
                      justify="center"
                      className="h-full px-(--mantine-spacing-md)"
                    >
                      <ImagePlus
                        size={28}
                        strokeWidth={1.5}
                        aria-hidden
                        className="text-(--mantine-color-dimmed)"
                      />
                      <Text size="sm" fw={500} c="dimmed">
                        {t('Choose an image')}
                      </Text>
                      <Text size="xs" c="dimmed" ta="center">
                        {t('A wide picture shows best')}
                      </Text>
                    </Stack>
                  )}
                </AspectRatio>
              </Paper>
            </UnstyledButton>
          )}
        </FileButton>
        {previewUrl && (
          // The removal sits in the card like the media controls of the
          // detail pages (`DetailCover`), not under it: the picture is the
          // control, and its own overlay keeps the second action in reach.
          <Overlay
            backgroundOpacity={0}
            p="xs"
            className="pointer-events-none flex items-end justify-end"
          >
            <Button
              size="compact-sm"
              variant="white"
              // The .8 step: red.6 on this white button is below AA.
              color="red.8"
              className="pointer-events-auto"
              rightSection={<Trash2 size={14} aria-hidden />}
              onClick={() => {
                setRefused(false)
                onChange(current ? 'remove' : null)
              }}
            >
              {t('Remove image')}
            </Button>
          </Overlay>
        )}
      </Box>
    </Input.Wrapper>
  )
}

/**
 * The picture id to store once the form is saved: the current one when
 * nothing changed, `null` when removed, or a fresh upload of the picked file.
 * `alt` names the picture for screen readers (required on object thumbnails).
 */
export async function saveCover(
  change: CoverChange,
  current: CurrentImage | null | undefined,
  collection: PictureCollection,
  alt: string,
): Promise<string | null> {
  if (change === null) return current?.id ?? null
  if (change === 'remove') return null
  const uploaded = await payloadSdk.create({ collection, file: change, data: { alt } })
  return uploaded.id
}
