import { ScrollToTopOnArrival } from '@/features/shell/components/ScrollToTopOnArrival'
import { readableOr404 } from '@/features/permissions/lib/readable-or-404'

export default async function MuseumIdLayout({
  children,
  object,
  params,
}: LayoutProps<'/[lng]/museum/[id]'>) {
  // 404 before the page's loading state streams (src/features/permissions/lib/readable-or-404.ts).
  await readableOr404('museums', (await params).id)
  // Arriving by a link starts the page at its top; opening a work in the
  // `@object` modal keeps this layout mounted, so the page stays where it was.
  return (
    <>
      <ScrollToTopOnArrival />
      {children}
      {object}
    </>
  )
}
