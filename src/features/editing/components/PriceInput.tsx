'use client'

import { NumberInput } from '@mantine/core'
import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_PRICE_CENTS } from '@/features/checkout/lib/price'

/**
 * Price editor in euros for a value stored as integer euro cents
 * (`contents.price`); empty or 0 means free. The server decides whether the
 * author may sell (verified creator, curator or director of the museum).
 * A set price carries the paid mark (the orange lock, as on locked
 * contents), so the field says what the price does: locks the text.
 */
export function PriceInput({
  cents,
  onChange,
  error,
}: {
  cents: number | null | undefined
  onChange: (cents: number | null) => void
  error?: ReactNode
}) {
  const { t } = useTranslation('editing')
  const paid = (cents ?? 0) > 0
  return (
    <NumberInput
      label={t('Price')}
      description={t(
        'Leave empty for a free content. Selling needs the verified badge of the object’s museum.',
      )}
      prefix="€ "
      leftSection={
        paid ? (
          <Lock size={16} aria-hidden style={{ color: 'var(--mantine-color-orange-8)' }} />
        ) : undefined
      }
      decimalScale={2}
      fixedDecimalScale
      allowNegative={false}
      min={0}
      // Stripe's ceiling for a tour of priced contents (`MAX_PRICE_CENTS`).
      max={MAX_PRICE_CENTS / 100}
      value={cents ? cents / 100 : ''}
      // With the fixed two decimals Mantine passes a string ("5.00",
      // "4.50"), not a number: read both, or every typed price was dropped
      // and the content saved as free.
      onChange={(value) => {
        const euros = typeof value === 'number' ? value : Number.parseFloat(value)
        onChange(Number.isFinite(euros) && euros > 0 ? Math.round(euros * 100) : null)
      }}
      error={error}
    />
  )
}
