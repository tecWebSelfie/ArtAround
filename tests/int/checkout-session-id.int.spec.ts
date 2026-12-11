import { describe, expect, it } from 'vitest'

import { checkoutSessionId } from '@/app/[lng]/(frontend)/checkout/return-path'

// Regression: the checkout success page printed any `?session_id=` as the
// "Payment reference" (and sent it to Stripe and the log), so a crafted link
// could put arbitrary text on our page.
describe('checkoutSessionId', () => {
  it('keeps a Stripe Checkout Session id', () => {
    expect(checkoutSessionId('cs_test_a1B2c3D4e5F6g7H8')).toBe('cs_test_a1B2c3D4e5F6g7H8')
    expect(checkoutSessionId('cs_live_a1B2c3D4e5F6g7H8')).toBe('cs_live_a1B2c3D4e5F6g7H8')
  })

  it.each([
    'Call +1 555 0100 to confirm your refund',
    'cs_test_x',
    'cs_test_abc<script>',
    'pi_123456789',
    '',
    undefined,
  ])('drops %j', (value) => {
    expect(checkoutSessionId(value)).toBeUndefined()
  })

  it('drops a repeated parameter', () => {
    expect(checkoutSessionId(['cs_test_a1B2c3D4e5F6g7H8', 'x'])).toBeUndefined()
  })
})
