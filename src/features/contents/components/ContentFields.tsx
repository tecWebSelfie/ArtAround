'use client'

import { TITLE_MAX_LENGTH } from '@/lib/text-limits'
import {
  DIFFICULTY_LABEL_KEY,
  DIFFICULTY_MARK_COLOR,
  DIFFICULTY_META,
} from '@/components/mantine/DifficultyBadge'
import {
  DEFAULT_LICENSE,
  effectiveLicense,
  LICENSE_NAME,
  LICENSES,
  type License,
} from '@/features/contents/lib/content-rights'
import type { Difficulty } from '@/payload-types'
import { Avatar, Checkbox, Group, Input, Select, Skeleton, Text, TextInput } from '@mantine/core'
import type { UseFormReturnType } from '@mantine/form'
import { useQuery } from '@tanstack/react-query'
import { Landmark, Scale, UserRound } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { CoverImageInput } from '@/features/editing/components/CoverImageInput'
import { VisibilityInput } from '@/features/editing/components/VisibilityInput'
import { PriceInput } from '@/features/editing/components/PriceInput'
import { priceProblem } from '@/features/checkout/lib/price'
import { loadRightsMuseums } from '../lib/rights-actions'

/**
 * The fields of a content, shared by the two forms that write one:
 * `ContentForm` (`/content/new`) and `ContentEditForm` (inline on the content
 * page). Values, validation and markup live here once, so a new content field
 * is added in one place.
 */

/**
 * `object` and `rightsDeclared` are only used when creating: the object the
 * text is about, and the author's declaration that the text is theirs.
 * `rightsMuseum` is the rights holder when it isn't the author (a museum id).
 */
export type ContentFormValues = {
  title: string
  difficulty: Difficulty
  license: License
  rightsMuseum: string | null
  /** Private: only the author and group-visit guests (src/features/permissions/lib/visibility.ts). */
  visibility: 'public' | 'private'
  price: number | null
  bodyHTML: string
  object: string | null
  rightsDeclared: boolean
}

/** Starting values of the rights fields for a new content. */
export const NEW_CONTENT_RIGHTS = {
  visibility: 'public',
  license: DEFAULT_LICENSE,
  rightsMuseum: null,
  rightsDeclared: false,
} satisfies Partial<ContentFormValues>

/** Select value standing for "the author holds the rights" (no museum). */
const AUTHOR_HOLDER = 'author'

// The labels live in a variable, out of the extractor's sight:
// t('Easy') t('Medium') t('Hard')
const difficultyOptions = (t: (key: string) => string) =>
  (Object.keys(DIFFICULTY_LABEL_KEY) as Difficulty[]).map((value) => ({
    value,
    label: t(DIFFICULTY_LABEL_KEY[value]),
  }))

/** Validators of the shared fields; each form adds its own (e.g. `object`). */
// The validators get the forms' `editing` t, out of the extractor's sight:
// t('A price starts at €0.50.', { ns: 'editing' })
// t('A price is at most €9,999.99.', { ns: 'editing' })
export const contentFieldValidators = (t: (key: string) => string) => ({
  title: (value: string) => (value.trim() ? null : t('Required')),
  bodyHTML: (value: string) => (value.trim() ? null : t('Required')),
  // Only a price Stripe can charge (`priceProblem`, also enforced by the
  // collection): a content at €0.01 saved fine and could never be bought.
  price: (value: number | null) => {
    const problem = priceProblem(value)
    if (problem === 'too-low') return t('A price starts at €0.50.')
    if (problem === 'too-high') return t('A price is at most €9,999.99.')
    return null
  },
})

// TipTap is heavy: load the editor with the form (an author opening it), not
// with the pages that merely link to it. 328px: the editor's fixed writing
// height plus its toolbar, so the loaded editor doesn't visibly resize the
// skeleton it replaces.
const RichTextInput = dynamic(
  () => import('@/features/editing/components/RichTextInput').then((m) => m.RichTextInput),
  {
    ssr: false,
    loading: () => <Skeleton h={328} radius="sm" />,
  },
)

/**
 * The cover picture (the content's first image) is not a form value: it is a
 * file until saved, so each form keeps it in its own state and passes it here.
 */
export type ContentCover = ComponentProps<typeof CoverImageInput>

