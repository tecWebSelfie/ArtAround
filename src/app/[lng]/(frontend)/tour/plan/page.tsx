import { lockedMuseumId } from '@/features/museums/lib/museum-mode'
import { PlanVisitPage } from '@/features/plan-visit/components/PlanVisitPage'
import { getSiteChrome } from '@/features/shell/lib/site-chrome'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('plan-visit')
  return { title: t('Plan my visit') }
}

/**
 * "Plan my visit": a short form (museum, time, interests, step-free route,
 * then optionally first or returning visit and the group) that
 * `/api/plan-tour` turns into a saved tour. Meant for someone who just opened
 * the app inside a museum, so it is reached from the navigator home. In
 * museum mode the museum is fixed and named in the intro; otherwise the
 * visitor picks it (the city tells same-named museums apart), names it in
 * their interests, or shares a position and lets the planner take one nearby.
 */
export default async function PlanVisit() {
  // The header's museum switch lists the same museums (photo, city, position):
  // `getSiteChrome` is cached per request, so this adds no read.
  const [{ museums }, lockedMuseum] = await Promise.all([getSiteChrome(), lockedMuseumId()])
  return <PlanVisitPage museums={museums} lockedMuseum={lockedMuseum} />
}
