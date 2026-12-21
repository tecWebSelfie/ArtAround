'use client'

/**
 * Marketplace/navigator: the square cover card of the swipeable rows. Used by
 * `ContentsCarousel`, `ObjectsCarousel` (navigator) and `DiscoverRail`; the
 * marketplace grid uses `MarketplaceCard` instead.
 */

import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import { CarouselSlide } from '@mantine/carousel'
import { AspectRatio, Stack, Title } from '@mantine/core'
import { cn } from 'cn'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import type { ReactNode } from 'react'

/**
 * The square cover card of the swipeable rows (`ContentsCarousel`,
 * `ObjectsCarousel`, the navigator home's `DiscoverRail`): one carousel slide
 * holding one link, the cover photo under a bottom scrim that keeps the white
 * title and figures readable on any picture. The outline names the kind
 * (teal contents, grape tours, a museum's own color) and is optional.
 *
 * The picture is a CSS background with its URL quoted: Mantine's
 * `BackgroundImage` writes `url(${src})` bare, which a URL with parentheses
 * or spaces (an upload named "photo (1).jpg") breaks.
 */
export function CoverCard({
  href,
  imageUrl,
  imageFocus,
  title,
  outline,
  children,
}: {
  href: Route
  imageUrl: string | null | undefined
  /** Where the crop centres the picture (`pictureFocus`); unset for its middle. */
  imageFocus?: string
  title: string
  /** A CSS color for the 2px outline; `null` for the default border, `undefined` for none. */
  outline?: string | null
  /** The figures under the title (kind-specific). */
  children?: ReactNode
}) {
  return (
    // Named by its card: Mantine labels every slide "Carousel slide", in
    // English on every page.
    <CarouselSlide aria-label={title}>
      <ProgressLink
        href={href}
        className="group block rounded-xl outline-offset-2 focus-visible:outline-2 focus-visible:outline-[light-dark(var(--mantine-primary-color-filled),var(--mantine-primary-color-4))]"
      >
        <AspectRatio ratio={1 / 1}>
          {/* The frame never moves: the carousel's viewport clips its row
              (`overflow: hidden`), so a frame grown on hover lost its
              outline and corners at the viewport's edges. The hover zooms
              the picture inside it instead, clipped by the frame itself. */}
          <div
            className={cn(
              'relative overflow-hidden rounded-xl',
              outline !== undefined &&
                'border-2 border-solid border-(--mantine-color-default-border)',
            )}
            // A kind's or museum's color is data: inline.
            style={outline ? { borderColor: outline } : undefined}
          >
            <div
              aria-hidden
              className="absolute inset-0 bg-cover bg-center transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
              // The picture is data: inline.
              style={{
                backgroundImage: `url(${JSON.stringify(imageUrl ?? PLACEHOLDER_IMAGE)})`,
                backgroundPosition: imageFocus,
              }}
            />
            <Stack
              justify="flex-end"
              gap={6}
              className="relative h-full bg-linear-to-t from-black/75 via-black/15 to-transparent"
              p="sm"
            >
              {/* Three lines: artwork titles run long, and two cut most of them. */}
              <Title order={3} size="h6" c="white" lineClamp={3}>
                {title}
              </Title>
              {children}
            </Stack>
          </div>
        </AspectRatio>
      </ProgressLink>
    </CarouselSlide>
  )
}
