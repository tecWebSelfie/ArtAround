/**
 * Checkout: shared frame of the Stripe return pages
 * (`checkout/success/page.tsx`, `checkout/cancel/page.tsx`).
 */

import { ActionFooter } from '@/components/mantine/ActionFooter'
import { LinkButton } from '@/components/mantine/LinkButton'
import { AppShellMain, Container, Stack, Text, Title } from '@mantine/core'
import { ArrowRight } from 'lucide-react'
import type { Route } from 'next'

/**
 * Shared frame of the Stripe landing pages (success, cancel). They are focused
 * task pages (DESIGN.md → Layout): one `Container size="xs"` reading column in
 * `AppShellMain`, and the single way forward full-width in the 64px footer
 * (The Thumb-Reach Rule), so a buyer back from Stripe knows where to go next.
 * From md there is no thumb to reach for: the same action sits right under
 * the message instead of ~600px below it, and the footer is hidden.
 *
 * The detail's value (a Stripe session id, ~66 characters with no spaces)
 * sits on its own line and breaks anywhere: unbroken, it widened the page
 * past a phone's viewport, which zoomed it out and pushed the footer button
 * off screen.
 */
export function CheckoutOutcome({
  title,
  description,
  detail,
  action,
}: {
  title: string
  description: string
  /** Secondary note, e.g. the Stripe reference to quote to support. */
  detail?: { label: string; value: string }
  action: { label: string; href: Route }
}) {
  return (
    <>
      <AppShellMain>
        <Container size="xs" px="md" py="xl">
          <Stack gap="xs">
            <Title order={1}>{title}</Title>
            <Text c="dimmed">{description}</Text>
            {detail && (
              <Stack gap={2} mt="md">
                <Text c="dimmed" size="xs">
                  {detail.label}
                </Text>
                <Text c="dimmed" size="xs" ff="monospace" className="wrap-anywhere">
                  {detail.value}
                </Text>
              </Stack>
            )}
          </Stack>
          {/* Phones: the footer. From md: right under the message. */}
          <ActionFooter size="xs" inlineFrom="md" inlineProps={{ mt: 'xl' }}>
            <LinkButton
              href={action.href}
              fullWidth
              size="md"
              rightSection={<ArrowRight size={18} />}
            >
              {action.label}
            </LinkButton>
          </ActionFooter>
        </Container>
      </AppShellMain>
    </>
  )
}
