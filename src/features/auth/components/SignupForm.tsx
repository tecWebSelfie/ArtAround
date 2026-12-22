'use client'

/**
 * Auth: the sign-up form (`POST /api/users`). Rendered by
 * `app/[lng]/(frontend)/(auth)/signup/page.tsx`; privileged fields are stripped
 * server-side by `sanitizePublicSignup` (`src/hooks`, used by `Users`).
 */

import {
  Alert,
  Anchor,
  Button,
  Group,
  PasswordInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import type { Route } from 'next'
import { useParams } from 'next/navigation'
import { useT } from 'next-i18next/client'
import { useState } from 'react'

import { showFirstError } from '@/lib/show-first-error'
import { AuthError } from '@/lib/auth-client'
import { NAME_MAX_LENGTH } from '../lib/profile-limits'
import { useAuth } from './AuthProvider'
import { useReturnTo } from '../hooks/use-return-to'
import { useProgressRouter } from '@/hooks/use-progress-router'
import { USERNAME_MAX_LENGTH, usernameProblem } from '@/features/auth/lib/username'
import { PASSWORD_MIN_LENGTH } from '@/features/auth/lib/password'

type SignupFormValues = {
  firstName: string
  lastName: string
  username: string
  email: string
  password: string
  confirmPassword: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Self-registration against `POST /api/users`.
 *
 * The collection's public `create` access is paired with
 * `sanitizePublicSignup`, which strips privileged fields (`isSuperAdmin`,
 * `roles`, …) from anonymous requests, so only these profile fields are ever
 * accepted. On success we immediately open a session and send the visitor
 * into the app.
 */
export function SignupForm() {
  const { t } = useT(undefined, { keyPrefix: 'auth' })
  const { register } = useAuth()
  const { lng } = useParams<{ lng: string }>()
  const router = useProgressRouter()
  const { returnTo, nextQuery } = useReturnTo()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const form = useForm<SignupFormValues>({
    initialValues: {
      firstName: '',
      lastName: '',
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
    validate: {
      firstName: (value) => (value.trim() ? null : t('errors.firstNameRequired')),
      lastName: (value) => (value.trim() ? null : t('errors.lastNameRequired')),
      username: (value) => {
        const username = value.trim()
        if (!username) return t('errors.usernameRequired')
        // The same rule the collection enforces (`features/auth/lib/username`).
        const problem = usernameProblem(username)
        if (problem === 'too-short') return t('errors.usernameTooShort')
        if (problem === 'too-long') return t('errors.usernameTooLong')
        if (problem === 'invalid') return t('errors.usernameInvalid')
        return null
      },
      email: (value) => {
        if (!value.trim()) return t('errors.emailRequired')
        if (!EMAIL_PATTERN.test(value.trim())) return t('errors.emailInvalid')
        return null
      },
      password: (value) => {
        if (!value) return t('errors.passwordRequired')
        if (value.length < PASSWORD_MIN_LENGTH) return t('errors.passwordTooShort')
        return null
      },
      // Empty counts as missing even beside an empty password: with a form sent
      // blank it was the only required field without an error.
      confirmPassword: (value, values) => {
        if (!value) return t('errors.passwordRequired')
        return value === values.password ? null : t('errors.passwordMismatch')
      },
    },
  })

  const handleSubmit = form.onSubmit(async (values) => {
    setError(null)
    setLoading(true)

    try {
      await register({
        email: values.email.trim(),
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        password: values.password,
        username: values.username.trim(),
      })
      router.push(returnTo)
      router.refresh()
    } catch (cause) {
      // A taken username or email goes on its own field, in the page's
      // language: Payload's message ("The following field is invalid:
      // username") is English and doesn't say why.
      const fields = cause instanceof AuthError && cause.status === 400 ? cause.fields : []
      if (fields.includes('username')) form.setFieldError('username', t('errors.usernameTaken'))
      if (fields.includes('email')) form.setFieldError('email', t('errors.emailTaken'))
      if (!fields.includes('username') && !fields.includes('email')) setError(t('errors.generic'))
    } finally {
      setLoading(false)
    }
  }, showFirstError)

  return (
    <form onSubmit={handleSubmit} noValidate>
      {/* Same single column as "Plan my visit" (DESIGN.md → Layout): h1 with a
          dimmed intro, the fields, one full-width primary action. */}
      <Stack gap="lg">
        <Stack gap={4}>
          <Title order={1}>{t('signUpTitle')}</Title>
          <Text c="dimmed">{t('signUpSubtitle')}</Text>
        </Stack>

        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
          <TextInput
            autoComplete="given-name"
            maxLength={NAME_MAX_LENGTH}
            label={t('firstName')}
            required
            {...form.getInputProps('firstName')}
          />
          <TextInput
            autoComplete="family-name"
            maxLength={NAME_MAX_LENGTH}
            label={t('lastName')}
            required
            {...form.getInputProps('lastName')}
          />
        </SimpleGrid>

        <TextInput
          autoComplete="username"
          description={t('usernameHint')}
          label={t('username')}
          required
          maxLength={USERNAME_MAX_LENGTH}
          {...form.getInputProps('username')}
        />

        <TextInput
          autoComplete="email"
          label={t('email')}
          required
          type="email"
          {...form.getInputProps('email')}
        />

        <PasswordInput
          // Mantine names the button in English on every page.
          visibilityToggleButtonProps={{ 'aria-label': t('togglePassword') }}
          autoComplete="new-password"
          description={t('passwordHint')}
          label={t('password')}
          required
          {...form.getInputProps('password')}
        />

        <PasswordInput
          // Mantine names the button in English on every page.
          visibilityToggleButtonProps={{ 'aria-label': t('togglePassword') }}
          autoComplete="new-password"
          label={t('confirmPassword')}
          required
          {...form.getInputProps('confirmPassword')}
        />

        {/* Server errors (Payload's message) sit right above the action they block. */}
        {error && <Alert color="orange">{error}</Alert>}

        <Button fullWidth loading={loading} type="submit">
          {t('signUp')}
        </Button>

        <Group gap={4} justify="center">
          <Text size="sm">{t('haveAccount')}</Text>
          <Anchor component={ProgressLink} href={`/${lng}/login${nextQuery}` as Route} size="sm">
            {t('signInLink')}
          </Anchor>
        </Group>
      </Stack>
    </form>
  )
}
