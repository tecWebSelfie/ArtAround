import { Stack } from '@mantine/core'
import { Suspense } from 'react'
import { DiscoverSections } from '@/features/navigator/components/DiscoverSections'
import NavigatorHomePage from '@/features/navigator/components/NavigatorPage'
import { museumScope } from '@/features/museums/lib/museum-mode'
import { RailPlaceholder } from '@/features/navigator/components/RotatingRail'

/**
 * The navigator home. The ways in (search, start blocks, group form) are the
 * client `NavigatorHomePage`; the discover rails under them are read on the
 * server and streamed in, so the first screen paints without waiting on them.
 */
export default async function NavigatorHome({ params }: PageProps<'/[lng]/navigator'>) {
  // Museum mode is read once per request (the tabs layout asks for it too).
  const [{ lng }, scope] = await Promise.all([params, museumScope()])
  return (
    <NavigatorHomePage
      lng={lng}
      onlyMuseum={scope?.name}
      discover={
        // Two placeholders: the context rail and the rotating one.
        <Suspense
          fallback={
            <Stack gap="xl">
              <RailPlaceholder />
              <RailPlaceholder />
            </Stack>
          }
        >
          <DiscoverSections lng={lng} />
        </Suspense>
      }
    />
  )
}
