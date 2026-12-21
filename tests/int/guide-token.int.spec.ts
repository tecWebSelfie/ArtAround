import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockBody } from '@/mocks/content.mock'

/**
 * `POST /api/guide/token`: the audio guide may only retell what the visitor
 * can read, and the content travels to the agent in the room's dispatch.
 */
const lk = vi.hoisted(() => ({ resolve: vi.fn(), createRoom: vi.fn() }))
vi.mock('@/features/auth/lib/session', () => ({
  getSession: async () => ({ payload: {}, user: null }),
}))
vi.mock('@/features/translation/lib/localized', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  resolveLocalized: lk.resolve,
}))
vi.mock('@/lib/livekit', () => ({
  livekitConfig: () => ({
    url: 'ws://lk.test',
    key: 'devkey',
    secret: 'secret-secret-secret-secret-1234',
  }),
  roomService: () => ({ createRoom: lk.createRoom }),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/rate-limit', () => ({ allowRequest: () => true }))
const { POST } = await import('@/app/api/guide/token/route')
const { speechVoice } = await import('@/features/ai/lib/speech-voices')

const call = (body: unknown) =>
  POST(
    new Request('http://localhost/api/guide/token', { method: 'POST', body: JSON.stringify(body) }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  lk.createRoom.mockResolvedValue({})
})

describe('audio guide token', () => {
  it('rejects a malformed request before reading', async () => {
    expect((await call({ lng: 'it' })).status).toBe(400)
    expect(lk.resolve).not.toHaveBeenCalled()
  })

  it('refuses a paid text the visitor has not unlocked', async () => {
    lk.resolve.mockResolvedValue({ kind: 'hit', locale: 'it', doc: { id: 'c1', title: 'Locked' } })
    expect((await call({ content_id: 'c1', lng: 'it' })).status).toBe(403)
    expect(lk.resolve).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ user: null }),
    )
    expect(lk.createRoom).not.toHaveBeenCalled()
  })

  it('answers 404 for a missing content', async () => {
    lk.resolve.mockResolvedValue({ kind: 'not-found' })
    expect((await call({ content_id: 'nope', lng: 'it' })).status).toBe(404)
  })

  it('creates a personal room that dispatches the agent with the text', async () => {
    lk.resolve.mockResolvedValue({
      kind: 'miss',
      locale: 'it',
      doc: { id: 'c1', title: 'Primavera', body: mockBody('Botticelli painted it.') },
    })
    const response = await call({ content_id: 'c1', lng: 'it-IT' })
    expect(response.status).toBe(200)
    const json = (await response.json()) as { server_url: string; participant_token: string }
    expect(json.server_url).toBe('ws://lk.test')
    expect(json.participant_token).toMatch(/^ey/)
    const options = lk.createRoom.mock.calls[0]![0] as {
      name: string
      agents: { agentName: string; metadata: string }[]
    }
    expect(options.name).toMatch(/^guide-/)
    expect(options.agents[0]!.agentName).toBe('my-agent')
    expect(JSON.parse(options.agents[0]!.metadata)).toMatchObject({
      contentId: 'c1',
      lng: 'it',
      title: 'Primavera',
      text: expect.stringContaining('Botticelli painted it.'),
    })
  })

  it('sends the native voice of the visitor language, not the English one', async () => {
    // Regression: the guide answered in Italian with the English voice, so
    // with an American accent (Fish Audio takes the accent from the voice).
    lk.resolve.mockResolvedValue({
      kind: 'hit',
      locale: 'it',
      doc: { id: 'c1', title: 'Primavera', body: mockBody('Botticelli painted it.') },
    })
    await call({ content_id: 'c1', lng: 'it' })
    const options = lk.createRoom.mock.calls[0]![0] as { agents: { metadata: string }[] }
    const metadata = JSON.parse(options.agents[0]!.metadata) as { voice: string }
    expect(metadata.voice).toBe(speechVoice('it'))
    expect(metadata.voice).not.toBe(speechVoice('en'))
  })
})
