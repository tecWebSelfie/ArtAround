'use client'

import { HOST_IDENTITY } from '@/features/group-tours/lib/group'
import {
  useConnectionState,
  useParticipants,
  useRemoteParticipant,
} from '@livekit/components-react'
import { Button, Divider, Loader, Modal, Stack, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { ConnectionState } from 'livekit-client'
import { UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GroupMembers, MEMBERSHIP_EVENTS } from './GroupMembers'
import { GroupRequests } from './GroupRequests'
import { useGroup, useGroupSettings } from './GroupProvider'
import { GroupRoom } from './GroupRoom'
import { ShareGroup } from './ShareGroup'
import { useGroupExit } from '../hooks/use-group-exit'

/**
 * The LiveKit-backed half of GroupBadge (see GroupBadge.tsx), loaded only for
 * a device in a group: the pill with the number of people, which opens the
 * group panel (who is here; for the host, what each guest asked for, inviting
 * and ending; for guests, leaving, and a note that the host sees their
 * requests). Turns orange for guests while the host's device is away.
 */
export default function GroupBadgePanel() {
  return (
    <GroupRoom>
      <GroupBadgeButton />
    </GroupRoom>
  )
}

function GroupBadgeButton() {
  const { t } = useTranslation('group')
  const group = useGroup()
  const [opened, panel] = useDisclosure(false)
  // Only the head count is shown: skip re-renders on attribute changes (the
  // host's `path` moves with every step).
  const participants = useParticipants({ updateOnlyOn: MEMBERSHIP_EVENTS })
  const connection = useConnectionState()
  const { hostName } = useGroupSettings()
  const hostAway = !useRemoteParticipant(HOST_IDENTITY)
  const { confirmLeave, confirmEnd } = useGroupExit()
  if (!group) return null
  const isHost = group.membership.role === 'host'
  const connected = connection === ConnectionState.Connected
  const warn = !isHost && connected && hostAway

  return (
    <>
      <Button
        size="compact-sm"
        radius="xl"
        variant="light"
        // Orange warns; otherwise the primary color (the museum's, if locked to one).
        color={warn ? 'orange' : undefined}
        leftSection={connected ? <UsersRound size={14} /> : <Loader size={12} />}
        onClick={panel.open}
        aria-label={t('Your group, {{count}} people', { count: participants.length })}
      >
        {participants.length}
      </Button>
      <Modal opened={opened} onClose={panel.close} title={t('Your group')} centered>
        <Stack gap="md">
          {warn && (
            <Text
              size="sm"
              c="light-dark(var(--mantine-color-orange-8), var(--mantine-color-orange-4))"
              role="status"
            >
              {t('{{name}} is not connected right now', { name: hostName })}
            </Text>
          )}
          <GroupMembers />
          {isHost && <GroupRequests />}
          {!isHost && (
            <Text size="xs" c="dimmed">
              {t('{{name}} sees what you ask for: more about a work, or another wording', {
                name: hostName || t('The host'),
              })}
            </Text>
          )}
          {isHost && <ShareGroup code={group.membership.code} />}
          <Divider />
          {isHost ? (
            <Button variant="subtle" color="red" onClick={confirmEnd}>
              {t('End the group tour')}
            </Button>
          ) : (
            <Button variant="subtle" color="gray" onClick={confirmLeave}>
              {t('Leave the group')}
            </Button>
          )}
        </Stack>
      </Modal>
    </>
  )
}
