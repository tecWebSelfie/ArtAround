import type { Route } from 'next'
import { BackButton } from '@/features/shell/components/BackButton'
import { MuseumCreateForm } from '@/features/museums/components/MuseumCreateForm'
import { requireUser } from '@/features/auth/lib/session'
import { Container } from '@mantine/core'
import { notFound } from 'next/navigation'

/**
 * A super admin opens a museum here and becomes its director (then appoints
 * staff). Nobody else may create one (`Museums` access, N15): for them the
 * page does not exist.
 */
export default async function NewMuseumPage({ params }: PageProps<'/[lng]/museum/new'>) {
  const { lng } = await params
  const user = await requireUser(lng, `/${lng}/museum/new`)
  if (!user.isSuperAdmin) notFound()
  // Up a level: back where the visitor came from, else the navigator.
  // Cancel leaves for the same place.
  const upHref = `/${lng}/navigator` as Route
  return (
    <Container component="main" size="md" py="md">
      <BackButton href={upHref} />
      <MuseumCreateForm cancelHref={upHref} />
    </Container>
  )
}
