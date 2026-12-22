import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { mockBody } from '@/mocks/content.mock'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the stars after a quiz said "Rating saved", but no tour or
 * content ever showed a rating. payload-lfrs stores each one as `pending`, and
 * counts only the approved ones, which nobody approves (moderation is on only
 * to work around a plugin bug). Real MongoDB, with the plugin's own hooks.
 */
vi.mock('server-only', () => ({}))

const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let userId: string
let contentId: string
let reviewId: string | undefined

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const user = await payload.create({
    collection: 'users',
    data: {
      email: `rater-${suffix}@example.com`,
      password: 'test-password-1',
      username: `rater_${suffix}`,
      name: { firstName: 'Rater', lastName: 'Spec', fullName: '' },
    },
  })
  userId = user.id
  const content = await payload.create({
    collection: 'contents',
    data: {
      title: `Rated ${suffix}`,
      difficulty: 'easy',
      body: mockBody('x'),
      author: user.id,
    } as never,
    context: { skipContentAudio: true },
  })
  contentId = content.id
}, 60_000)

afterAll(async () => {
  if (reviewId) await payload.delete({ collection: 'lfrs-reviews', id: reviewId })
  if (contentId) await payload.delete({ collection: 'contents', id: contentId })
  if (userId) await payload.delete({ collection: 'users', id: userId })
})

const figures = async () =>
  (await payload.findByID({ collection: 'contents', id: contentId, depth: 0 })).lfrs

it('counts a visitor’s stars at once, and again when they change', async () => {
  // As `POST /api/lfrs/review` writes them while moderation is on.
  const review = await payload.create({
    collection: 'lfrs-reviews',
    data: {
      user: userId,
      targetCollection: 'contents',
      targetDoc: contentId,
      score: 5,
      status: 'pending',
    },
  })
  reviewId = review.id
  expect(await figures()).toMatchObject({ ratingsCount: 1, ratingsAverage: 5 })

  await payload.update({
    collection: 'lfrs-reviews',
    id: review.id,
    data: { score: 3, status: 'pending' },
  })
  expect(await figures()).toMatchObject({ ratingsCount: 1, ratingsAverage: 3 })
})

it('lets a super admin still take a rating out of the count', async () => {
  await payload.update({
    collection: 'lfrs-reviews',
    id: reviewId!,
    data: { status: 'rejected' },
  })
  expect(await figures()).toMatchObject({ ratingsCount: 0, ratingsAverage: 0 })
})
