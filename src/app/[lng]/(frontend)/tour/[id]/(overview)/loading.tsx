import { DetailPageSkeleton } from '@/components/mantine/PageSkeletons'
import { getT } from '@/i18n.server'

/**
 * The tour page's loading state. In the `(overview)` group, so the tour's own subpages (edit, quiz) never show the overview's shape.
 * Instant loading state: lets Next prefetch this dynamic route up to here,
 * so a tap shows the page's frame at once (PageSkeletons explains).
 */
export default async function Loading() {
  const { t } = await getT()
  return <DetailPageSkeleton label={t('Loading page')} />
}
