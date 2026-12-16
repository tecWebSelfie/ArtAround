// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { TranslationPending } from '@/features/translation/components/TranslationPending'

/**
 * Regression: during a tour two silent `TranslationPending` are mounted at
 * once, the museum navigation layout's (catalog works) and the tour branch
 * layout's (tour, stops, quiz). Each refreshed the route on its own timer, so
 * the whole shell, map included, was fetched twice as often. Mounted
 * together, they must share one refresh per period.
 */

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

beforeEach(() => {
  vi.useFakeTimers()
  refresh.mockClear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const mount = (count: number) =>
  render(
    <MantineProvider>
      {Array.from({ length: count }, (_, i) => (
        <TranslationPending key={i} silent />
      ))}
    </MantineProvider>,
  )

describe('refreshing while a translation is pending', () => {
  it('refreshes once per period for a single refresher', () => {
    mount(1)
    act(() => {
      vi.advanceTimersByTime(16_000 * 3)
    })
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('shares one refresh per period between two refreshers on the page', () => {
    mount(2)
    act(() => {
      vi.advanceTimersByTime(16_000 * 3)
    })
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('keeps refreshing for the one left when the other unmounts', () => {
    const view = render(
      <MantineProvider>
        <TranslationPending silent />
      </MantineProvider>,
    )
    const other = render(
      <MantineProvider>
        <TranslationPending silent />
      </MantineProvider>,
    )
    act(() => {
      vi.advanceTimersByTime(16_000)
    })
    other.unmount()
    refresh.mockClear()
    act(() => {
      vi.advanceTimersByTime(16_000 * 2)
    })
    expect(refresh).toHaveBeenCalledTimes(2)
    view.unmount()
  })
})
