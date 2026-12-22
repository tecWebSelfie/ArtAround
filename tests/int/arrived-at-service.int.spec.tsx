// @vitest-environment jsdom
/**
 * Regression: "I'm here" at the toilets left the visitor at the work they had
 * come from, so the tour's directions started again there, floors away.
 */
import { renderHook } from '@testing-library/react'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { Mesh, BoxGeometry } from 'three'
import { expect, it, vi } from 'vitest'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { ServiceNode } from '@/features/map-editor/museum-plugin/service-node'
import { resolveMuseumRoute } from '@/features/tour-navigation/lib/museum-route'
import { useNavigationCommands } from '@/features/tour-navigation/lib/navigation-commands'
import type { Museum } from '@/payload-types'

vi.mock('@pascal-app/viewer', () => ({}))
vi.mock('@/features/tour-navigation/lib/navigation', () => ({
  // The visitor's point is where the marker stands.
  objectNavigationPoint: (_: unknown, object: Mesh) => object.position.toArray(),
  museumNavigationPath: () => null,
  museumRouteLength: () => 1,
}))
const url = vi.hoisted(() => ({ search: '' }))
vi.mock('next/navigation', () => ({
  useParams: () => ({ lng: 'en' }),
  usePathname: () => '/en/museum/m1/navigation',
  useSearchParams: () => new URLSearchParams(url.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

const toilets = ServiceNode.parse({ service: 'bathrooms', placed: true, position: [3, 0, 4] })
const exit = ExitEntranceNode.parse({ direction: 'exit', placed: true, position: [7, 0, 1] })

function arrive(search: string, reachedMarkerId: string | null) {
  url.search = search
  const { result } = renderHook(() =>
    useNavigationCommands({
      museum: {} as Museum,
      scope: { kind: 'free', museumId: 'm1' },
      catalog: [],
      services: [toilets],
      exits: [exit],
      reachedMarkerId,
    }),
  )
  const { href } = result.current.commands.find(({ id }) => id === 'arrived')!
  return Object.fromEntries(new URL(href, 'https://app.test').searchParams)
}

it('puts the visitor at the service or exit they reached', () => {
  expect(arrive('at=work&service=bathrooms', toilets.id)).toEqual({ at: toilets.id })
  expect(arrive('at=work&exit=nearest', exit.id)).toEqual({ at: exit.id })
  expect(arrive('at=work&to=other', null)).toEqual({ at: 'other' })
})

it.each([toilets, exit])('starts the next route from there ($type)', (marker) => {
  const mesh = new Mesh(new BoxGeometry())
  mesh.position.set(...marker.position)
  sceneRegistry.nodes.set(marker.id, mesh)
  useScene.setState({ nodes: { [marker.id]: marker } as never })
  const route = resolveMuseumRoute({} as never, { currentObjectId: marker.id })
  expect(route).toMatchObject({ confirmed: true, start: marker.position })
})
