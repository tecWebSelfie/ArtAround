'use client'

import { useSearchParams } from 'next/navigation'
import type { Audience, ExpansionRequest } from '@/features/content-expansion/lib/expansion'
import { readingAge } from '@/features/plan-visit/lib/reading-profile'
import type { Content, Difficulty } from '@/payload-types'

/** What choosing a version needs to know of a content. */
export type AdaptableContent = Pick<Content, 'id' | 'difficulty' | 'durationSeconds'>

const EASIER: Record<Difficulty, Difficulty | null> = { hard: 'medium', medium: 'easy', easy: null }
// "Too simple": one level more detailed (the voice command asks for the hardest).
const HARDER: Record<Difficulty, Difficulty | null> = { easy: 'medium', medium: 'hard', hard: null }

/**
 * The version of a content the visitor chose, from the URL (`?level=easy`,
 * `?seconds=60`, `?audience=children`). The text (`ContentVersion`) and its
 * recording (`ModalVoiceBar`) read it here, so what is heard is always what is
 * written, including the exact age.
 */
export function useContentVersion(content: AdaptableContent) {
  const search = useSearchParams()
  const originalSeconds = content.durationSeconds || 60
  const level = (['easy', 'medium', 'hard'] as const).find((value) => value === search.get('level'))
  const seconds = Number(search.get('seconds')) || null
  const audience: Audience = search.get('audience') === 'children' ? 'children' : 'everyone'
  const age = audience === 'children' ? readingAge(search.get('age')) : undefined
  const version: Extract<ExpansionRequest, { kind: 'version' }> = {
    kind: 'version',
    difficulty: audience === 'children' ? 'easy' : (level ?? content.difficulty),
    seconds: Math.min(900, Math.max(3, seconds ?? originalSeconds)),
    audience,
    ...(age === undefined ? {} : { age }),
  }
  return {
    level,
    seconds,
    audience,
    simpler: EASIER[content.difficulty],
    deeper: HARDER[content.difficulty],
    // "Shorter" halves the length, down to a caption of a few seconds.
    shorter: originalSeconds >= 10 ? Math.ceil(originalSeconds / 2) : null,
    /** Null while the original is on screen. */
    version: level || seconds || audience === 'children' ? version : null,
  }
}
