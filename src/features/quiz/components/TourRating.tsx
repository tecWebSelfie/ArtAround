'use client'

/**
 * Quiz: the "How was the tour?" stars of the quiz result (`QuizResult`),
 * which save the visitor's score of the tour as a payload-lfrs review.
 *
 * Replaces payload-lfrs's own `LfrsRating`, whose texts are fixed English
 * ("Rate 4 out of 5", "Rating saved (4/5)", "Saving…") and whose plain buttons
 * never told a screen reader which score was chosen. Mantine's `Rating` is a
 * radio group named in the page's language; it talks to the same plugin
 * endpoints `LfrsRating` used (`GET /api/lfrs/status`, `POST /api/lfrs/review`).
 */

import { Rating, Stack, Text } from '@mantine/core'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const MAX = 5

type Saving = 'idle' | 'saving' | 'saved' | 'failed'

export function TourRating({ tourId, onAuthError }: { tourId: string; onAuthError: () => void }) {
  const { t } = useTranslation('tour-quiz')
  const [score, setScore] = useState(0)
  const [saving, setSaving] = useState<Saving>('idle')

  // The visitor's earlier score of this tour, if any (signed out: none).
  useEffect(() => {
    let cancelled = false
    fetch(`/api/lfrs/status?collection=tours&id=${encodeURIComponent(tourId)}`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((status: { rating?: unknown } | null) => {
        if (!cancelled && typeof status?.rating === 'number') {
          setScore(status.rating)
          setSaving('saved')
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [tourId])

  // Optimistic: the stars move at once and go back if the save fails.
  const rate = async (value: number) => {
    const previous = score
    setScore(value)
    setSaving('saving')
    try {
      const res = await fetch('/api/lfrs/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection: 'tours', id: tourId, score: value }),
      })
      if (res.status === 401) {
        setScore(previous)
        setSaving('idle')
        onAuthError()
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      setSaving('saved')
      // payload-lfrs's summaries refetch on this event.
      window.dispatchEvent(new Event('lfrs-review-added'))
    } catch {
      setScore(previous)
      setSaving('failed')
    }
  }

  return (
    <Stack gap={4}>
      <Rating
        count={MAX}
        size="lg"
        value={score}
        readOnly={saving === 'saving'}
        onChange={(value) => void rate(value)}
        // Mantine adds a radio for 0, the "no score yet" choice.
        getSymbolLabel={(value) =>
          value === 0 ? t('No rating') : t('Rate {{value}} out of 5', { value })
        }
      />
      {/* Announced as it changes; empty until there is something to say. */}
      <Text size="xs" c={saving === 'failed' ? 'red' : 'dimmed'} role="status" mih={18}>
        {saving === 'saving' && t('Saving…')}
        {saving === 'saved' && t('Rating saved')}
        {saving === 'failed' && t('Your rating could not be saved. Try again.')}
      </Text>
    </Stack>
  )
}
