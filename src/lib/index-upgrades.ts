/**
 * Deploy: MongoDB index changes Payload's adapter won't make (dropping obsolete
 * indexes). Runs on every start from `onInit` in `payload.config.ts`, so the deployed
 * database follows the config without a shell.
 */

import { must } from '@/lib/must'
import type { Payload } from 'payload'

/**
 * Index changes Payload's MongoDB adapter won't make by itself: it creates the
 * indexes a config declares but never drops one the config no longer has.
 * Run at every start (`onInit`), so every database — the deploy's included,
 * which only the boot can reach — follows the config.
 */
export async function upgradeIndexes(payload: Payload) {
  await ensureContentAudioVariantIndex(payload)
  await dropContentTitleUniqueIndex(payload)
}

/** A MongoDB driver error with this numeric `code`. */
const hasCode = (error: unknown, code: number) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code

/** An index over exactly these fields, in any order. */
const onFields = (index: { key: Record<string, unknown> }, fields: string[]) => {
  const keys = Object.keys(index.key)
  return keys.length === fields.length && fields.every((field) => keys.includes(field))
}

/** Upgrade only the obsolete audio uniqueness constraint; retain files and every other index. */
export async function ensureContentAudioVariantIndex(payload: Payload) {
  const collection = must(payload.db.collections.contentAudio, 'the contentAudio model').collection
  // A fresh database has no collection yet (NamespaceNotFound, code 26): there
  // is no old index to upgrade, and Payload creates the new one with it.
  const indexes = await collection.indexes().catch((error: unknown) => {
    if (hasCode(error, 26)) return null
    throw error
  })
  if (!indexes) return
  // Install the replacement first, so an interrupted upgrade never removes uniqueness.
  if (!indexes.some((index) => index.unique && onFields(index, ['content', 'locale', 'variant']))) {
    await collection.createIndex({ content: 1, locale: 1, variant: 1 }, { unique: true })
  }
  for (const index of indexes) {
    if (index.unique && onFields(index, ['content', 'locale'])) {
      await collection.dropIndex(index.name!).catch((error: unknown) => {
        // Multiple app/test workers can observe the old index before the first removes it
        // (IndexNotFound, code 27).
        if (!hasCode(error, 27)) throw error
      })
    }
  }
}

/**
 * Content titles were unique across the platform, which told anyone the
 * titles of other authors' private contents (N83). They are unique per author
 * now (a validation of `Contents.title`), so the old unique index on
 * `title` (one per locale: `title.en`, …) goes.
 */
async function dropContentTitleUniqueIndex(payload: Payload) {
  const collection = must(payload.db.collections.contents, 'the contents model').collection
  const indexes = await collection.indexes().catch((error: unknown) => {
    if (hasCode(error, 26)) return null
    throw error
  })
  for (const index of indexes ?? []) {
    const keys = Object.keys(index.key)
    if (!index.unique || !keys.every((key) => key === 'title' || key.startsWith('title.'))) continue
    await collection.dropIndex(index.name!).catch((error: unknown) => {
      if (!hasCode(error, 27)) throw error
    })
  }
}
