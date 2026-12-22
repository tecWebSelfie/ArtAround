/**
 * Content text for the dialogs and the page (Contents feature): a Mantine
 * modal around `ContentDetailsModalContent`, which the content page, the
 * tour-navigation step modal and the quiz content drawer also render without
 * the modal. Hook-free so server pages can render it; the locked notice (a
 * translated client island) replaces the body when field access hid it
 * (paid content).
 */

import { Content } from '@/payload-types'
import { ContentAudioButton } from '@/features/contents/components/ContentAudioButton'
import { ContentVersion } from '@/features/content-expansion/components/ContentVersion'
import { DurationBadge } from '@/components/mantine/DurationBadge'
import { Group, Modal, ModalProps, Stack, Title, Typography } from '@mantine/core'
import { RichText } from '@payloadcms/richtext-lexical/react'
import { PaidContentNotice } from '@/features/contents/components/PaidContentNotice'
import type { ReactNode } from 'react'

export const ContentDetailsModal = ({
  content,
  lng,
  ...props
}: { content: Content; lng: string } & Omit<ModalProps, 'content'>) => {
  return (
    <Modal {...props}>
      <ContentDetailsModalContent content={content} lng={lng} />
    </Modal>
  )
}

/**
 * Content body for pages and tour modals. A paid content read by someone not
 * entitled to it arrives without `body` (field access on `contents.body`),
 * so the locked notice replaces the text instead of rendering nothing.
 *
 * Hook-free (server pages render it too). The title is a real Mantine
 * heading (a bare `<h2>` is reset to body text by Tailwind's preflight), the
 * length and the "Listen" button (the text read aloud, a client island) sit
 * under it, and the rich text gets Mantine's typography
 * at a ~68ch measure so long texts stay comfortable to read.
 *
 * In the map's modals (`adaptable`) listening belongs to the voice bar at the
 * foot (`ModalVoiceBar`), which also tells the length, so the row under the
 * title gives way to "Adapt the text" (`ContentVersion`).
 */
export function ContentDetailsModalContent({
  content,
  lng,
  headingOrder = 2,
  glance,
  adaptable = false,
}: {
  content: Content
  /** Page language, for the length label ("2 min 30 sec"). */
  lng: string
  /** `h1` on the content page; `h2` under a dialog's own title. */
  headingOrder?: 1 | 2
  /** The page's at-a-glance badges (`ContentGlance`), shown before the text. */
  glance?: ReactNode
  /** In the map's modals: the visitor can change the text's level, length and audience. */
  adaptable?: boolean
}) {
  const text = content.body ? (
    <Typography maw="68ch">
      <RichText data={content.body} />
    </Typography>
  ) : null
  return (
    <Stack gap="sm">
      <Title order={headingOrder} size="h2" className="text-balance">
        {content.title}
      </Title>
      {(content.durationSeconds || text) && !(adaptable && text) ? (
        <Group gap="xs">
          {content.durationSeconds ? (
            <DurationBadge
              seconds={content.durationSeconds}
              lng={lng}
              variant="light"
              color="gray"
            />
          ) : null}
          {text ? <ContentAudioButton contentId={String(content.id)} /> : null}
        </Group>
      ) : null}
      {glance}
      {text && adaptable ? (
        <ContentVersion
          content={{
            id: content.id,
            difficulty: content.difficulty,
            durationSeconds: content.durationSeconds,
          }}
        >
          {text}
        </ContentVersion>
      ) : (
        (text ?? <PaidContentNotice />)
      )}
    </Stack>
  )
}
