// @vitest-environment jsdom
// Regression from the PR #60 review: a build that failed for good (the
// worker out of memory twice) left the editor saying the routes "will update
// on their own", but the editor sent the triangles only when their build key
// changed, so no later save queued the build again. Once the wait turns slow
// the notifier tells the editor (`onSlow`), which sends the triangles with its
// next save, and says that the next save tries again.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/payload-sdk', () => ({
  payloadSdk: { findByID: vi.fn(async () => ({ navMeshSource: 'old-build' })) },
}))
const update = vi.fn()
vi.mock('@mantine/notifications', () => ({
  notifications: { show: vi.fn(), update: (n: unknown) => update(n) },
}))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the navmesh build notifier', () => {
  it('asks for the triangles again once a build is slow', async () => {
    vi.useFakeTimers()
    const { NavMeshBuildNotifier } = await import(
      '@/features/map-editor/components/NavMeshBuildNotifier'
    )
    const onSlow = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NavMeshBuildNotifier museumId="m1" awaitedGeometry="new-build" onSlow={onSlow} />
      </QueryClientProvider>,
    )
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(onSlow).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(3 * 60_000))
    expect(onSlow).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'Your next save tries again: you can keep editing.' }),
    )
  })
})
