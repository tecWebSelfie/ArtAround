'use client'

import { Carousel as MantineCarousel, type CarouselProps } from '@mantine/carousel'
import { VisuallyHidden } from '@mantine/core'
import { Children, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Mantine's `Carousel` with its screen-reader announcement in the page's
 * language. Mantine writes "Slide 1 of 3" into a polite live region in
 * English, with no prop to change it, so every Italian page announced (and
 * served in its text) "Slide 1 of 1". Its region (the root's own
 * `role="status"` child) is hidden and this one says the same thing through
 * i18next; everything else is Mantine's, props passed through.
 */
export function Carousel({ className, onSlideChange, children, ...props }: CarouselProps) {
  const { t } = useTranslation('common')
  const [selected, setSelected] = useState(0)
  const total = Children.count(children)
  return (
    <>
      <MantineCarousel
        {...props}
        className={`[&>[role=status]]:hidden ${className ?? ''}`}
        onSlideChange={(index) => {
          setSelected(index)
          onSlideChange?.(index)
        }}
      >
        {children}
      </MantineCarousel>
      {total > 0 && (
        <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
          {t('Slide {{current}} of {{total}}', { current: selected + 1, total })}
        </VisuallyHidden>
      )}
    </>
  )
}
