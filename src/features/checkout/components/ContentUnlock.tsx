/**
 * Checkout (server component): "Unlock" or "Sign in to buy" action for a locked paid
 * content. Rendered by the content page and the navigation content modals.
 */

import { getT } from '@/i18n.server'
import { formatPrice, isLocked } from '@/features/checkout/lib/price'
import { getSession } from '@/features/auth/lib/session'
import type { Content } from '@/payload-types'
import type { Route } from 'next'
import { LinkButton } from '@/components/mantine/LinkButton'
import { LogIn } from 'lucide-react'
import { UnlockContentButton } from './UnlockContentButton'

/**
 * The acquisition action for a paid content the visitor cannot read yet. On a
 * locked content this replaces "Find it on the map": the next useful step is
 * buying it, not walking to it. Renders nothing for free or readable contents.
 *
 * Signed in: paid orange "Unlock for €…" starting Stripe Checkout for this
 * content. Anonymous: "Sign in to buy", returning to `next` afterwards.
 */
export async function ContentUnlock({
  content,
  lng,
  next,
  fullWidth = false,
}: {
  content: Pick<Content, 'id' | 'price' | 'body'>
  lng: string
  /** Where sign-in returns to (the page or modal showing the content). */
  next: string
  /** Full width at every size, as in a page's fixed footer (else full width on phones only). */
  fullWidth?: boolean
}) {
  if (!isLocked(content)) return null
  const { user } = await getSession()
  const { t } = await getT('tour-page')
  const price = formatPrice(content.price ?? 0, lng)
  return user ? (
    <UnlockContentButton
      contentId={String(content.id)}
      label={t('Unlock for {{price}}', { price })}
      fullWidth={fullWidth}
    />
  ) : (
    <LinkButton
      href={`/${lng}/login?next=${encodeURIComponent(next)}` as Route}
      color="orange"
      autoContrast
      leftSection={<LogIn size={16} aria-hidden />}
      w={fullWidth ? '100%' : { base: '100%', sm: 'auto' }}
    >
      {t('Sign in to buy')}
    </LinkButton>
  )
}
