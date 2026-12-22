import type { Payload } from 'payload'
import type Stripe from 'stripe'
import { describe, expect, it, vi } from 'vitest'
import { recordRefundFromCharge } from '@/features/checkout/lib/purchases'

/**
 * A payment refunded in Stripe locks its contents again: `purchases` had a
 * `refunded` status nothing ever wrote, so a refunded buyer kept everything.
 */
const update = vi.fn(async (_args: unknown) => ({ docs: [{ id: 'p1' }], errors: [] }))
const payload = { update } as unknown as Payload
const charge = (values: Partial<Stripe.Charge>) => values as Stripe.Charge

describe('recordRefundFromCharge', () => {
  it('marks the paid purchase of the refunded payment', async () => {
    const result = await recordRefundFromCharge(
      payload,
      charge({ refunded: true, payment_intent: 'pi_1' }),
    )
    expect(result).toEqual({ refunded: 1 })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'purchases',
        data: { status: 'refunded' },
        where: {
          and: [{ stripePaymentIntentID: { equals: 'pi_1' } }, { status: { equals: 'paid' } }],
        },
      }),
    )
  })

  it('keeps the purchase on a partial refund', async () => {
    update.mockClear()
    await recordRefundFromCharge(payload, charge({ refunded: false, payment_intent: 'pi_1' }))
    expect(update).not.toHaveBeenCalled()
  })
})
