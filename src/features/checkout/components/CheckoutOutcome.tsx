/**
 * Checkout: shared frame of the Stripe return pages
 * (`checkout/success/page.tsx`, `checkout/cancel/page.tsx`).
 */

import { ActionFooter } from '@/components/mantine/ActionFooter'
import { LinkButton } from '@/components/mantine/LinkButton'
import { getT } from '@/i18n.server'
import {
  AppShellMain,
  Box,
  Container,
  Divider,
  Group,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import {
  ArrowRight,
  BookOpen,
  CircleCheck,
  Clock,
  Info,
  LogIn,
  Route as RouteIcon,
} from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'

/**
 * Shared frame of the Stripe landing pages (success, cancel). They are focused
 * task pages (DESIGN.md → Layout): one `Container size="xs"` reading column in
 * `AppShellMain`, and the single way forward full-width in the 64px footer
 * (The Thumb-Reach Rule), so a buyer back from Stripe knows where to go next.
 * From md there is no thumb to reach for: the same action sits right under
 * the message instead of ~600px below it, and the footer is hidden.
 *
 * The page is a small receipt, not a thank-you screen (reports/Checkout
 * outcome page design.md): the status mark and its sentence say what the app
 * verified, the card says what the checkout was for and which reference
 * support would ask for, and the actions say what is next. Each state keeps
 * its own mark and words: a pending payment never borrows the success check,
 * and a cancellation is a neutral notice, not an error.
 *
 * The detail's value (a Stripe session id, ~66 characters with no spaces)
 * sits on its own line and breaks anywhere: unbroken, it widened the page
 * past a phone's viewport, which zoomed it out and pushed the footer button
 * off screen.
 */

/** What the page knows about the payment, which picks the mark and its tone. */
export type OutcomeStatus = 'success' | 'pending' | 'signed-out' | 'cancelled'

// One mark per state, always paired with the words (never color alone, The
// Triplet Rule's spirit). Green is the app's completed-feedback hue (the
// quiz's verdicts), yellow pauses, the neutral info mark cancels: nothing
// failed when the buyer simply backed out.
const STATUS = {
  success: { icon: CircleCheck, color: 'green' },
  pending: { icon: Clock, color: 'yellow' },
  'signed-out': { icon: LogIn, color: 'museum' },
  cancelled: { icon: Info, color: 'gray' },
} as const

const KIND = {
  tour: { icon: RouteIcon, color: 'grape' },
  content: { icon: BookOpen, color: 'teal' },
} as const

export async function CheckoutOutcome({
  status,
  title,
  lead,
  description,
  item,
  detail,
  action,
  secondaryAction,
}: {
  status: OutcomeStatus
  title: string
  /** The one sentence in full strength under the title (e.g. "No payment was taken."). */
  lead?: ReactNode
  /** Supporting copy, dimmed: context, never the main reassurance. */
  description?: ReactNode
  /** What the checkout was for, when it can still be read: the receipt's first row. */
  item?: { title: string; kind: keyof typeof KIND } | null
  /** Secondary note in the receipt, e.g. the Stripe reference support asks for. */
  detail?: { label: string; value: string }
  action: { label: string; href: Route }
  /** A quieter alternative, under the receipt: never beside the primary. */
  secondaryAction?: { label: string; href: Route }
}) {
  const { t } = await getT('checkout')
  const { icon: Icon, color } = STATUS[status]
  const KindIcon = item ? KIND[item.kind].icon : null
  return (
    <>
      <AppShellMain>
        <Container size="xs" px="md" py="xl">
          <Stack gap="lg">
            <Stack gap="sm" align="flex-start">
              {/* The page's one authored moment: the mark settles in. Under
                  reduced motion it is simply there (motion-safe). */}
              <ThemeIcon
                size={56}
                radius="xl"
                variant="light"
                color={color}
                className="motion-safe:animate-outcome-in"
              >
                <Icon size={30} strokeWidth={1.75} aria-hidden />
              </ThemeIcon>
              <Stack gap={6}>
                <Title order={1}>{title}</Title>
                {lead && <Text fw={500}>{lead}</Text>}
                {description && (
                  <Text c="dimmed" lh={1.5}>
                    {description}
                  </Text>
                )}
              </Stack>
            </Stack>

            {(item || detail) && (
              <Paper withBorder radius="md" p="md">
                {item && KindIcon && (
                  <Group gap="sm" wrap="nowrap" align="flex-start">
                    <ThemeIcon
                      size={40}
                      radius="md"
                      variant="light"
                      color={KIND[item.kind].color}
                      className="shrink-0"
                    >
                      <KindIcon size={20} aria-hidden />
                    </ThemeIcon>
                    <Stack gap={2} miw={0}>
                      <Text size="sm" fw={600} lineClamp={2}>
                        {item.title}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {item.kind === 'tour' ? t('Tour') : t('Content')}
                      </Text>
                    </Stack>
                  </Group>
                )}
                {item && detail && <Divider my="sm" />}
                {detail && (
                  <Stack gap={2}>
                    <Text c="dimmed" size="xs">
                      {detail.label}
                    </Text>
                    <Text c="dimmed" size="xs" ff="monospace" className="wrap-anywhere">
                      {detail.value}
                    </Text>
                  </Stack>
                )}
              </Paper>
            )}

            {secondaryAction && (
              <Box>
                <LinkButton href={secondaryAction.href} variant="subtle" size="sm" px={0}>
                  {secondaryAction.label}
                </LinkButton>
              </Box>
            )}

            {/* Phones: the footer. From md: right under the message. */}
            <ActionFooter size="xs" inlineFrom="md" inlineProps={{ mt: 'md' }}>
              <LinkButton
                href={action.href}
                fullWidth
                size="md"
                rightSection={<ArrowRight size={18} />}
              >
                {action.label}
              </LinkButton>
            </ActionFooter>
          </Stack>
        </Container>
      </AppShellMain>
    </>
  )
}