export function ContentFields({
  form,
  cover,
  author,
  isNew = false,
}: {
  form: UseFormReturnType<ContentFormValues>
  cover: ContentCover
  /** The signed-in author: their avatar and name stand for "You, the author". */
  author: { name: string; avatarUrl?: string | null }
  /** Creating: asks for the rights declaration (`rightsDeclaredAt`). */
  isNew?: boolean
}) {
  const { t } = useTranslation('editing')
  // Museums the author may name as rights holder (curator or director there).
  const rightsMuseums = useQuery({
    queryKey: ['rights-museums'],
    queryFn: () => loadRightsMuseums(),
    staleTime: 5 * 60_000,
  })
  // A paid content is always "all rights reserved" (the server enforces it too).
  const paid = (form.values.price ?? 0) > 0
  const license = effectiveLicense(form.values.price, form.values.license)
  // The chosen level's own mark (Leaf/Gauge/Flame in its color), so the
  // field speaks the same difficulty language as every badge in the app.
  const DifficultyIcon = DIFFICULTY_META[form.values.difficulty].icon
  return (
    <>
      <TextInput
        label={t('Title')}
        required
        maxLength={TITLE_MAX_LENGTH}
        {...form.getInputProps('title')}
      />
      <CoverImageInput {...cover} />
      <Select
        label={t('Difficulty')}
        data={difficultyOptions(t)}
        allowDeselect={false}
        leftSection={
          <DifficultyIcon
            size={16}
            aria-hidden
            style={{ color: DIFFICULTY_MARK_COLOR[form.values.difficulty] }}
          />
        }
        {...form.getInputProps('difficulty')}
      />
      <PriceInput
        cents={form.values.price}
        onChange={(cents) => form.setFieldValue('price', cents)}
        error={form.errors.price}
      />
      <VisibilityInput
        kind="content"
        value={form.values.visibility}
        onChange={(value) => form.setFieldValue('visibility', value)}
      />
      {rightsMuseums.data?.length === 0 ? (
        /* Only the author can hold the rights: no dropdown for one option,
            the value stands as read-only text (a disabled control would read
            as broken instead). The person's own avatar and name say who,
            like the account entries elsewhere in the app. A div label: there
            is no control for a <label for> to point at. */
        <Input.Wrapper
          labelElement="div"
          label={t('Rights holder')}
          description={t('The rights stay with you as the author.')}
        >
          <Group gap="xs" mt={4}>
            <Avatar
              size="sm"
              radius="xl"
              color="initials"
              name={author.name}
              src={author.avatarUrl}
            />
            <Text size="sm" fw={500}>
              {t('You, the author')} · {author.name}
            </Text>
          </Group>
        </Input.Wrapper>
      ) : (
        <Select
          label={t('Rights holder')}
          data={[
            { value: AUTHOR_HOLDER, label: t('You, the author') },
            ...(rightsMuseums.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
          // The holder in the field: the author's mark, or the museum's.
          leftSection={
            form.values.rightsMuseum ? (
              <Landmark size={16} aria-hidden />
            ) : (
              <UserRound size={16} aria-hidden />
            )
          }
          value={form.values.rightsMuseum ?? AUTHOR_HOLDER}
          onChange={(value) =>
            form.setFieldValue('rightsMuseum', value && value !== AUTHOR_HOLDER ? value : null)
          }
          allowDeselect={false}
        />
      )}
      <Select
        label={t('License')}
        description={paid ? t('Paid contents are always all rights reserved') : undefined}
        data={LICENSES.map((value) => ({
          value,
          label: value === 'all-rights-reserved' ? t('All rights reserved') : LICENSE_NAME[value],
        }))}
        leftSection={<Scale size={16} aria-hidden />}
        value={license}
        onChange={(value) => value && form.setFieldValue('license', value as License)}
        disabled={paid}
        allowDeselect={false}
      />
      <RichTextInput
        label={t('Text')}
        required
        value={form.values.bodyHTML}
        onChange={(html) => form.setFieldValue('bodyHTML', html)}
        error={form.errors.bodyHTML}
      />
      {isNew && (
        <Checkbox
          label={t('I am the author of this text, or I hold its rights')}
          // Not the same as the holder above: that names who is credited,
          // this is the legal declaration the server stamps on publish
          // (`rightsDeclaredAt`), so the two never silently stand for one
          // another.
          description={t('Your declaration, recorded when you publish.')}
          {...form.getInputProps('rightsDeclared', { type: 'checkbox' })}
        />
      )}
    </>
  )
}
