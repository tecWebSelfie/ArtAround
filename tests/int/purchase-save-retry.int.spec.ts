import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { recordPurchaseFromSession } from '@/features/checkout/lib/purchases'

/**
 * Regression: any error while saving a paid purchase was taken for a second
 * delivery of the same payment. The Stripe plugin answers 200 before the
 * handler runs, so Stripe never sends it again: a moment without the database
 * left a buyer who had closed the page with nothing.
 */
const session = {
  id: 'cs_test_1',
  payment_status: 'paid',
  metadata: { userId: 'u1', collection: 'contents', docId: 'c1' },
} as never

function store({
  failures,
  savedElsewhere = false,
}: {
  failures: number
  savedElsewhere?: boolean
}) {
  let saved = 0
  const create = vi.fn(async () => {
    if (create.mock.calls.length > failures) return void saved++
    if (savedElsewhere) saved++
    throw new Error(savedElsewhere ? 'stripeSessionID must be unique' : 'connection lost')
  })
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  const find = vi.fn(async () => ({ totalDocs: saved }))
  return { payload: { create, find, logger } as never, create, logger }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())
async function record(payload: never) {
  const result = recordPurchaseFromSession(payload, session)
  await vi.runAllTimersAsync()
  return result
}

it('tries again when a paid purchase could not be saved', async () => {
  const { payload, create } = store({ failures: 1 })
  expect(await record(payload)).toEqual({ created: true })
  expect(create).toHaveBeenCalledTimes(2)
})

it('stops at a second delivery of the same payment', async () => {
  const { payload, create, logger } = store({ failures: 1, savedElsewhere: true })
  expect(await record(payload)).toEqual({ created: false })
  expect(create).toHaveBeenCalledTimes(1)
  expect(logger.error).not.toHaveBeenCalled()
})

it('reports a payment it never managed to save as an error', async () => {
  const { payload, logger } = store({ failures: 99 })
  expect(await record(payload)).toEqual({ created: false })
  expect(logger.error).toHaveBeenCalledOnce()
})

it('also rides out an outage that already stops the lookup', async () => {
  const { payload, create } = store({ failures: 0 })
  ;(payload as { find: ReturnType<typeof vi.fn> }).find.mockRejectedValueOnce(new Error('down'))
  expect(await record(payload)).toEqual({ created: true })
  expect(create).toHaveBeenCalledOnce()
})
