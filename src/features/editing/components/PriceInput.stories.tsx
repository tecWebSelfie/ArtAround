import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'

import { PriceInput } from './PriceInput'

/**
 * The price field of the content forms, in euros over integer cents.
 * Regression: with a fixed two-decimal display Mantine hands `onChange` a
 * string ("5.00", "4.50"), which the field dropped as "no price": a content
 * priced by its author was saved as free, with "Saved" shown.
 */
const meta = {
  title: 'Editing/PriceInput',
  component: PriceInput,
  args: { cents: null, onChange: fn() },
  render: function Render(args) {
    const [cents, setCents] = useState<number | null>(args.cents ?? null)
    return (
      <PriceInput
        {...args}
        cents={cents}
        onChange={(next) => {
          setCents(next)
          args.onChange(next)
        }}
      />
    )
  },
} satisfies Meta<typeof PriceInput>

export default meta
type Story = StoryObj<typeof meta>

/** Typed prices reach the form as cents, whole or with decimals. */
export const TypedPrices: Story = {
  play: async ({ canvas, args }) => {
    const field = canvas.getByRole('textbox', { name: 'Price' })
    await userEvent.type(field, '5')
    await expect(args.onChange).toHaveBeenLastCalledWith(500)
    await userEvent.clear(field)
    await userEvent.type(field, '4.50')
    await expect(args.onChange).toHaveBeenLastCalledWith(450)
    await userEvent.clear(field)
    await expect(args.onChange).toHaveBeenLastCalledWith(null)
  },
}
