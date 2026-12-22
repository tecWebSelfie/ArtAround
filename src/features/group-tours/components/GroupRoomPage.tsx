'use client'

/**
 * Client body of the group room page `/room/[code]` (Group tours,
 * docs/group-tours.md): join form for newcomers, waiting room with members,
 * share QR and host actions for people already in the group. Rendered by
 * `app/[lng]/(frontend)/room/[code]/page.tsx`, which does the server-side
 * lookups; membership itself lives in `GroupProvider` (localStorage).
 */

import { GroupMembers } from '@/features/group-tours/components/GroupMembers'
import { GroupNameForm } from '@/features/group-tours/components/GroupNameForm'
import { GroupRoomHostActions } from '@/features/group-tours/components/GroupRoomHostActions'
import {
  useGroup,
  useGroupElsewhere,
  useGroupSettings,
  useJoinGroup,
} from '@/features/group-tours/components/GroupProvider'
import { GroupRoom } from '@/features/group-tours/components/GroupRoom'
import { ShareGroup } from '@/features/group-tours/components/ShareGroup'
import { useGroupExit } from '@/features/group-tours/hooks/use-group-exit'
import { HOST_IDENTITY } from '@/features/group-tours/lib/group'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import {
  tourNavigationPath,
  withNavigationPosition,
} from '@/features/tour-navigation/lib/tour-navigation'
import { ReadingProfile } from '@/features/group-tours/components/ReadingProfile'
import { readerFor, setReadingProfile } from '@/features/plan-visit/lib/reading-profile'
import { useConnectionState, useRemoteParticipant } from '@livekit/components-react'
import {
  Alert,
  AspectRatio,
  Box,
  Button,
  Center,
  Container,
  Divider,
  Group,
  Image,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { useMounted } from '@mantine/hooks'
import { ConnectionState } from 'livekit-client'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { JoinGroupForm } from '@/features/group-tours/components/JoinGroupForm'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTransition } from 'react'
import { useTranslation } from 'react-i18next'

type RoomTour = {
  id: string
  /** The tour's museum: its map URL is `/museum/{museumId}/navigation/tour/{id}/…`. */
  museumId: string
  title: string
  thumbnail: { url: string; alt: string } | null
  childrenAges?: number[]
  /** Server-verified for this visitor; the host uses it to release the group. */
  canStart: boolean
}

/**
 * Join form, then waiting room, for one group code (see page.tsx).
 * Waits for mount: whether this device is already in the group is in
 * localStorage, and showing the join form first would flash for members.
 */
export function GroupRoomPage({
  code,
  hostName,
  groupName = '',
  showResults,
  tour,
  unavailable = false,
}: {
  code: string
  hostName: string
  /** The name the host chose for the group; '' when it has a random code. */
  groupName?: string
  /** The host chose to see everyone's quiz score; guests are told before joining. */
  showResults: boolean
  tour: RoomTour | null
  /** The group service didn't answer: whether the group is open is unknown. */
  unavailable?: boolean
}) {
  const mounted = useMounted()
  const group = useGroup()

  if (!mounted) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    )
  }
  // No tour: the group has ended. Already a member: the waiting room.
  // Otherwise: the invitation to join.
  let body = unavailable ? <GroupUnavailable /> : <GroupEnded />
  if (tour) {
    body =
      group?.membership.code === code ? (
        // LiveKit's hooks need the room, which GroupProvider creates lazily.
        <GroupRoom
          fallback={
            <Center py="xl">
              <Loader />
            </Center>
          }
        >
          <WaitingRoom code={code} groupName={groupName} tour={tour} />
        </GroupRoom>
      ) : (
        <JoinGroup code={code} hostName={hostName} showResults={showResults} tour={tour} />
      )
  }
  return (
    <Container component="main" size="xs" py="xl">
      {body}
    </Container>
  )
}

function TourHeading({ tour }: { tour: RoomTour }) {
  return (
    <Group wrap="nowrap" gap="md">
      <AspectRatio ratio={1} w={64} style={{ flexShrink: 0 }}>
        <Image
          src={tour.thumbnail?.url}
          fallbackSrc={PLACEHOLDER_IMAGE}
          alt={tour.thumbnail?.alt ?? ''}
          radius="md"
        />
      </AspectRatio>
      <Title order={1} size="h2">
        {tour.title}
      </Title>
    </Group>
  )
}

function JoinGroup({
  code,
  hostName,
  showResults,
  tour,
}: {
  code: string
  hostName: string
  showResults: boolean
  tour: RoomTour
}) {
  const { t } = useTranslation('group')
  const join = useJoinGroup()
  const current = useGroup()
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const ages = tour.childrenAges ?? []
  const age = search.get('age')
  const reader = readerFor(age, ages)

  return (
    <Stack gap="lg">
      <TourHeading tour={tour} />
      <Text>{t('{{name}} invited you to visit this tour together.', { name: hostName })}</Text>
      {showResults && (
        <Text size="sm" c="dimmed">
          {t('{{name}} will see your score if the tour ends with a quiz.', { name: hostName })}
        </Text>
      )}
      {current && (
        <Alert color="orange" variant="light">
          {t('Joining this group makes you leave your current one.')}
        </Alert>
      )}
      <GroupNameForm
        submitLabel={t('Join the group')}
        onSubmit={(name) => join({ code, tourId: tour.id, name, role: 'guest' })}
      >
        <ReadingProfile
          ages={ages}
          value={reader}
          onChange={(value) => {
            const query = new URLSearchParams(search)
            setReadingProfile(query, value)
            router.replace(`${pathname}${query.size ? `?${query}` : ''}` as Route, {
              scroll: false,
            })
          }}
        />
      </GroupNameForm>
    </Stack>
  )
}

