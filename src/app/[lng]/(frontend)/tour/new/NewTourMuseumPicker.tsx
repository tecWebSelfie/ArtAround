'use client'

import { NamePicker } from '@/features/editing/components/ObjectPicker'
import { useProgressRouter } from '@/hooks/use-progress-router'
import { Landmark } from 'lucide-react'
import { useParams } from 'next/navigation'
import type { Route } from 'next'
import { useTranslation } from 'react-i18next'

/**
 * The new-tour page's first question when no museum is in the URL and the
 * app is not locked to one (global mode, reached from the profile's
 * "Create a tour"): which museum the tour runs in. Every museum is offered,
 * like the museum switch, because a tour may be built for any of them
 * ("Add tour" on a museum page is offered to every signed-in visitor too).
 *
 * Picking one is the URL state, not local form state: the page re-renders
 * with `?museum=<id>` and the server loads the museum's contents as the
 * editor's candidates, so the choice stays shareable and a reload keeps it.
 */
export function NewTourMuseumPicker() {
  const { t } = useTranslation('editing')
  const router = useProgressRouter()
  const { lng } = useParams<{ lng: string }>()
  return (
    <NamePicker
      collection="museums"
      value={null}
      initial={null}
      label={t('Museum')}
      description={t('Every tour guides visitors through one museum: choose where this one runs.')}
      nothingFound={t('No museums found')}
      icon={<Landmark size={16} aria-hidden />}
      onChange={(id) => {
        if (!id) return
        // The form's own server reads (the museum's entrances, contents)
        // start on the new URL; the progress bar covers the wait.
        router.replace(`/${lng}/tour/new?museum=${id}` as Route)
      }}
    />
  )
}
