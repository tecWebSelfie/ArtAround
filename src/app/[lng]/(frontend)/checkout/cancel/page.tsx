import { getT } from '@/i18n.server'
import { getSession } from '@/lib/session'
import { CheckoutOutcome } from '../CheckoutOutcome'
import { checkoutItem } from '../outcome-item'
import { checkoutReturn } from '../return-path'

/**
 * Landing page when the buyer backs out of Stripe Checkout. Nothing was
 * charged, so this is a neutral notice, not an error: the money line leads,
 * the selection stays named (the intent is preserved), and the way back is
 * the only action, since the purchase restarts from the item's own page.
 */
export default async function CheckoutCancel(props: {
  params: Promise<{ lng: string }>
  searchParams: Promise<{ collection?: string | string[]; id?: string | string[] }>
}) {
  const { lng } = await props.params
  const search = await props.searchParams
  const back = checkoutReturn(lng, search)
  const session = getSession()
  const { t } = await getT('checkout')
  const { payload } = await session
  const backLabel = {
    tour: t('Back to the tour'),
    content: t('Back to the content'),
    navigator: t('Back to the navigator'),
  }[back.kind]
  return (
    <CheckoutOutcome
      status="cancelled"
      title={t('Checkout cancelled')}
      lead={t('No payment was taken.')}
      description={t('You can unlock it whenever you like.')}
      item={await checkoutItem(payload, back.target, lng)}
      action={{
        label: backLabel,
        href: back.href,
      }}
    />
  )
}
