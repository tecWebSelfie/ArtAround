// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { CoverImageInput, type CoverChange } from '@/features/editing/components/CoverImageInput'

/**
 * Regression: after "Remove image", choosing the same file again did nothing.
 * The browser's file field still held it, and a field whose value does not
 * change sends no `change` event: it must be emptied once the file is read.
 */
beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:cover')
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

function Field({ onPick }: { onPick: (change: CoverChange) => void }) {
  const [change, setChange] = useState<CoverChange>(null)
  return (
    <CoverImageInput
      change={change}
      onChange={(next) => {
        setChange(next)
        onPick(next)
      }}
    />
  )
}

it('empties the file field once the picture is taken, so it can be chosen again', () => {
  const onPick = vi.fn()
  const { container } = render(
    <MantineProvider>
      <Field onPick={onPick} />
    </MantineProvider>,
  )
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!
  // jsdom has no file chooser: the field's value is what the browser compares.
  let value = 'C:\\fakepath\\cover.png'
  Object.defineProperty(input, 'value', { get: () => value, set: (next) => (value = next) })
  const file = new File(['x'], 'cover.png', { type: 'image/png' })
  fireEvent.change(input, { target: { files: [file] } })

  expect(onPick).toHaveBeenCalledWith(file)
  expect(value).toBe('')
})
