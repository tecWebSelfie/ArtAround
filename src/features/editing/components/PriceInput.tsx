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
      onChange={(value) =>
        onChange(typeof value === 'number' && value > 0 ? Math.round(value * 100) : null)
      }
      error={error}
    />
  )
}
