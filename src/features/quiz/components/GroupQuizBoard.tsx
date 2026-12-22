'use client'

/**
 * Quiz: the host's live board of a group quiz (progress, "End the quiz",
 * scores), and `QuizPageContent`, which picks board or normal quiz for the
 * `tour/[id]/quiz` page. Guest side: `lib/group-quiz.ts`. Guide: docs/tour-quiz.md, docs/group-tours.md.
 */

import { RIGHT_TEXT_COLOR } from '@/theme'
import { ActionFooter } from '@/components/mantine/ActionFooter'
import { useGroup, useGroupSettings } from '@/features/group-tours/components/GroupProvider'
import { GroupRoom } from '@/features/group-tours/components/GroupRoom'
import { useHostInbox } from '@/features/group-tours/lib/host-inbox'
import { isQuizHandedIn, readQuizAnswered } from '@/features/group-tours/lib/group'
import { useGroupExit } from '@/features/group-tours/hooks/use-group-exit'
import type { QuizQuestionView } from '@/features/quiz/lib/quiz-core'
import { tourQuizResultPath } from '@/features/tour-navigation/lib/tour-navigation'
import { useRemoteParticipants, useRoomContext } from '@livekit/components-react'
import {
  Anchor,
  AppShellMain,
  Avatar,
  Button,
  Container,
  Group,
  Progress,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { RoomEvent } from 'livekit-client'
import { Check } from 'lucide-react'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { groupQuizScores, type GroupQuizScore } from '../actions'
import { TourQuiz, type QuizTourSummary } from './TourQuiz'

/**
 * The quiz page in a group: the host doesn't take the quiz but watches the
 * guests take it, ends it when ready, and sees everyone's score. Guests and
 * solo visitors get the normal quiz.
 */
export function QuizPageContent(props: {
  tour: QuizTourSummary
  questions: QuizQuestionView[]
  from: number
}) {
  const group = useGroup()
  const hosting = group?.membership.role === 'host' && group.membership.tourId === props.tour.id
  return hosting ? (
    // LiveKit's hooks need the room, which GroupProvider creates lazily.
    <GroupRoom>
      <GroupQuizBoard tour={props.tour} questionCount={props.questions.length} />
    </GroupRoom>
  ) : (
    <TourQuiz {...props} />
  )
}

/**
 * Host's board. Live from each guest's LiveKit attributes (see group-quiz.ts):
 * answered count while taking it, "done" once handed in; the result token
 * arrives in the host's inbox (`host-inbox.ts`), sent to the host alone. "End the quiz"
 * sets the host's `quiz` attribute to 'ended', which makes every guest hand
 * in what they have; the scores are then read with the tokens.
 *
 * Scores appear only if the host chose "See everyone's quiz results" when
 * opening the group; otherwise guests never share their token and the board
 * only says who has finished.
 */
function GroupQuizBoard({ tour, questionCount }: { tour: QuizTourSummary; questionCount: number }) {
  const { t } = useTranslation('group')
  const { lng } = useParams<{ lng: string }>()
  const { confirmEnd } = useGroupExit()
  const connected = useRemoteParticipants({
    updateOnlyOn: [
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.ParticipantAttributesChanged,
      RoomEvent.ParticipantNameChanged,
    ],
  })
  const guests = [...connected, ...useFinishedAndLeft(connected.map(({ identity }) => identity))]
  // The host's own `quiz` attribute is what guests react to. Published with
  // `publish`, so a reload of the host's device keeps the quiz ended.
  const group = useGroup()
  const ended = group?.membership.attributes?.quiz === 'ended'
  const { showResults } = useGroupSettings()
  let heading = t('Your group is taking the quiz')
  if (ended) heading = showResults ? t('Quiz results') : t('The quiz is over')
  const finished = guests.filter((guest) => isQuizHandedIn(guest.attributes)).length
  const inbox = useHostInbox()
  const tokenOf = (identity: string) => inbox.get(identity)?.quizToken
  const scores = useScores(
    tour.id,
    guests.flatMap((guest) => tokenOf(guest.identity) ?? []),
  )
  // Each guest row looks its score up by token: one Map, not a scan per row.
  const scoreByToken = new Map(scores.map((score) => [score.token, score]))

  // A guest's line: their score once graded (with a link to their answers),
  // "Finished" once handed in, else how far they are.
  const guestStatus = (identity: string, attributes: Record<string, string>) => {
    const token = tokenOf(identity)
    const score = token ? scoreByToken.get(token) : undefined
    if (score) {
      return (
        <Group gap="xs" wrap="nowrap">
          <Text size="sm" fw={600} style={{ fontVariantNumeric: 'tabular-nums' }}>
            {t('{{score}} of {{total}}', score)}
          </Text>
          <Anchor
            component={ProgressLink}
            href={tourQuizResultPath(lng, tour.id, score.token) as Route}
            size="sm"
          >
            {t('Answers')}
          </Anchor>
        </Group>
      )
    }
    if (isQuizHandedIn(attributes)) {
      return (
        <Group gap={4} c={RIGHT_TEXT_COLOR} wrap="nowrap">
          <Check size={14} aria-hidden />
          <Text size="sm" inherit>
            {t('Finished')}
          </Text>
        </Group>
      )
    }
    const answered = readQuizAnswered(attributes, questionCount)
    return (
      <Text size="sm" c="dimmed" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {t('{{answered}} of {{total}} answered', {
          answered,
          total: questionCount,
        })}
      </Text>
    )
  }

  const endQuiz = () =>
    modals.openConfirmModal({
      title: t('End the quiz?'),
      centered: true,
      children: (
        <Text size="sm">
          {showResults
            ? t('Answers given so far are handed in, and you see the results.')
            : t('Answers given so far are handed in.')}
        </Text>
      ),
      labels: { confirm: t('End the quiz'), cancel: t('Keep waiting') },
      onConfirm: () => group?.publish({ quiz: 'ended' }),
    })

  return (
    <>
      <AppShellMain>
        <Container size="xs" px="md" py="xl">
          <Stack gap="lg">
            <Stack gap={4}>
              <Title order={1} size="h2">
                {heading}
              </Title>
              <Text c="dimmed">{tour.title}</Text>
              {!showResults && (
                <Text size="sm" c="dimmed">
                  {t('Scores stay private: each person sees only their own.')}
                </Text>
              )}
            </Stack>
            <Stack gap={6}>
              <Text size="sm" fw={500} style={{ fontVariantNumeric: 'tabular-nums' }}>
                {t('{{finished}} of {{count}} finished', {
                  finished,
                  count: guests.length,
                })}
              </Text>
              <Progress
                size="sm"
                value={guests.length ? (finished / guests.length) * 100 : 0}
                aria-label={t('Quiz progress of the group')}
                classNames={{ section: 'bg-tour' }}
              />
            </Stack>
            {guests.length === 0 && (
              <Text c="dimmed">{t('Nobody else is in the group right now.')}</Text>
            )}
            <Stack gap="sm" aria-live="polite">
              {guests.map((guest) => (
                <Group key={guest.identity} gap="sm" wrap="nowrap">
                  <Avatar name={guest.name} color="initials" size="sm" />
                  <Text size="sm" flex={1} truncate>
                    {guest.name}
                  </Text>
                  {guestStatus(guest.identity, guest.attributes)}
                </Group>
              ))}
            </Stack>
          </Stack>
        </Container>
      </AppShellMain>
      <ActionFooter size="xs">
        {ended ? (
          <Button fullWidth size="md" variant="light" color="red" onClick={confirmEnd}>
            {t('End the group tour')}
          </Button>
        ) : (
          <Button fullWidth size="md" onClick={endQuiz}>
            {t('End the quiz')}
          </Button>
        )}
      </ActionFooter>
    </>
  )
}

/** Wait before reading the scores again after a failed request. */
const SCORES_RETRY_MS = 5_000

type BoardGuest = { identity: string; name?: string; attributes: Record<string, string> }

/**
 * The guests who handed the quiz in and then left the group (app closed, phone
 * locked): LiveKit forgets them, but their result still belongs on the board.
 * One who comes back is among the `connected` again, so listed once.
 */
function useFinishedAndLeft(connected: string[]): BoardGuest[] {
  const room = useRoomContext()
  const [left, setLeft] = useState<ReadonlyMap<string, BoardGuest>>(new Map())
  useEffect(() => {
    const onLeave = ({ identity, name, attributes }: BoardGuest) => {
      if (!isQuizHandedIn(attributes)) return
      setLeft((guests) => new Map(guests).set(identity, { identity, name, attributes }))
    }
    room.on(RoomEvent.ParticipantDisconnected, onLeave)
    return () => {
      room.off(RoomEvent.ParticipantDisconnected, onLeave)
    }
  }, [room])
  return [...left.values()].filter(({ identity }) => !connected.includes(identity))
}

/** Scores for the result tokens guests shared; read again whenever a new one arrives. */
function useScores(tourId: string, tokens: string[]) {
  const key = tokens.join(',')
  const [scores, setScores] = useState<GroupQuizScore[]>([])
  useEffect(() => {
    if (!key) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = () =>
      groupQuizScores({ tourId, tokens: key.split(',') }).then(
        (result) => {
          if (!cancelled) setScores(result)
        },
        () => {
          // Offline for a moment: without another try the board would say
          // "Finished" for good, as no new token arrives to read them again.
          if (!cancelled) timer = setTimeout(() => void read(), SCORES_RETRY_MS)
        },
      )
    void read()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [tourId, key])
  return scores
}
