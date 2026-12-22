import { LoginForm } from '@/features/auth/components/LoginForm'
import { leaveIfSignedIn } from '@/features/auth/lib/session'
import { Suspense } from 'react'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('common')
  return { title: t('auth.signIn') }
}

/** Already signed-in visitors go on to `?next=`, else to their profile. */
export default async function LoginPage({ params, searchParams }: PageProps<'/[lng]/login'>) {
  const { lng } = await params
  await leaveIfSignedIn(lng, (await searchParams).next)
  return (
    // The form reads `?next=` (useSearchParams), which needs a Suspense boundary.
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
