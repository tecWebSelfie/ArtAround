/**
 * Shared UI: placeholder surface and icon per document kind (tour, content,
 * user, object) used when there is no picture: `DetailCover`, marketplace cards,
 * the tour start page. One definition so a missing picture looks the same everywhere.
 */

import { ImageOff, UserRound } from 'lucide-react'
import type { CSSProperties } from 'react'

/**
 * What a document without a picture shows in its place (DESIGN.md →
 * Placeholder image): the usual muted "image unavailable" placeholder, a
 * neutral surface (`--image-placeholder`: white on light, dark.5 on dark,
 * with a hairline edge so it holds on a page of the same colour) and a
 * dimmed mark, rather than a broken image or a brand gradient competing with
 * real covers. Pictures get `ImageOff`; a person without a photo gets the
 * usual avatar silhouette. Shared by the marketplace cards, the detail-page
 * covers, the tour start page and the tour deck, so a missing picture looks
 * the same everywhere.
 */
export const PLACEHOLDER_SURFACE: CSSProperties = {
  background: 'var(--image-placeholder)',
  color: 'var(--mantine-color-dimmed)',
  boxShadow: 'inset 0 0 0 1px var(--mantine-color-default-border)',
  // The hairline turns with the frame that clips it, or its corners go missing.
  borderRadius: 'inherit',
}

export const KIND_FALLBACK = {
  tour: { style: PLACEHOLDER_SURFACE, Icon: ImageOff },
  content: { style: PLACEHOLDER_SURFACE, Icon: ImageOff },
  user: { style: PLACEHOLDER_SURFACE, Icon: UserRound },
  object: { style: PLACEHOLDER_SURFACE, Icon: ImageOff },
} as const
