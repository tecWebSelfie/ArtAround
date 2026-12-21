import type { StripeWebhookHandler } from '@payloadcms/plugin-stripe/types'
import type Stripe from 'stripe'

import { recordRefundFromCharge } from '@/features/checkout/lib/purchases'

/**
 * `charge.refunded` → mark the `purchases` receipt as refunded, so what it
 * unlocked is locked again (every entitlement read asks for `status: paid`).
 *
 * Registered beside `onCheckoutCompleted` in `src/payload.config.ts`; the
 * plugin has already verified the Stripe signature. Idempotent.
 */
export const onChargeRefunded: StripeWebhookHandler<Stripe.Event> = async ({ event, payload }) => {
  await recordRefundFromCharge(payload, event.data.object as Stripe.Charge)
}
