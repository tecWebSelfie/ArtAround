// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCheckout } from '@/features/checkout/hooks/use-checkout'

/**
 * Regression: after "Buy", the page keeps its loading state until the browser
 * leaves for Stripe. Coming back with the Back button can restore that same
 * page from the browser's back/forward cache, script state included, and the
 * button then loaded forever: the visitor could only reload.
 */
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Buy() {
  const { startCheckout, loading } = useCheckout()
  return (
    <button
      onClick={() => void startCheckout({ collection: 'contents', id: 'c1', locale: 'en' })}
      disabled={loading}
    >
      {loading ? 'Loading' : 'Buy'}
    </button>
  )
}

const pageShow = (persisted: boolean) =>
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
  })

describe('coming back from Stripe', () => {
  it('lets the visitor buy again when the page was kept by the browser', async () => {
    // A hash link stands for Stripe's page: jsdom can't navigate away.
    vi.stubGlobal('fetch', async () => Response.json({ url: '#stripe' }))
    render(<Buy />)
    fireEvent.click(screen.getByRole('button', { name: 'Buy' }))
    await waitFor(() => expect(window.location.hash).toBe('#stripe'))
    // Still leaving: the button stays busy.
    pageShow(false)
    expect(screen.getByRole('button', { name: 'Loading' })).toBeTruthy()
    pageShow(true)
    expect(screen.getByRole('button', { name: 'Buy' })).toBeTruthy()
  })
})
