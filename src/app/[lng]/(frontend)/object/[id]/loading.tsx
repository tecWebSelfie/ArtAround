import { DetailPageSkeleton } from '@/components/mantine/PageSkeletons'
import { getT } from '@/i18n.server'

/**
 * The object page's loading state.
 * Instant loading state: lets Next prefetch this dynamic route up to here,
 * so a tap shows the page's frame at once (PageSkeletons explains).
 */
export default async function Loading() {
  const { t } = await getT()
  return <DetailPageSkeleton label={t('Loading page')} />
}
