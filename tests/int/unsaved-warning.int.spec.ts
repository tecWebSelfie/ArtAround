// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useUnsavedWarning } from '@/features/editing/lib/saving'

/** Regression: one stray reload lost a whole content being written, unasked. */
vi.mock('@/lib/auth-client', () => ({ fetchCurrentUser: vi.fn() }))
afterEach(cleanup)

/** Whether leaving the page now makes the browser ask first. */
const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

it('asks before leaving only while something is unsaved', () => {
  const { rerender, unmount } = renderHook(({ unsaved }) => useUnsavedWarning(unsaved), {
    initialProps: { unsaved: false },
  })
  expect(asks()).toBe(false)
  rerender({ unsaved: true })
  expect(asks()).toBe(true)
  rerender({ unsaved: false })
  expect(asks()).toBe(false)
  rerender({ unsaved: true })
  unmount()
  expect(asks()).toBe(false)
})
