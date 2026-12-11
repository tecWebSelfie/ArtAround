import { describe, expect, it, vi } from 'vitest'
import type { CollectionAfterChangeHook } from 'payload'
import { queueAutomaticModelGeneration } from '@/features/object-models/lib/automatic-model-generation'
import type { Object as MuseumObject } from '@/payload-types'

// The automatic 3D model is generated once, silently: when an object is
// created, or edited while it still has no model. Editing the text of an
// object that already has one must neither spend credits nor replace it.
function call({
  operation = 'update',
  doc,
  previousDoc,
  pending = [],
  context = {},
}: {
  operation?: 'create' | 'update'
  doc: Partial<MuseumObject>
  previousDoc?: Partial<MuseumObject>
  pending?: unknown[]
  context?: Record<string, unknown>
}) {
  const payload = {
    find: vi.fn().mockResolvedValue({ docs: pending, totalDocs: pending.length }),
    jobs: { queue: vi.fn().mockResolvedValue({ id: 'job' }) },
  }
  const run = queueAutomaticModelGeneration as CollectionAfterChangeHook<MuseumObject>
  const done = run({
    req: { payload } as never,
    doc: { id: 'object', name: 'Mona Lisa', ...doc } as MuseumObject,
    previousDoc: (previousDoc ?? {}) as MuseumObject,
    operation,
    context,
    collection: {} as never,
    data: {},
  })
  return Promise.resolve(done).then(() => payload)
}

const queued = (payload: Awaited<ReturnType<typeof call>>) =>
  payload.jobs.queue.mock.calls.filter(([args]) => args.workflow === 'generateObjectModel').length

describe('automatic model generation', () => {
  it('queues a generation when an object is created', async () => {
    expect(queued(await call({ operation: 'create', doc: { description: 'A portrait.' } }))).toBe(1)
  })

  it('does not regenerate an existing model when the text changes', async () => {
    const payload = await call({
      doc: { description: 'A portrait, fixed typo.', model: 'model' },
      previousDoc: { name: 'Mona Lisa', description: 'A portrit.', model: 'model' },
    })
    expect(queued(payload)).toBe(0)
  })

  it('generates for an object that still has no model once its text changes', async () => {
    const payload = await call({
      doc: { description: 'A portrait.' },
      previousDoc: { name: 'Mona Lisa' },
    })
    expect(queued(payload)).toBe(1)
  })

  it('does not queue a second generation while one is still pending', async () => {
    const payload = await call({
      doc: { description: 'A portrait.' },
      previousDoc: { name: 'Mona Lisa' },
      pending: [{ id: 'running-job' }],
    })
    expect(queued(payload)).toBe(0)
  })

  it('stays out of the interactive flow and of its own persistence', async () => {
    const payload = await call({
      operation: 'create',
      doc: {},
      context: { skipMintModelGeneration: true },
    })
    expect(queued(payload)).toBe(0)
  })
})
