// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Route } from 'next'
import { afterEach, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { MuseumCreateForm } from '@/features/museums/components/MuseumCreateForm'

/**
 * Regression: the new-museum form suggests taking the coordinates from a map
 * app, which copies them as one text, "44.4949, 11.3426". Pasted in a field it
 * became one impossible number, silently clamped to latitude 90. The pair now
 * fills both fields, whichever one it is pasted in.
 */
vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'en' }) }))
vi.mock('@/hooks/use-progress-router', () => ({ useProgressRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/features/editing/lib/saving', () => ({
  SOURCE_LOCALE: 'en',
  useSave: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/payload-sdk', () => ({ payloadSdk: {} }))
afterEach(cleanup)

const field = (name: RegExp) => screen.getByLabelText<HTMLInputElement>(name)
const paste = (name: RegExp, text: string) =>
  fireEvent.paste(field(name), { clipboardData: { getData: () => text } })

it.each([/^Latitude/, /^Longitude/])('fills both coordinates pasted in %s', (name) => {
  render(
    <MantineProvider>
      <MuseumCreateForm cancelHref={'/en' as Route} />
    </MantineProvider>,
  )
  // Handled by the form: the browser must not insert the text as well.
  expect(paste(name, '44.4949, 11.3426')).toBe(false)
  expect(field(/^Latitude/).value).toBe('44.4949')
  expect(field(/^Longitude/).value).toBe('11.3426')
})
