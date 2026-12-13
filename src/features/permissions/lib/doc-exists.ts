import type { CollectionSlug, PayloadRequest } from 'payload'

import { OBJECT_ID } from '@/features/museums/lib/museum-cookie'

/**
 * Whether `id` names an existing document, for ids a client sends in a text
 * or relationship input before they reach code that would otherwise throw a
 * bare 500 on them (a malformed id makes Mongo's cast throw) or store a
 * dangling reference. Ignores access: callers decide what the caller may see.
 */
export async function docExists(req: PayloadRequest, collection: CollectionSlug, id: unknown) {
  if (typeof id !== 'string' || !OBJECT_ID.test(id)) return false
  const { totalDocs } = await req.payload.count({
    collection,
    where: { id: { equals: id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}
