'use client'

/**
 * Auth: the sign-in form (`POST /api/users/login`, email or username). Rendered by
 * `app/[lng]/(frontend)/(auth)/login/page.tsx`; sends the visitor to `?next=` via `useReturnTo`.
 */

import {
  Alert,
  Anchor,
  Button,
  Group,
  PasswordInput,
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
import { useAuth } from './AuthProvider'
import { useReturnTo } from '../hooks/use-return-to'
import { useProgressRouter } from '@/hooks/use-progress-router'

type LoginFormValues = {
  identifier: string
  password: string
}

/**
 * Email-or-username sign in against `POST /api/users/login`.
 * Payload accepts a single `username` field and matches it against either
 * column when `loginWithUsername` is enabled.
 */
export function LoginForm() {
  const { t } = useT(undefined, { keyPrefix: 'auth' })
  const { login } = useAuth()
  const { lng } = useParams<{ lng: string }>()
  const router = useProgressRouter()
  const { returnTo, nextQuery } = useReturnTo()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const form = useForm<LoginFormValues>({
    initialValues: {
      identifier: '',
      password: '',
    },
    validate: {
      identifier: (value) => (value.trim() ? null : t('errors.identifierRequired')),
      password: (value) => (value ? null : t('errors.passwordRequired')),
    },
  })

  const handleSubmit = form.onSubmit(async (values) => {
    setError(null)
    setLoading(true)

    try {
      await login({ identifier: values.identifier.trim(), password: values.password })
      router.push(returnTo)
      router.refresh()
    } catch (cause) {
      // In the page's language: Payload's own messages are English only.
      const status = cause instanceof AuthError ? cause.status : 0
      setError(
        status === 401
          ? t('errors.wrongCredentials')
          : status === 429
            ? t('errors.tooManyAttempts')
            : t('errors.generic'),
      )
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
          <Title order={1}>{t('signInTitle')}</Title>
          <Text c="dimmed">{t('signInSubtitle')}</Text>
        </Stack>

        <TextInput
          autoComplete="username"
          data-autofocus
          label={t('identifier')}
          placeholder={t('identifierPlaceholder')}
          required
          {...form.getInputProps('identifier')}
        />

        <PasswordInput
          // Mantine names the button in English on every page.
          visibilityToggleButtonProps={{ 'aria-label': t('togglePassword') }}
          autoComplete="current-password"
          label={t('password')}
          required
          {...form.getInputProps('password')}
        />

        {/* Server errors (Payload's message) sit right above the action they block. */}
        {error && <Alert color="orange">{error}</Alert>}

        <Button fullWidth loading={loading} type="submit">
          {t('signIn')}
        </Button>

        <Group gap={4} justify="center">
          <Text size="sm">{t('noAccount')}</Text>
          <Anchor component={ProgressLink} href={`/${lng}/signup${nextQuery}` as Route} size="sm">
            {t('signUpLink')}
          </Anchor>
        </Group>
      </Stack>
    </form>
  )
}
