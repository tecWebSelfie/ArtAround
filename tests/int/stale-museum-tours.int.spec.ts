import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { unsetStaleJoinValues } from '../../scripts/seed-legacy-data'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: museums saved when `tours` was a stored relationship still hold
 * that array in MongoDB. `tours` is a join now, and any update of such a
 * museum threw in Payload's afterRead ("Cannot set properties of undefined
 * (setting '0')"), which stopped the boot's seed at its first museum write
 * (found on the local database while seeding the catalog). The seed now
 * drops the stored values of every join field first (`unsetStaleJoinValues`).
 * Real MongoDB through the Local API, since the failure is in Payload's read.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
let museumId: string | undefined

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
}, 60_000)

afterAll(async () => {
  if (museumId) {
    await payload
      .delete({ collection: 'museums', id: museumId, overrideAccess: true })
      .catch(() => undefined)
  }
})

describe('a museum with a stored legacy `tours` array', () => {
  it('can be updated by the seed once the stale join values are dropped', async () => {
    const museum = await payload.create({
      collection: 'museums',
      locale: 'en',
      overrideAccess: true,
      data: {
        name: `Stale tours ${suffix}`,
        accessibility: { isAccessible: false },
        shortDescription: 'Stale join spec',
        ticketInfo: { label: 'free' },
        location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
      },
    })
    museumId = String(museum.id)
    // What an older schema left in the document: a stored array of tour ids.
    // Through the native driver: Mongoose drops paths its schema lacks.
    const raw = payload.db.collections.museums!.collection
    const { Types } = payload.db.collections.museums!.base
    const _id = new Types.ObjectId(museumId)
    await raw.updateOne({ _id }, { $set: { tours: [new Types.ObjectId()] } })

    await unsetStaleJoinValues(payload)

    const updated = await payload.update({
      collection: 'museums',
      id: museumId,
      depth: 0,
      overrideAccess: true,
      data: { shortDescription: 'Updated after the cleanup' },
    })
    expect(updated.shortDescription).toBe('Updated after the cleanup')
    expect(await raw.countDocuments({ _id, tours: { $exists: true } })).toBe(0)
  })
})
