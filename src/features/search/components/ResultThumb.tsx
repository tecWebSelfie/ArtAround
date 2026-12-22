'use client'

/**
 * Search: the leading picture of a result row. Shared by the navigator's search
 * dropdown (`ArtAroundGlobalSearch`) and the "Change museum" list
 * (`MuseumSwitch`), so a museum looks the same wherever it is picked.
 */

import { PLACEHOLDER_SURFACE } from '@/components/mantine/kind-fallback'
import { Image } from '@mantine/core'
import { BookOpen, Landmark, Route as RouteIcon, Shapes, UserRound } from 'lucide-react'
import { useState } from 'react'

/**
 * How each kind's thumbnail is cut, so the type reads from the picture's
 * shape before any text (as music apps tell artists from albums): a museum
 * is a round seal ringed in its own color, a work a sharp-cornered canvas,
 * a tour and a content soft tiles, the tour with the deck's gradient foot
 * line. The icon only shows on the placeholder tile of a document without
 * a picture, where it keeps the kind readable.
 */
const KIND_THUMB = {
  tour: { shape: 'rounded-md', Icon: RouteIcon },
  content: { shape: 'rounded-md', Icon: BookOpen },
  museum: { shape: 'rounded-full', Icon: Landmark },
  object: { shape: 'rounded-none', Icon: Shapes },
  user: { shape: 'rounded-full', Icon: UserRound },
} as const

export type ResultKind = keyof typeof KIND_THUMB

/**
 * 48px, cut per kind (`KIND_THUMB`). Decorative: the row's text names the
 * document. A missing or broken picture falls back to the shared placeholder
 * surface (`PLACEHOLDER_SURFACE`) with the kind's icon, so rows never change
 * height or lose their type.
 */
export function ResultThumb({
  kind,
  imageUrl,
  color,
}: {
  kind: ResultKind
  imageUrl?: string | null
  /** Museum: its palette color, the ring around the picture. */
  color?: string | null
}) {
  const { shape, Icon } = KIND_THUMB[kind]
  const [failed, setFailed] = useState(false)
  const src = failed ? undefined : imageUrl
  return (
    <div
      aria-hidden
      className={`relative size-12 shrink-0 overflow-hidden ${shape}`}
      // A museum's ring in its palette color, as on the museums rail;
      // detached by a 2px gap.
      style={
        kind === 'museum' && color ? { outline: `2px solid ${color}`, outlineOffset: 2 } : undefined
      }
    >
      {src ? (
        // Mantine's Image, as on the tour deck's covers (already the `card` size).
        <Image
          src={src}
          alt=""
          fit="cover"
          h="100%"
          w="100%"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        // The surface's hairline is its own box shadow: it must take the tile's
        // shape, or a round tile clips it to four stray ticks.
        <div
          style={PLACEHOLDER_SURFACE}
          className="flex size-full items-center justify-center rounded-[inherit]"
        >
          <Icon size={20} strokeWidth={1.5} />
        </div>
      )}
      {/* The tour deck's gradient foot line, scaled to the tile: a tour
          reads as a tour here as it does in the carousels. */}
      {kind === 'tour' && <span className="bg-tour absolute inset-x-0 bottom-0 h-[3px]" />}
    </div>
  )
}
