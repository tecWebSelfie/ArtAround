'use client'

/**
 * Shared UI: accessible Mantine Pagination, used only by the search pages
 * (`features/search/components/SearchShell.tsx`, docs/search.md).
 */

import { Pagination, type PaginationProps } from '@mantine/core'
import { useTranslation } from 'react-i18next'

/**
 * Mantine's `Pagination` with names on every control: its page buttons carry
 * only a number and its arrows only an icon, which screen readers announced
 * as unnamed buttons. Wrapped in a `nav` landmark named "Result pages". Used by
 * the search pages (`SearchShell`).
 */
export function LabeledPagination(
  props: Omit<PaginationProps, 'getItemProps' | 'getControlProps'>,
) {
  const { t } = useTranslation('common')
  return (
    <nav aria-label={t('Result pages')}>
      <Pagination
        {...props}
        getItemProps={(page) => ({ 'aria-label': t('Page {{page}}', { page }) })}
        getControlProps={(control) => ({
          'aria-label': {
            first: t('First page'),
            previous: t('Previous page'),
            next: t('Next page'),
            last: t('Last page'),
          }[control],
        })}
      />
    </nav>
  )
}
