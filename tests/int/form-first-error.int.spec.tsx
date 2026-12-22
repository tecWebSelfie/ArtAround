// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { ProfileForm } from '@/features/profile/components/ProfileForm'

/**
 * Regression: a form refused by its own validation said so only beside the
 * field, screens above the save button on a phone, so the button seemed dead.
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

const scrollIntoView = vi.fn()
beforeAll(() => {
  // jsdom has no layout.
  Element.prototype.scrollIntoView = scrollIntoView
})
afterEach(cleanup)

it('moves to the first field in error when the save is refused', async () => {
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
  const lastName = screen.getByLabelText(/^Last name/)
  fireEvent.change(lastName, { target: { value: '   ' } })
  const save = screen.getByRole('button', { name: 'Save' })
  save.focus()
  fireEvent.click(save)
  await waitFor(() => expect(document.activeElement).toBe(lastName))
  expect(scrollIntoView).toHaveBeenCalled()
})
