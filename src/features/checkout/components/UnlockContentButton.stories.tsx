import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { http, HttpResponse } from 'msw'
import { expect, userEvent } from 'storybook/test'
import { UnlockContentButton } from './UnlockContentButton'

/**
 * The purchase button of a paid content. A refused checkout is explained in
 * the page's language: the route's `error` text is English only, so the
 * button reads its `code` (regression: it showed the English text).
 */
const meta = {
  title: 'Checkout/Unlock content button',
  component: UnlockContentButton,
  args: { contentId: 'c1', label: 'Sblocca · 3 €' },
  globals: { locale: 'it' },
  parameters: {
    nextjs: { navigation: { segments: [['lng', 'it']], pathname: '/it/content/c1' } },
  },
} satisfies Meta<typeof UnlockContentButton>
export default meta
type Story = StoryObj<typeof meta>

export const AlreadyOwned: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post('*/api/checkout', () =>
          HttpResponse.json(
            { error: 'You can already read all of this.', code: 'owned' },
            { status: 409 },
          ),
        ),
      ],
    },
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Sblocca/ }))
    const alert = await canvas.findByRole('alert')
    await expect(alert).toHaveTextContent('Puoi già leggere tutto questo.')
  },
}
