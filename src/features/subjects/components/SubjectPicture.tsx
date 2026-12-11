'use client'

/**
 * Picture of a subject with the kind's icon as fallback (feature: Subjects,
 * docs/subjects-and-wikidata.md). Used by `SubjectLayout`.
 */

import type { Subject } from '@/payload-types'
import { Center, Paper, type MantineRadius } from '@mantine/core'
import { CalendarDays, Palette, UserRound, type LucideIcon } from 'lucide-react'
import NextImage from 'next/image'
import { useState } from 'react'

/** Without a picture, the kind's icon stands in. */
const KIND_ICON: Record<Subject['kind'], LucideIcon> = {
  person: UserRound,
  movement: Palette,
  event: CalendarDays,
}

/**
 * The subject's picture, the page's focal point. It fills its parent, which
 * sets the size and shape (an aspect ratio or a height), so each layout can
 * frame it as a postcard, a banner or a tall pane. The image comes from
 * Wikimedia Commons through `next/image` (our server fetches and resizes it,
 * so the visitor's browser never contacts Wikimedia; `src/lib/commons.ts`).
 * A client island only for `onError`: when Commons can't be reached, or the
 * file is gone, the kind's icon replaces the broken image.
 */
export function SubjectPicture({
  src,
  alt,
  kind,
  sizes,
  radius = 'lg',
  priority = false,
}: {
  /** `commonsPictureSrc(subject.image)`, or null when the subject has none. */
  src: string | null
  alt: string
  kind: Subject['kind']
  /** `next/image` sizes: how wide the parent is at each breakpoint. */
  sizes: string
  /** A theme radius or a number (0: the phone cover, edge to edge). */
  radius?: MantineRadius
  /** The first thing on the page: load it before the rest. */
  priority?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const Icon = KIND_ICON[kind]
  return (
    <Paper radius={radius} className="relative h-full w-full overflow-hidden">
      {src && !failed ? (
        <NextImage
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          // Portraits keep the face: crop from the top, not the middle.
          className="object-cover object-top"
          onError={() => setFailed(true)}
        />
      ) : (
        <Center h="100%" bg="var(--mantine-color-default-hover)">
          <Icon
            strokeWidth={1.25}
            aria-hidden
            className="size-2/5 max-h-48 text-(--mantine-color-dimmed)"
          />
        </Center>
      )}
    </Paper>
  )
}
