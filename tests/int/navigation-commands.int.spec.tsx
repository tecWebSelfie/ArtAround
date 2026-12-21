// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Museum } from '@/payload-types'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { ServiceNode } from '@/features/map-editor/museum-plugin/service-node'
import type { NavigationScope } from '@/features/tour-navigation/lib/tour-navigation'
import { useNavigationCommands } from '@/features/tour-navigation/lib/navigation-commands'

/**
 * The navigation commands follow the navigation state: a command that would
 * change nothing now (reopen the open stop, reselect the active destination
 * or reading option, a "Tell me more" angle at its last step) is left out, so the Spotlight, the overlay and the voice
 * assistant (same list) can't run it. The URL is the boundary: Next's
 * navigation hooks are faked with the state under test.
 */
const url = vi.hoisted(() => ({ pathname: '', search: '' }))
vi.mock('next/navigation', () => ({
  useParams: () => ({ lng: 'en' }),
  usePathname: () => url.pathname,
  useSearchParams: () => new URLSearchParams(url.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
afterEach(cleanup)

const base = '/en/museum/m1/navigation/tour/t1/0'
const scope: NavigationScope = {
  kind: 'tour',
  tour: { id: 't1', museum: 'm1', contents: ['c1', 'c2'] },
  step: 0,
}
const catalog = [
  { id: 'o1', name: 'Work one', contents: [{ id: 'c1', title: 'Stop one' }] },
  { id: 'o2', name: 'Work two', contents: [{ id: 'c2', title: 'Stop two' }] },
]
const services = [ServiceNode.parse({ service: 'bathrooms', placed: true })]
const exits = [ExitEntranceNode.parse({ direction: 'exit', placed: true })]

function idsAt(pathname: string, search = '', museum = {} as Museum) {
  Object.assign(url, { pathname, search })
  const { result } = renderHook(() =>
    useNavigationCommands({ museum, scope, catalog, services, exits }),
  )
  return result.current.commands.map(({ id }) => id)
}

describe('commands that follow the navigation state', () => {
  it('offers the next stop on the map, not while that stop is open', () => {
    expect(idsAt(base)).toContain('next-stop')
    expect(idsAt(`${base}/open`)).not.toContain('next-stop')
  })

  it('asks "what is this?" only on an open content', () => {
    expect(idsAt(base, 'at=o1')).not.toContain('what-is-this')
    expect(idsAt(`${base}/open`)).toContain('what-is-this')
    expect(idsAt(`${base}/object/o1`)).not.toContain('what-is-this')
  })

  it('leaves out the destination the route already leads to', () => {
    expect(idsAt(base)).toEqual(expect.arrayContaining(['service-type:bathrooms', 'exit:nearest']))
    expect(idsAt(base, 'service=bathrooms')).not.toContain('service-type:bathrooms')
    expect(idsAt(base, 'exit=nearest')).not.toContain('exit:nearest')
  })

  // "Are there obstacles?" runs `wheelchair`: on a step-free route that same
  // command turned it off, sending the visitor over the stairs.
  it('never offers to turn on the step-free route already followed', () => {
    const museum = { navMeshWheelchair: 'mesh' } as Partial<Museum> as Museum
    expect(idsAt(base, '', museum)).toContain('wheelchair')
    const onRoute = idsAt(base, 'mobility=wheelchair', museum)
    expect(onRoute).not.toContain('wheelchair')
    expect(onRoute).toContain('standard-route')
  })

  it('leaves out the reading option already shown and an exhausted angle', () => {
    const open = `${base}/open`
    expect(idsAt(open)).not.toContain('version:original')
    expect(idsAt(open, 'level=easy')).toEqual(
      expect.arrayContaining(['version:original', 'version:harder']),
    )
    expect(idsAt(open, 'level=easy')).not.toContain('version:simpler')
    expect(idsAt(open, 'more=more')).toContain('more:more')
    expect(idsAt(open, 'more=more&step=99')).not.toContain('more:more')
  })
})

/**
 * On a map with floors, each search result says which floor it is on, as
 * the visitor reads it (and the voice assistant hears it): "Service · Ground
 * floor". A one-floor map names none.
 */
describe('the floor of each result', () => {
  const floors = [
    { id: 'L0', name: null, ordinal: 0, baseY: 0 },
    { id: 'L1', name: 'Piano nobile', ordinal: 1, baseY: 4 },
  ]
  const placed = { objectId: 'o1', point: [0, 0] as [number, number], levelId: 'L1' }
  const downstairs = [{ ...services[0]!, levelId: 'L0' }]
  const upstairs = [{ ...exits[0]!, levelId: 'L1' }]

  function descriptions(roomFloors: typeof floors) {
    Object.assign(url, { pathname: base, search: '' })
    const { result } = renderHook(() =>
      useNavigationCommands({
        museum: {} as Museum,
        scope,
        catalog,
        services: downstairs,
        exits: upstairs,
        rooms: { floors: roomFloors, objects: [placed] },
      }),
    )
    const of = (id: string) => result.current.commands.find((command) => command.id === id)
    return {
      object: of('object:o1')?.description,
      content: of('content:c1')?.description,
      service: of(`service:${downstairs[0]!.id}`)?.description,
      exit: of(`exit:${upstairs[0]!.id}`)?.description,
      unplaced: of('object:o2')?.description,
    }
  }

  it('names the floor of every work, content, service and exit on a multi-floor map', () => {
    expect(descriptions(floors)).toEqual({
      object: 'Object · Piano nobile',
      content: 'Work one · Piano nobile',
      service: 'Service · Ground floor',
      exit: 'Exit · Piano nobile',
      unplaced: 'Object',
    })
  })

  it('names no floor on a one-floor map', () => {
    expect(descriptions(floors.slice(0, 1))).toEqual({
      object: 'Object',
      content: 'Work one',
      service: 'Service',
      exit: 'Exit',
      unplaced: 'Object',
    })
  })
})
