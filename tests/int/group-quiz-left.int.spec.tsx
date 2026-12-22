// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { act, cleanup, render, screen } from '@testing-library/react'
import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'

/**
 * Regression: a guest who handed the group quiz in and then closed the app
 * (or locked the phone) vanished from the host's "Quiz results", score and all.
 * LiveKit is the boundary: the room is an event emitter with its participants.
 */
type Guest = { identity: string; name: string; attributes: Record<string, string> }
const live = vi.hoisted(() => ({ room: null as unknown, guests: [] as unknown[] }))
vi.mock('@livekit/components-react', () => ({
  useRoomContext: () => live.room,
  useRemoteParticipants: () => live.guests,
}))
vi.mock('@/features/group-tours/components/GroupRoom', () => ({
  GroupRoom: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('@/features/group-tours/components/GroupProvider', () => ({
  useGroup: () => ({ membership: { role: 'host', tourId: 'tour-1', attributes: {} } }),
  useGroupSettings: () => ({ showResults: true }),
}))
vi.mock('@/features/group-tours/hooks/use-group-exit', () => ({
  useGroupExit: () => ({ confirmEnd: vi.fn() }),
}))
vi.mock('@/features/group-tours/lib/host-inbox', () => ({
  // The inbox keeps a guest's token after they leave (host-inbox.ts).
  useHostInbox: () => new Map([['ada', { quizToken: 'token-ada' }]]),
}))
vi.mock('@/features/quiz/components/TourQuiz', () => ({ TourQuiz: () => null }))
vi.mock('@/features/quiz/actions', () => ({
  groupQuizScores: async () => [{ token: 'token-ada', score: 3, total: 4, percent: 75 }],
}))
vi.mock('@/components/mantine/ProgressLink', () => ({
  ProgressLink: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a>,
}))
vi.mock('@/components/mantine/ActionFooter', () => ({ ActionFooter: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'en' }) }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values: Record<string, unknown> = {}) =>
      key.replace(/{{(\w+)}}/g, (_, name: string) => String(values[name])),
  }),
}))
vi.mock('@mantine/core', async (original) => ({
  ...(await original<object>()),
  // Needs an AppShell around it; irrelevant here.
  AppShellMain: ({ children }: { children: React.ReactNode }) => children,
}))
window.matchMedia ??= (() => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
})) as never

afterEach(cleanup)

it('keeps the score of a guest who left after handing the quiz in', async () => {
  const { QuizPageContent } = await import('@/features/quiz/components/GroupQuizBoard')
  const room = new EventEmitter()
  const ada: Guest = { identity: 'ada', name: 'Ada', attributes: { quizDone: '1' } }
  const bob: Guest = { identity: 'bob', name: 'Bob', attributes: { quizAnswered: '1' } }
  live.room = room
  live.guests = [ada, bob]
  render(
    <MantineProvider>
      <QuizPageContent
        tour={{ id: 'tour-1', title: 'Masterpieces' } as never}
        questions={[{}, {}, {}, {}] as never}
        from={0}
      />
    </MantineProvider>,
  )
  await screen.findByText('3 of 4')

  // Both leave: only the one with a result stays on the board.
  live.guests = []
  await act(async () => {
    room.emit('participantDisconnected', ada)
    room.emit('participantDisconnected', bob)
  })
  expect(screen.getByText('Ada')).toBeTruthy()
  expect(screen.getByText('3 of 4')).toBeTruthy()
  expect(screen.queryByText('Bob')).toBeNull()
  expect(screen.getByText('1 of 1 finished')).toBeTruthy()

  // Back again: listed once.
  live.guests = [ada]
  await act(async () => void room.emit('participantDisconnected', ada))
  expect(screen.getAllByText('Ada')).toHaveLength(1)
  // Importing the board and Mantine takes seconds on a busy machine.
}, 30_000)
