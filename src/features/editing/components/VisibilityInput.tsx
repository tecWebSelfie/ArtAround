'use client'

// Type only: `src/features/permissions/lib/visibility.ts` itself is server code (jose, node:crypto).
import type { Visibility } from '@/features/permissions/lib/visibility'
import { Input, SegmentedControl } from '@mantine/core'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Public or private, for contents and tours (`src/features/permissions/lib/visibility.ts`). A
 * private one is read only by its author and by the guests of a group visit
 * of a tour that includes it: a teacher's class visit. The server enforces
 * the rules (no private sales, no private contents in a public tour); this
 * only says what each choice means.
 */
export function VisibilityInput({
  value,
  onChange,
  kind,
}: {
  value: Visibility
  onChange: (value: Visibility) => void
  kind: 'content' | 'tour'
}) {
  const { t } = useTranslation('editing')
  // The wrapper's label and description name the radio group by id: a
  // <label for> can't point at one, so it named nothing.
  const id = useId()
  const privateDescription = {
    tour: t('Only you and the guests of your group visits can see this tour'),
    content: t('Only you and the guests of your group visits can read this content'),
  }
  return (
    <Input.Wrapper
      id={id}
      labelElement="div"
      label={t('Visibility')}
      description={
        value === 'private'
          ? privateDescription[kind]
          : t('Everyone can find it in the marketplace and in search')
      }
    >
      <SegmentedControl
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-description`}
        mt={4}
        value={value}
        onChange={(next) => onChange(next as Visibility)}
        data={[
          { value: 'public', label: t('Public') },
          { value: 'private', label: t('Private') },
        ]}
      />
    </Input.Wrapper>
  )
}
