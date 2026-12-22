import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { keepRouteFigures } from '@/hooks/keepRouteFigures'

/**
 * A tour's route figures (visit time, walking metres, step-free badge) belong
 * to its list of stops. Regressions:
 * - a tour cut from 11 stops to 3 still said "about 70 min, 157 m on foot";
 * - a visitor's copy of a step-free tour lost the badge, so it no longer
 *   opened on the wheelchair route and led over the stairs.
 */
const original = {
  id: 't1',
  contents: ['a', 'b', 'c'],
  durationMinutes: 70,
  distanceMeters: 157,
  wheelchairAccessible: true,
}

const run = (operation: 'create' | 'update', data: object, originalDoc: object = {}) =>
  keepRouteFigures({
    data,
    originalDoc,
    operation,
    req: { user: { id: 'u1' }, payload: { findByID: async () => original } },
  } as never) as Promise<Record<string, unknown>>

describe('when the stops of a tour change', () => {
  it('drops the time and the metres of the previous stops', async () => {
    const saved = await run('update', { contents: ['a', 'b'] }, original)
    expect(saved).toMatchObject({ durationMinutes: null, distanceMeters: null })
  })

  it('keeps the time, not the metres, when they are only reordered', async () => {
    const saved = await run('update', { contents: ['c', 'a', 'b'] }, original)
    expect(saved.durationMinutes).toBeUndefined()
    expect(saved.distanceMeters).toBeNull()
  })

  it('keeps new figures saved together with the new stops', async () => {
    const data = { contents: ['a', 'b'], durationMinutes: 40, distanceMeters: 157 }
    expect(await run('update', data, original)).toMatchObject({
      durationMinutes: 40,
      distanceMeters: null,
    })
  })

  // Regression: the badge stayed on a tour given a work up a staircase.
  it('drops the step-free badge with a stop it was not measured on', async () => {
    const added = { contents: ['a', 'b', 'c', 'new'], wheelchairAccessible: true }
    expect((await run('update', added, original)).wheelchairAccessible).toBe(false)
    const fewer = await run('update', { contents: ['a', 'c'] }, original)
    expect(fewer.wheelchairAccessible).toBeUndefined()
  })

  it('touches nothing when the stops are the same', async () => {
    const data = { title: 'New title', contents: ['a', 'b', 'c'] }
    expect(await run('update', { ...data }, original)).toEqual(data)
  })
})

describe('a visitor’s copy of a tour', () => {
  it('stays step-free while it only drops stops', async () => {
    const saved = await run('create', { visitCopyOf: 't1', contents: ['a', 'c'] })
    expect(saved.wheelchairAccessible).toBe(true)
    expect(saved.durationMinutes).toBeUndefined()
  })

  it('makes no promise about a stop the original does not have', async () => {
    const saved = await run('create', { visitCopyOf: 't1', contents: ['a', 'new'] })
    expect(saved.wheelchairAccessible).toBeUndefined()
  })

  it('has the original’s figures when it keeps the whole route', async () => {
    const saved = await run('create', { visitCopyOf: 't1', contents: ['a', 'b', 'c'] })
    expect(saved).toMatchObject({ durationMinutes: 70, distanceMeters: 157 })
  })
})
