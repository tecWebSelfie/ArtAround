/**
 * Ratings plugin: makes the stars a visitor gives a tour or a content count at
 * once. Registered right after `payloadLFRs` in `payload.config.ts`, whose
 * reviews collection it extends.
 */

import type { CollectionBeforeChangeHook, Plugin } from 'payload'

/**
 * payload-lfrs saves every review as `pending` and counts only the approved
 * ones. We keep its moderation on just for the `status` field its indexes need
 * (see `reviewModeration` in `payload.config.ts`), so nobody ever approved a
 * rating: it read "Rating saved" and the tour's average stayed empty.
 *
 * Stars alone hold nothing to moderate and are approved as they are saved. A
 * review with a text, should we ever enable them, still waits for approval, and
 * `rejected` (a super admin's choice) is kept.
 */
const approveStars: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const text = { ...originalDoc, ...data }
  if (data.status === 'pending' && !text.body && !text.title) data.status = 'approved'
  return data
}

export const countRatingsPlugin: Plugin = (config) => ({
  ...config,
  collections: config.collections?.map((collection) =>
    collection.slug === 'lfrs-reviews'
      ? {
          ...collection,
          hooks: {
            ...collection.hooks,
            // After the plugin's own hooks, which drop the texts of collections
            // that take only ratings.
            beforeChange: [...(collection.hooks?.beforeChange ?? []), approveStars],
          },
        }
      : collection,
  ),
})
