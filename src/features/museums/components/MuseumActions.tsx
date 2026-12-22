/**
 * What a signed-in person can do on a museum page (`MuseumPage.tsx`), behind
 * one button beside "Explore the map" so the visitor's page stays the
 * visitor's. Two jobs, never mixed: creating (any signed-in visitor: tours
 * and contents are user-generated) and managing the museum (its curators and
 * director). Same names as the tools of "Your museums" (`my-museums/page.tsx`,
 * hence the shared `user-page` keys). Metadata is edited in place (Info tab).
 */

import { ProgressLink } from '@/components/mantine/ProgressLink'
import { getT } from '@/i18n.server'
import { Group, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import {
  ChevronRight,
  Download,
  FilePlus,
  Map as MapIcon,
  Plus,
  QrCode,
  Route as RouteIcon,
  Settings2,
  Users,
} from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { MuseumActionsDrawer } from './MuseumActionsDrawer'
import type { MuseumEditing } from './MuseumPage'

export async function MuseumActions({
  museumId,
  museumName,
  editing,
}: {
  museumId: string
  museumName: string
  editing: MuseumEditing
}) {
  if (!editing.isSignedIn && !editing.canManageMap) return null
  const { t } = await getT('museum-page')
  const { t: tu } = await getT('user-page')
  const base = `/${editing.lng}`
  return (
    <MuseumActionsDrawer
      // Named by what this person finds inside.
      label={editing.canManageMap ? t('Manage') : t('Create')}
      icon={
        editing.canManageMap ? <Settings2 size={18} aria-hidden /> : <Plus size={18} aria-hidden />
      }
      title={museumName}
    >
      <Stack gap="lg">
        {editing.isSignedIn && (
          <ActionGroup title={t('Create')}>
            {/* The colors tours and contents wear everywhere (`LinkRow`). */}
            <ActionRow
              href={`${base}/tour/new?museum=${museumId}` as Route}
              icon={<RouteIcon size={20} aria-hidden />}
              color="grape"
              title={tu('New tour')}
              hint={t('Pick the stops and the order of the visit')}
            />
            {/* The museum goes along: it narrows the form's object picker. */}
            <ActionRow
              href={`${base}/content/new?museum=${museumId}` as Route}
              icon={<FilePlus size={20} aria-hidden />}
              color="teal"
              title={tu('New content')}
              hint={t('Tell the story of a work in this museum')}
            />
          </ActionGroup>
        )}
        {editing.canManageMap && (
          <ActionGroup title={t('Museum management')}>
            <ActionRow
              href={`${base}/museum/${museumId}/edit/mapeditor` as Route}
              icon={<MapIcon size={20} aria-hidden />}
              title={tu('Edit map')}
              hint={t('Place works, services and entrances')}
            />
            <ActionRow
              href={`${base}/museum/${museumId}/members` as Route}
              icon={<Users size={20} aria-hidden />}
              title={tu('Staff')}
              hint={t('Who works at the museum, and in which role')}
            />
            {/* A sheet of labels, one QR per object on the map, in the
                page's language. Scanned on site, each opens the app in this
                museum. */}
            <ActionRow
              download={`/api/qr-sheet?kind=museum-objects&id=${museumId}&lng=${editing.lng}`}
              icon={<QrCode size={20} aria-hidden />}
              title={tu('QR labels')}
              hint={t('A PDF to print, one code per work on the map')}
            />
          </ActionGroup>
        )}
      </Stack>
    </MuseumActionsDrawer>
  )
}

function ActionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" gap={4}>
      {/* h3: under the panel's title, an h2. */}
      <Title order={3} size="h6">
        {title}
      </Title>
      {children}
    </Stack>
  )
}

/**
 * One tool: its icon, its name and what it is for. The trailing mark says
 * what a tap does: open a page, or download a file (a plain link, `download`).
 */
function ActionRow({
  href,
  download,
  icon,
  color = 'gray',
  title,
  hint,
}: {
  icon: ReactNode
  color?: string
  title: string
  hint: string
} & ({ href: Route; download?: never } | { href?: never; download: string })) {
  const className =
    '-mx-2 block rounded-md px-2 py-2 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)'
  const Trailing = download ? Download : ChevronRight
  const row = (
    <Group gap="sm" wrap="nowrap">
      <ThemeIcon size={40} radius="md" variant="light" color={color} className="shrink-0">
        {icon}
      </ThemeIcon>
      <Stack gap={2} miw={0} className="flex-1">
        <Text fw={600} size="sm">
          {title}
        </Text>
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      </Stack>
      <Trailing size={18} className="shrink-0 text-(--mantine-color-dimmed)" aria-hidden />
    </Group>
  )
  return download ? (
    <a href={download} download className={className}>
      {row}
    </a>
  ) : (
    <ProgressLink href={href as Route} className={className}>
      {row}
    </ProgressLink>
  )
}
