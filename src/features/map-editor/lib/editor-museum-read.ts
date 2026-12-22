/**
 * What the map editor reads of a museum: the Pascal scene and the build key
 * its stored navmeshes come from, nothing else. The editor page prefetches
 * with these options on the server and `MapEditor` reads with them in the
 * browser under the same query key, so the hydrated result is reused: both
 * must ask for the same fields. Leaving out the rest keeps the news,
 * relationships and the two navmeshes out of the page's HTML.
 */
export const editorMuseumRead = {
  select: { map: true, navMeshSource: true },
  depth: 0,
} as const
