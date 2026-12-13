import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AppShell } from '@mantine/core'
import { expect } from 'storybook/test'
import { serverComponentStory } from '@/mocks/server-component'
import type { Route } from 'next'
import { CheckoutOutcome } from './CheckoutOutcome'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
const CheckoutOutcomeStory = serverComponentStory(CheckoutOutcome)

/**
 * The shared frame of the Stripe landing pages, one story per state the
 * pages distinguish: a verified payment, one still processing, a signed-out
 * viewer, and a cancellation. The marks and words differ per state on
 * purpose (a pending payment never borrows the success check).
 */
const meta = {
  title: 'Frontend/Checkout/Outcome',
  ...CheckoutOutcomeStory,
  // The frame renders inside the app shell (its action is an AppShellFooter
  // on phones), so the story provides one.
  decorators: [
    (Story) => (
      <AppShell footer={{ height: 64 }}>
        <Story />
      </AppShell>
    ),
  ],
  args: {
    status: 'success',
    title: 'Payment received',
    lead: '“Masterpieces of the Pinacoteca” is now unlocked on your account.',
    item: { title: 'Masterpieces of the Pinacoteca', kind: 'tour' },
    detail: {
      label: 'Payment reference',
      value: 'cs_test_a1B2c3D4e5F6g7H8i9J0a1B2c3D4e5F6g7H8i9J0a1B2c3D4e5F6',
    },
    action: { label: 'Back to the tour', href: '/en/tour/t1' as Route },
  },
} satisfies Meta<typeof CheckoutOutcomeStory.component>

export default meta
type Story = StoryObj<typeof meta>

export const PaymentReceived: Story = {
  play: async ({ canvas }) => {
    // The state is said in words, not only by the green mark.
    await expect(
      canvas.findByRole('heading', { level: 1, name: 'Payment received' }),
    ).resolves.toBeTruthy()
    await expect(canvas.findByText(/now unlocked on your account/)).resolves.toBeTruthy()
  },
}

export const PaymentPending: Story = {
  args: {
    status: 'pending',
    title: 'Payment not confirmed yet',
    lead: undefined,
    description:
      'Stripe has not confirmed this payment to us yet. It unlocks on your account as soon as it does; there is nothing else to do.',
    // A second, quieter way out: re-checking is a link, never a fake retry.
    secondaryAction: { label: 'Check the status', href: '/en/checkout/success' as Route },
  },
  play: async ({ canvas }) => {
    // The pending state says what is true, not success.
    await expect(
      canvas.findByRole('heading', { level: 1, name: 'Payment not confirmed yet' }),
    ).resolves.toBeTruthy()
    await expect(canvas.findByRole('link', { name: 'Check the status' })).resolves.toBeTruthy()
  },
}

export const SignedOut: Story = {
  args: {
    status: 'signed-out',
    title: 'Sign in to see your purchase',
    lead: undefined,
    description:
      'Purchases are saved to the account that paid. Sign in with it to find yours unlocked.',
    action: { label: 'Sign in', href: '/en/login' as Route },
    secondaryAction: { label: 'Back to the tour', href: '/en/tour/t1' as Route },
  },
  play: async ({ canvas }) => {
    // The item and reference stay useful before signing in.
    await expect(canvas.findByText('Masterpieces of the Pinacoteca')).resolves.toBeTruthy()
    await expect(canvas.findByText(/cs_test_/)).resolves.toBeTruthy()
  },
}

export const Cancelled: Story = {
  args: {
    status: 'cancelled',
    title: 'Checkout cancelled',
    lead: 'No payment was taken.',
    description: 'You can unlock it whenever you like.',
    detail: undefined,
  },
  play: async ({ canvas }) => {
    // The money line is the first thing said, and nothing treats it as an error.
    await expect(canvas.findByText('No payment was taken.')).resolves.toBeTruthy()
    await expect(canvas.findByRole('heading', { level: 1 })).resolves.toBeTruthy()
  },
}
