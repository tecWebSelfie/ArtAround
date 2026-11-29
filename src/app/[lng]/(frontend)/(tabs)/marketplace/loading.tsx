import { ResultsPageSkeleton } from '@/components/mantine/PageSkeletons'
import { getT } from '@/i18n.server'

/**
 * The marketplace's loading state (the tab bar stays: it belongs to the tabs layout).
 * Instant loading state: lets Next prefetch this dynamic route up to here,
 * so a tap shows the page's frame at once (PageSkeletons explains).
 */
export default async function Loading() {
  const { t } = await getT()
  return <ResultsPageSkeleton label={t('Loading page')} />
}
