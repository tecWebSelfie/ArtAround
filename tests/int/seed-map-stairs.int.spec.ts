import { describe, expect, it } from 'vitest'
import { stairEnds } from '@/features/tour-navigation/lib/floor-connections'
import { createBorgheseMap } from '../../scripts/museum-maps/borghese'
import { createDucaleMap } from '../../scripts/museum-maps/ducale'
import { createGalileoMap } from '../../scripts/museum-maps/galileo'
import { createMannMap } from '../../scripts/museum-maps/mann'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'
import { createNovecentoMap } from '../../scripts/museum-maps/novecento'
import { createPinacotecaMap } from '../../scripts/museum-maps/pinacoteca'

/**
 * Every stair of the seed maps must fit its floor plan: the flight and the
 * clear landing at each end (from the foot to the head `stairEnds` gives the
 * navmesh) cross no wall of the floor it leaves nor of the floor it reaches.
 * Regression: the 7.2 m flights placed at z = 1 in 8 m deep rooms ran their
 * top steps into the corridor wall at z = 8.
 */
type Point = [number, number]
type Node = {
  type?: string
  id: string
  parentId?: string | null
  start?: Point
  end?: Point
  width?: number
  position?: [number, number, number]
}

const maps = {
  borghese: createBorgheseMap,
  ducale: createDucaleMap,
  galileo: createGalileoMap,
  mann: createMannMap,
  marrc: createMarrcMap,
  novecento: createNovecentoMap,
  pinacoteca: createPinacotecaMap,
}

/** Whether segments ab and cd cross (touching ends count). */
function crosses([a, b]: [Point, Point], [c, d]: [Point, Point]) {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0
}

describe('the seed maps’ stairs', () => {
  for (const [museum, create] of Object.entries(maps)) {
    it(`fit the floor plan of ${museum}`, () => {
      const nodes = create().map.nodes as unknown as Record<string, Node>
      const walls = Object.values(nodes).filter((node) => node.type === 'wall')
      const stairs = Object.values(nodes).filter((node) => node.type === 'stair')
      const clashes = stairEnds(nodes as never).flatMap(({ foot, head }) => {
        const [fx, , fz] = foot.position
        const [hx, , hz] = head.position
        // The stair whose foot this is (it starts 0.5 m before the flight),
        // for its width and name.
        const stair = stairs.find(
          (node) =>
            node.parentId === foot.levelId &&
            Math.hypot(node.position![0] - fx, node.position![2] - fz) < 0.6,
        )
        const half = (stair?.width ?? 1.4) / 2
        const length = Math.hypot(hx - fx, hz - fz)
        const [ux, uz] = [(hx - fx) / length, (hz - fz) / length]
        // The flight's centre line and both sides, foot to head.
        const lines = [0, half, -half].map((o): [Point, Point] => [
          [fx - uz * o, fz + ux * o],
          [hx - uz * o, hz + ux * o],
        ])
        return walls
          .filter((wall) => wall.parentId === foot.levelId || wall.parentId === head.levelId)
          .filter((wall) => lines.some((line) => crosses(line, [wall.start!, wall.end!])))
          .map((wall) => `${stair?.id} × ${wall.id}`)
      })
      expect(clashes).toEqual([])
    })
  }
})
