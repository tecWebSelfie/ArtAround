// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { ProfileForm } from '@/features/profile/components/ProfileForm'

/**
 * Regression: after changing one's name the header kept the old one until a
 * full reload, since it reads the client session (`AuthProvider`) and saving
 * the profile refreshed only the server's part of the page.
 */

const refresh = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock('@/features/auth/components/AuthProvider', () => ({ useAuth: () => ({ refresh }) }))
vi.mock('@/payload-sdk', () => ({ payloadSdk: { update: vi.fn().mockResolvedValue({}) } }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useParams: () => ({ lng: 'en' }),
}))
vi.mock('@/features/editing/components/EditableSection', () => ({
  useEditableSection: () => ({ close: vi.fn() }),
}))

afterEach(cleanup)

it('reads the session again once a new name is saved', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <ProfileForm
          user={{
            id: 'u1',
            name: { firstName: 'Davide', lastName: 'Bianchi', fullName: 'Davide Bianchi' },
            bio: '',
          }}
        />
      </MantineProvider>
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText(/^First name/), { target: { value: 'Dario' } })
  expect(refresh).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
})
