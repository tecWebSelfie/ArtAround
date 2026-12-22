// @vitest-environment jsdom
import { notifications } from '@mantine/notifications'
import { PayloadSDKError } from '@payloadcms/sdk'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { useSave } from '@/features/editing/lib/saving'

/**
 * Regression: the session ends by itself while a long text is being written,
 * and saving it then said "You are not allowed to perform this action", as if
 * the author had lost the right to their own tour.
 */

const fetchCurrentUser = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth-client', () => ({ fetchCurrentUser }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const REFUSAL = 'You are not allowed to perform this action.'
const refused = () =>
  Promise.reject(
    new PayloadSDKError({
      errors: [{ message: REFUSAL }] as never,
      message: REFUSAL,
      response: new Response(null, { status: 403 }),
      status: 403,
    }),
  )

const client = new QueryClient()
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
)
const show = vi.spyOn(notifications, 'show').mockReturnValue('')
beforeEach(() => {
  show.mockClear()
})

const refusalShown = async () => {
  const { result } = renderHook(() => useSave(refused), { wrapper })
  result.current.mutate(undefined)
  await waitFor(() => expect(show).toHaveBeenCalled())
  return show.mock.calls[0]?.[0].message
}

it('asks to sign in again when the session is over', async () => {
  fetchCurrentUser.mockResolvedValue(null)
  expect(await refusalShown()).toMatch(/^Your session has expired/)
})

it('keeps the refusal of someone still signed in', async () => {
  fetchCurrentUser.mockResolvedValue({ id: 'u1' })
  expect(await refusalShown()).toBe(REFUSAL)
})
