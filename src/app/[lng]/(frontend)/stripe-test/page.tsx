import config from '@payload-config'
import { Alert, Badge, Card, Group, Stack, Text, Title } from '@mantine/core'
import { headers } from 'next/headers'
import { getPayload } from 'payload'

import { BuyButton } from '@/features/checkout/components/BuyButton'
import { formatPrice } from '@/features/checkout/lib/price'
import { listShopItems } from '@/features/checkout/lib/shop-items'
import type { User } from '@/payload-types'
import { isStripeTestMode } from '@/features/checkout/lib/stripe'

export const dynamic = 'force-dynamic'

/**
 * Demo shop for the sandbox purchase flow. Lists every paid content and every
 * tour containing one, with what the signed-in user would pay now (contents
 * they own, wrote or staff are free), and starts Stripe Checkout through
 * `/api/checkout`.
 *
 * Sibling to `test-translation` — a throwaway harness page, not part of the
 * product UI.
 */
export default async function StripeTestPage(props: { params: Promise<{ lng: string }> }) {
  const { lng } = await props.params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })

  const items = await listShopItems(payload, user as User | null)

  return (
    <Stack component="main" p="lg" maw={720} mx="auto">
      <Group justify="space-between" align="center">
        <Title order={1}>Stripe sandbox shop</Title>
        <Badge color={isStripeTestMode() ? 'green' : 'red'} variant="light">
          {isStripeTestMode() ? 'Sandbox (test key)' : 'LIVE KEY — check .env'}
        </Badge>
      </Group>

      <Text c="dimmed" size="sm">
        Pay with the test card <code>4242 4242 4242 4242</code>, any future expiry and any CVC.
      </Text>

      {!user ? (
        <Alert color="blue" title="Sign in to test purchases">
          You are browsing anonymously. Purchases require a signed-in user so they can be attached
          to an account.
        </Alert>
      ) : null}

      {items.length === 0 ? (
        <Alert color="yellow" title="Nothing for sale yet">
          Add a price (in euro cents) to a <code>contents</code> document in the admin panel; it and
          the tours containing it will show up here.
        </Alert>
      ) : (
        <Stack>
          {items.map((item) => {
            const owned = Boolean(user) && item.priceCents === 0
            return (
              <Card key={`${item.collection}:${item.id}`} withBorder p="md">
                <Group justify="space-between" align="center" wrap="nowrap">
                  <Stack gap={2}>
                    <Text fw={600}>{item.title || `${item.collection} ${item.id}`}</Text>
                    <Group gap="xs">
                      <Badge variant="outline">{item.collection}</Badge>
                      <Text size="sm" c="dimmed">
                        {formatPrice(owned ? item.listPriceCents : item.priceCents, lng)}
                      </Text>
                    </Group>
                  </Stack>
                  {owned ? (
                    <Badge color="green">Owned</Badge>
                  ) : (
                    <BuyButton
                      collection={item.collection}
                      id={item.id}
                      locale={lng}
                      label="Buy"
                      disabled={!user}
                    />
                  )}
                </Group>
              </Card>
            )
          })}
        </Stack>
      )}

      <Text size="xs" c="dimmed">
        Webhook endpoint: <code>POST /api/stripe/webhooks</code>. Locally, run{' '}
        <code>stripe listen --forward-to localhost:3000/api/stripe/webhooks</code> and put the
        printed <code>whsec_…</code> in <code>STRIPE_WEBHOOKS_ENDPOINT_SECRET</code>.
      </Text>
    </Stack>
  )
}
