import { SignupForm } from '@/features/auth/components/SignupForm'
import { leaveIfSignedIn } from '@/features/auth/lib/session'
import { Suspense } from 'react'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('common')
  return { title: t('auth.signUp') }
}

/** Already signed-in visitors go on to `?next=`, else to their profile. */
export default async function SignupPage({ params, searchParams }: PageProps<'/[lng]/signup'>) {
  const { lng } = await params
  await leaveIfSignedIn(lng, (await searchParams).next)
  return (
    // The form reads `?next=` (useSearchParams), which needs a Suspense boundary.
    <Suspense>
      <SignupForm />
    </Suspense>
  )
}
