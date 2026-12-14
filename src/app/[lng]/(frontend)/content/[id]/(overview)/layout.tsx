import type { ReactNode } from 'react'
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
  return children
}
