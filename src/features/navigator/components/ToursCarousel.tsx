'use client'

/**
 * Client "tour deck" (stacked cards with pager) listing tours of a museum or an
 * author. Used by `MuseumPage` and `UserPage`; styles in `ToursCarousel.module.css`.
 */

import { isPopulated } from '@/lib/is-populated'
import { pictureSrc } from '@/lib/picture'
import { summarizeTour } from '@/features/tours/lib/tour-summary'
import { formatUnit } from '@/lib/duration'
import type { Tour } from '@/payload-types'
import { DepthSelect } from '@gfazioli/mantine-depth-select'
import { ActionIcon, AspectRatio, Group, Image, Stack, Text, Title } from '@mantine/core'
import { ArrowRight, ChevronLeft, ChevronRight, Clock, ImageOff, MapPin } from 'lucide-react'
import { SeeAllLink } from '@/components/mantine/SeeAllLink'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import classes from './ToursCarousel.module.css'

/** The pager's two chevrons share everything but direction. */
const PAGER_BUTTON = { size: 'xl', radius: 'xl', variant: 'subtle', color: 'gray' } as const

/**
 * A museum's (or an author's) tours as a stacked deck, the tour identity's
 * one playful discovery component (DESIGN.md → Components → Tour deck).
 *
 * The section reads "Tours" with a "See all" pill to the tour search,
 * narrowed to the page's museum or author (`seeAllHref`). The
 * front card is the way into its tour: one link laid over the deck (cards in
 * the DepthSelect listbox stay non-interactive options), with a small "go"
 * button that nudges right on hover. A pager of light chevrons and page dots
 * flips through the deck; with a single tour it is left out.
 */
export const ToursCarousel = ({
  tours,
  seeAllHref,
}: {
  tours: Tour[]
  /** The whole list as a scoped search (`scopedSearchHref`); no pill without it. */
  seeAllHref?: Route
}) => {
  const [index, setIndex] = useState(0)
  const { t } = useTranslation('tours-carousel')
  const { lng } = useParams<{ lng: string }>()

  // Clamped: a shorter `tours` (a refetched or filtered list) must not leave
  // the deck pointing past its end.
  const shown = Math.min(index, Math.max(tours.length - 1, 0))
  const current = tours[shown]

  // The cards only change with the tours: flipping the deck re-renders the
  // section, not every card's figures.
  const cards = useMemo(
    () => tours.map((tour) => ({ value: tour.id, view: <TourCard tour={tour} lng={lng} /> })),
    [tours, lng],
  )

  const select = (tourId: string | number) => {
    const found = tours.findIndex((tour) => tour.id === tourId)
    if (found !== -1) setIndex(found)
  }

  // No tours (a museum nobody has written one for yet): say so under the
  // heading instead of an empty deck's blank 16:10 stage and a "See all" to an
  // empty search.
  if (tours.length === 0) {
    return (
      <Stack component="section" gap="xs">
        <Title order={2} size="h5">
          {t('Tours')}
        </Title>
        <Text size="sm" c="dimmed">
          {t('No tours yet')}
        </Text>
      </Stack>
    )
  }

  return (
    <Stack component="section" gap="md">
      <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
        {/* h2: the deck is a section of its page (museum, profile), right
            under the h1; the pager counts the tours, so the title doesn't. */}
        <Title order={2} size="h5">
          {t('Tours')}
        </Title>
        {seeAllHref && <SeeAllLink href={seeAllHref} />}
      </Group>
      <div className={classes.stage}>
        <AspectRatio ratio={16 / 10}>
          <DepthSelect
            value={current?.id}
            onChange={select}
            withControls={false}
            // The deck's listbox, named like its section (the library's
            // default, "Depth select", is English on every page).
            ariaLabel={t('Tours')}
            visibleCards={3}
            transitionDuration={500}
            scaleStep={0.06}
            translateYStep={10}
            opacityStep={0.1}
            blurStep={0.7}
            data={cards}
          />
        </AspectRatio>
        {current && (
          <ProgressLink
            href={`/${lng}/tour/${current.id}` as Route}
            className={classes.open}
            aria-label={t('Open the tour {{title}}', { title: current.title })}
          />
        )}
      </div>
      {tours.length > 1 && (
        <Group justify="center" gap={2} className={classes.pager}>
          <ActionIcon
            {...PAGER_BUTTON}
            aria-label={t('Show previous tour')}
            onClick={() => setIndex(shown - 1)}
            disabled={shown <= 0}
          >
            <ChevronLeft size={20} aria-hidden />
          </ActionIcon>
          <div className={classes.dots} aria-hidden>
            {tours.map((tour, i) => (
              <span key={tour.id} data-active={i === shown || undefined} />
            ))}
          </div>
          <ActionIcon
            {...PAGER_BUTTON}
            aria-label={t('Show next tour')}
            onClick={() => setIndex(shown + 1)}
            disabled={shown >= tours.length - 1}
          >
            <ChevronRight size={20} aria-hidden />
          </ActionIcon>
          {/* The dots are visual only: this says where the visitor is. */}
          <span className="sr-only" aria-live="polite">
            {t('{{current}} of {{total}}', { current: shown + 1, total: tours.length })}
          </span>
        </Group>
      )}
    </Stack>
  )
}

/**
 * One card of the deck: the cover under a plum scrim with the title and its
 * figures, the gradient foot line, and the "go" button that only the front
 * card shows. Without a cover, or when the photo fails to load, a quiet
 * neutral surface with the "image unavailable" mark stands in: a muted,
 * deliberate placeholder rather than a broken image. Purely presentational:
 * it sits in a `role="option"`.
 */
const TourCard = ({ tour, lng }: { tour: Tour; lng: string }) => {
  // Its own `t`: i18next-cli finds the namespace only on `useTranslation`.
  const { t } = useTranslation('tours-carousel')
  const summary = summarizeTour(tour)
  const src = isPopulated(tour.thumbnail) ? pictureSrc(tour.thumbnail, 'card') : null
  const [failed, setFailed] = useState(false)
  const cover = failed ? null : src
  return (
    // The neutral surface is always under the cover, so the card stays
    // opaque while the photo loads instead of showing the cards behind it.
    <div className={classes.card}>
      {cover ? (
        <Image
          src={cover}
          alt=""
          fit="cover"
          h="100%"
          w="100%"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={classes.cover}
        />
      ) : (
        <ImageOff className={classes.mark} size={36} strokeWidth={1.5} aria-hidden />
      )}
      <div className={classes.caption}>
        <Stack gap={4} miw={0}>
          {/* h3: under the section's "Tours" h2. */}
          <Title order={3} fz="1.25rem" fw={700} lh={1.2} c="white" lineClamp={2}>
            {tour.title}
          </Title>
          <div className={classes.facts}>
            <span>
              <MapPin size={13} aria-hidden />
              {t('{{count}} stops', { count: summary.stops })}
            </span>
            {summary.visitMinutes != null && (
              <span>
                <Clock size={13} aria-hidden />
                {formatUnit(summary.visitMinutes, 'minute', lng)}
              </span>
            )}
          </div>
        </Stack>
        <span className={classes.go} aria-hidden>
          <ArrowRight size={16} />
        </span>
      </div>
    </div>
  )
}
