/**
 * Height of a detail page's cover on phones (DetailCover), shared with the
 * page skeletons (PageSkeletons) so the cover's slot doesn't jump when the
 * page replaces its loading state. A plain module: DetailCover is a client
 * component, whose non-component exports a server component can't read.
 */
export const COVER_HEIGHT = 'clamp(160px, 32svh, 360px)'
