import type { ReactNode } from 'react'
import { ScrollToTopOnArrival } from '@/features/shell/components/ScrollToTopOnArrival'
import { readableOr404 } from '@/features/permissions/lib/readable-or-404'

/**
 * Answers 404 before the loading state streams (src/features/permissions/lib/readable-or-404.ts
 * explains why the page's own `notFound()` comes too late here).
 */
export default async function Layout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ id: string }>
}) {
  await readableOr404('contents', (await params).id)
  // Arriving by a link starts the page at its top (ScrollToTopOnArrival).
  return (
    <>
      <ScrollToTopOnArrival />
      {children}
    </>
  )
}
