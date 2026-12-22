/**
 * Regression: "Sign in to buy" pressed in a tab opened before signing in
 * elsewhere led to the visitor's own profile, never back to the content.
 */
import { beforeEach, expect, it, vi } from 'vitest'
import LoginPage from '@/app/[lng]/(frontend)/(auth)/login/page'
import SignupPage from '@/app/[lng]/(frontend)/(auth)/signup/page'

vi.mock('server-only', () => ({}))
vi.mock('@/i18n.server', () => ({ getT: async () => ({ t: (key: string) => key }) }))
vi.mock('@/features/auth/components/LoginForm', () => ({ LoginForm: () => null }))
vi.mock('@/features/auth/components/SignupForm', () => ({ SignupForm: () => null }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => ({ auth: async () => ({ user: { id: 'u1', collection: 'users' } }) }),
}))
const redirect = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ redirect }))
beforeEach(() => redirect.mockClear())

const open = (page: typeof LoginPage | typeof SignupPage, search: Record<string, string>) =>
  page({ params: Promise.resolve({ lng: 'it' }), searchParams: Promise.resolve(search) })

it.each([
  ['sign-in', LoginPage],
  ['sign-up', SignupPage],
])('sends who is already signed in on from the %s page', async (_, page) => {
  await open(page, { next: '/it/content/c1' })
  expect(redirect).toHaveBeenLastCalledWith('/it/content/c1')
  await open(page, { next: '//evil.example' })
  expect(redirect).toHaveBeenLastCalledWith('/it/user/u1')
  await open(page, {})
  expect(redirect).toHaveBeenLastCalledWith('/it/user/u1')
})
