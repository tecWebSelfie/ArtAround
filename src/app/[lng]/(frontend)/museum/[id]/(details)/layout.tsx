import { readableOr404 } from '@/features/permissions/lib/readable-or-404'

export default async function MuseumIdLayout({
  children,
  object,
  params,
}: LayoutProps<'/[lng]/museum/[id]'>) {
  // 404 before the page's loading state streams (src/features/permissions/lib/readable-or-404.ts).
  await readableOr404('museums', (await params).id)
  return (
    <>
      {children}
      {object}
    </>
  )
}
