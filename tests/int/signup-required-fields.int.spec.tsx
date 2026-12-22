// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { SignupForm } from '@/features/auth/components/SignupForm'

/**
 * Regression: sent blank, the sign-up form marked every required field but
 * "Confirm password", whose empty value equalled the empty password.
 */
const register = vi.hoisted(() => vi.fn())
vi.mock('@/features/auth/components/AuthProvider', () => ({ useAuth: () => ({ register }) }))
vi.mock('@/features/auth/hooks/use-return-to', () => ({
  useReturnTo: () => ({ returnTo: '/en/navigator', nextQuery: '' }),
}))
vi.mock('@/hooks/use-progress-router', () => ({ useProgressRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/mantine/ProgressLink', () => ({ ProgressLink: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'en' }) }))
vi.mock('next-i18next/client', () => ({ useT: () => ({ t: (key: string) => key }) }))

beforeAll(() => {
  // jsdom has no layout.
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

it('marks every required field when the form is sent blank', async () => {
  const { container } = render(
    <MantineProvider>
      <SignupForm />
    </MantineProvider>,
  )
  fireEvent.submit(container.querySelector('form')!)
  expect(container.querySelectorAll('input[required]')).toHaveLength(6)
  await waitFor(() => expect(screen.getAllByText(/^errors\./)).toHaveLength(6))
  expect(register).not.toHaveBeenCalled()
})