/** The live connection state of the room: members once connected, else why not. */
function GroupConnection({
  connection,
  elsewhere,
}: {
  connection: ConnectionState
  elsewhere: boolean
}) {
  const { t } = useTranslation('group')
  if (connection === ConnectionState.Connected) return <GroupMembers />
  if (elsewhere) {
    return (
      <Text size="sm" c="dimmed">
        {t('The group is open in another tab')}
      </Text>
    )
  }
  return (
    <Group gap="xs" c="dimmed">
      <Loader size="xs" />
      <Text size="sm">{t('Connecting to the group')}</Text>
    </Group>
  )
}

/**
 * Before the start: the code, who has arrived, and for the host the ways to
 * invite and the start button. Guests see who they are waiting for; once the
 * host starts, GroupProvider moves them into the tour.
 */
function WaitingRoom({
  code,
  groupName,
  tour,
}: {
  code: string
  groupName: string
  tour: RoomTour
}) {
  const { t } = useTranslation('group')
  const group = useGroup()
  const router = useRouter()
  const { lng } = useParams<{ lng: string }>()
  const connection = useConnectionState()
  const elsewhere = useGroupElsewhere()
  const search = useSearchParams()
  const { hostName } = useGroupSettings()
  const hostHere = Boolean(useRemoteParticipant(HOST_IDENTITY))
  const { confirmLeave, confirmEnd } = useGroupExit()
  if (!group) return null
  const isHost = group.membership.role === 'host'

  return (
    <Stack gap="lg">
      <TourHeading tour={tour} />
      <Stack gap={4} align="center">
        <Text size="sm" c="dimmed">
          {groupName ? t('Group name') : t('Group code')}
        </Text>
        {groupName ? (
          // A chosen name is said and typed as words, exactly as the host wrote it.
          <Text fz={32} fw={700} lh={1.15} ta="center" style={{ overflowWrap: 'anywhere' }}>
            {groupName}
          </Text>
        ) : (
          // Monospace: the code is read aloud and copied letter by letter.
          <Text ff="monospace" fz={40} fw={700} lh={1} style={{ letterSpacing: '0.12em' }}>
            {code}
          </Text>
        )}
      </Stack>
      {isHost && <ShareGroup code={code} />}
      <Divider />
      <GroupConnection connection={connection} elsewhere={elsewhere} />
      <Divider />
      {isHost ? (
        <GroupRoomHostActions
          tourId={tour.id}
          canStart={tour.canStart}
          started={Boolean(group.membership.started)}
          onStart={() => {
            group.start()
            // Keep this reader's age/accessibility choices when leaving the room.
            router.push(
              withNavigationPosition(
                tourNavigationPath(lng, tour.museumId, tour.id, 0),
                search.toString(),
              ),
            )
          }}
          onEnd={confirmEnd}
        />
      ) : (
        <Stack gap="xs" align="center">
          <Group gap="xs" wrap="nowrap" role="status">
            <Loader size="xs" type="dots" />
            <Text size="sm">
              {hostHere
                ? t('Waiting for {{name}} to start the tour', { name: hostName })
                : t('{{name}} is not connected right now', { name: hostName })}
            </Text>
          </Group>
          <Button variant="subtle" color="gray" onClick={confirmLeave}>
            {t('Leave the group')}
          </Button>
        </Stack>
      )}
    </Stack>
  )
}

/**
 * The group service is away for a moment. The group may well be open, so the
 * guest isn't told it ended (and to ask for another code): they try again.
 */
function GroupUnavailable() {
  const { t } = useTranslation('group')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <Stack gap="lg" align="center" ta="center">
      <Title order={1} size="h2">
        {t('The group could not be opened. Try again in a minute.')}
      </Title>
      <Button loading={pending} onClick={() => startTransition(() => router.refresh())}>
        {t('Try again')}
      </Button>
    </Stack>
  )
}

/**
 * An ended (or mistyped) code. Not a dead end: the visitor can type the new
 * code the host gives out right here, the same form as on the navigator, or
 * go back and explore on their own.
 */
function GroupEnded() {
  const { t } = useTranslation('group')
  const { lng } = useParams<{ lng: string }>()
  return (
    <Stack gap="lg" align="center" ta="center">
      <Stack gap="xs" align="center">
        <Title order={1} size="h2">
          {t('This group has ended')}
        </Title>
        <Text c="dimmed">{t('Ask for a new code, or visit the tour on your own.')}</Text>
      </Stack>
      {/* The form fills its slot; 24rem keeps it a field's width, and its
          label and hint read left-aligned like any field. */}
      <Box w="100%" maw="24rem" ta="start">
        <JoinGroupForm />
      </Box>
      <Button component={ProgressLink} href={`/${lng}/navigator` as Route} variant="subtle">
        {t('Back to the navigator')}
      </Button>
    </Stack>
  )
}
