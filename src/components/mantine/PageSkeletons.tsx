/**
 * Loading states of the slow dynamic pages, rendered by their `loading.tsx`.
 *
 * Why they exist: Next 16 prefetches a dynamic route only up to its loading
 * boundary, so with these a tap on a link commits at once to the page's
 * shape and the server fills it in. The global navigation bar
 * (NavigationProgressBar) then only shows when even this shell is slow (it
 * waits 200ms): one indicator at a time, never the bar beside a skeleton.
 *
 * Each skeleton mirrors its page's real frame (container, back button, panes,
 * cover height) so nothing jumps when the content arrives; no fake text
 * rhythm beyond a title and a few lines. `main` carries `aria-busy` and a
 * visually hidden label, so a screen reader hears that the page is loading.
 *
 * Hook-free on purpose: `loading.tsx` files are server components.
 */
import {
  Box,
  Container,
  Grid,
  GridCol,
  Group,
  Skeleton,
  Stack,
  VisuallyHidden,
} from '@mantine/core'
import { COVER_HEIGHT } from './detail-cover-height'
import { BACK_ROW_GAP } from '@/theme'

/** Title plus a short paragraph: the head of every detail page. */
function TextBlock() {
  return (
    <Stack gap="sm">
      <Skeleton h={28} w="70%" radius="sm" />
      <Group gap="xs">
        <Skeleton h={22} w={72} radius="xl" />
        <Skeleton h={22} w={88} radius="xl" />
      </Group>
      <Stack gap={8} mt="xs">
        <Skeleton h={12} radius="sm" />
        <Skeleton h={12} radius="sm" />
        <Skeleton h={12} w="85%" radius="sm" />
        <Skeleton h={12} w="60%" radius="sm" />
      </Stack>
    </Stack>
  )
}

/**
 * Object, content, tour and museum pages: back button, then one column on
 * phones (cover over the text) and two panes from md (cover 5/12, text 7/12)
 * in the shared 1140px container.
 */
export function DetailPageSkeleton({ label }: { label: string }) {
  return (
    <Container component="main" size="md" py="md" maw={{ md: 1140 }} aria-busy>
      <VisuallyHidden role="status">{label}</VisuallyHidden>
      {/* BackButton's slot: a `sm` subtle button. */}
      <Skeleton h={30} w={84} radius="sm" mb={BACK_ROW_GAP} />
      <Grid gap={{ base: 'lg', md: 48 }} align="flex-start">
        <GridCol span={{ base: 12, md: 5 }}>
          {/* The phone cover's height, then the desktop media pane's (capped
              to the viewport under the site header), both in Tailwind: a
              Mantine `h` would be inline and win over the md variant. */}
          <Skeleton
            radius="lg"
            style={{ '--cover-height': COVER_HEIGHT }}
            className="h-(--cover-height) from-md:h-[min(var(--site-pane-height),640px)]"
          />
        </GridCol>
        <GridCol span={{ base: 12, md: 7 }}>
          <TextBlock />
        </GridCol>
      </Grid>
    </Container>
  )
}

/**
 * Search pages and the marketplace: title, search field, then the results
 * grid (1 / 2 / 3 columns, as SearchResultsGrid) of 160px-cover cards.
 */
export function ResultsPageSkeleton({ label }: { label: string }) {
  return (
    <Container
      component="main"
      size="lg"
      px={{ base: 'md', sm: 'xl' }}
      mt="sm"
      pb="xl"
      className="w-full"
      aria-busy
    >
      <VisuallyHidden role="status">{label}</VisuallyHidden>
      <Stack gap="lg">
        <Skeleton h={32} w={220} radius="sm" />
        <Skeleton h={42} radius="md" />
        <Grid>
          {Array.from({ length: 6 }, (_, index) => (
            <GridCol key={index} span={{ base: 12, sm: 6, md: 4 }}>
              <Box className="overflow-hidden rounded-md border border-(--mantine-color-default-border)">
                <Skeleton h={160} radius={0} />
                <Stack gap={8} p="sm">
                  <Skeleton h={16} w="75%" radius="sm" />
                  <Skeleton h={12} radius="sm" />
                  <Skeleton h={12} w="55%" radius="sm" />
                </Stack>
              </Box>
            </GridCol>
          ))}
        </Grid>
      </Stack>
    </Container>
  )
}
