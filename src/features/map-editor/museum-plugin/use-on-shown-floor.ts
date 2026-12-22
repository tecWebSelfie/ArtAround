import { useScene } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { levelOf, onLevel } from '@/features/map/lib/levels'

/**
 * Whether a marker stands on the floor the visitors' 3D map shows (its
 * `ShownLevel` selects that level and hides the ones above). A marker's icon
 * is a DOM label, which ignores hidden levels and the slabs in between: the
 * toilets downstairs would float over the floor shown, as if they were there.
 * Always true in the editor and on a one-floor map, which show every level.
 */
export function useOnShownFloor(nodeId: string) {
  const shownId = useViewer((state) =>
    state.hideLevelsAboveSelection ? state.selection.levelId : null,
  )
  return useScene((state) => onLevel(shownId)(levelOf(state.nodes, nodeId)))
}
