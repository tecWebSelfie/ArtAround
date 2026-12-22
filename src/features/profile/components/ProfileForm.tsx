'use client'

/**
 * Profile: edit form for the user's name and bio, shown to the profile's owner
 * only. Rendered inside `UserPage` (`EditableSection`).
 */

import { BIO_MAX_LENGTH, NAME_MAX_LENGTH } from '@/features/auth/lib/profile-limits'
import { useAuth } from '@/features/auth/components/AuthProvider'
import { showFirstError } from '@/lib/show-first-error'
import { payloadSdk } from '@/payload-sdk'
import type { User } from '@/payload-types'
import { Stack, TextInput, Textarea } from '@mantine/core'
import { useForm } from '@mantine/form'
import { useTranslation } from 'react-i18next'
import { useEditableSection } from '@/features/editing/components/EditableSection'
import { FormActions } from '@/features/editing/components/FormActions'
import { SOURCE_LOCALE, useSave } from '@/features/editing/lib/saving'

/** Own profile (shown only to the owner; `users.update` is self-only). */
export function ProfileForm({ user }: { user: Pick<User, 'id' | 'name' | 'bio'> }) {
  const { t } = useTranslation('editing')
  const { close } = useEditableSection()
  const { refresh } = useAuth()
  const form = useForm({
    initialValues: {
      firstName: user.name.firstName,
      lastName: user.name.lastName,
      bio: user.bio ?? '',
    },
    validate: {
      firstName: (value) => (value.trim() ? null : t('Required')),
      lastName: (value) => (value.trim() ? null : t('Required')),
    },
  })
  const save = useSave(
    (values: typeof form.values) =>
      payloadSdk.update({
        collection: 'users',
        id: user.id,
        locale: SOURCE_LOCALE,
        data: {
          name: { firstName: values.firstName.trim(), lastName: values.lastName.trim() },
          bio: values.bio,
        },
      }),
    () => {
      // The header names the visitor from the client session, which the page's
      // own refresh doesn't reach: read it again, or the old name stays there.
      void refresh()
      close()
    },
  )

  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values), showFirstError)}>
      <Stack gap="sm">
        {/* The server's caps (profile-limits.ts): typing stops there. */}
        <TextInput
          label={t('First name')}
          required
          maxLength={NAME_MAX_LENGTH}
          {...form.getInputProps('firstName')}
        />
        <TextInput
          label={t('Last name')}
          required
          maxLength={NAME_MAX_LENGTH}
          {...form.getInputProps('lastName')}
        />
        <Textarea label={t('Bio')} maxLength={BIO_MAX_LENGTH} {...form.getInputProps('bio')} />
        <FormActions saving={save.isPending} />
      </Stack>
    </form>
  )
}
