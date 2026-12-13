import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { http, HttpResponse } from 'msw'
import { expect } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { ContentExpansion } from './ContentExpansion'

/** Follow-up explanations retain this reader's age without changing the stop. */
const meta = {
  title: 'Tour navigation/Family explanations',
  component: ContentExpansion,
  args: { target: 'contents', id: 'c' },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  parameters: {
    nextjs: {
      navigation: {
        segments: [['lng', 'en']],
        query: { audience: 'children', age: '8', more: 'curiosities' },
      },
    },
  },
} satisfies Meta<typeof ContentExpansion>
export default meta
type Story = StoryObj<typeof meta>
let age: number | undefined
export const KeepsReaderAge: Story = {
  beforeEach: () => {
    age = undefined
  },
  parameters: {
    msw: {
      handlers: [
        http.post('*/api/expand', async ({ request }) => {
          age = ((await request.json()) as { request: { age?: number } }).request.age
          return new HttpResponse('A curiosity for an eight-year-old.', {
            headers: { 'Content-Type': 'text/plain' },
          })
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('A curiosity for an eight-year-old.')).toBeVisible()
    await expect(age).toBe(8)
  },
}

/** The request bodies the composer sent, newest last. */
let asked: { kind: string; question?: string; earlier?: unknown[] }[] = []
const answerHandler = http.post('*/api/expand', async ({ request }) => {
  const body = (await request.json()) as { request: (typeof asked)[number] }
  if (body.request.kind !== 'ask') return new HttpResponse('', { status: 500 })
  asked.push(body.request)
  return new HttpResponse(`Answer ${asked.length}: from the museum's text.`, {
    headers: { 'Content-Type': 'text/plain' },
  })
})

/**
 * "Ask about this work": a typed question is answered under the text, with
 * the question as a small line above it; a follow-up sends the earlier
 * answer as context, and an asked suggestion leaves the row.
 */
export const AskAQuestion: Story = {
  beforeEach: () => {
    asked = []
  },
  parameters: {
    // No angle open and an adult reader: only the composer's own texts.
    nextjs: { navigation: { segments: [['lng', 'en']], query: { more: '', audience: '' } } },
    msw: { handlers: [answerHandler] },
  },
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('textbox', { name: 'Ask about this work' })
    const send = canvas.getByRole('button', { name: 'Ask' })
    await expect(send).toBeDisabled()
    await userEvent.type(field, 'Who made it?')
    await userEvent.click(send)
    await expect(await canvas.findByText("Answer 1: from the museum's text.")).toBeVisible()
    await expect(canvas.getByRole('region', { name: 'Who made it?' })).toBeVisible()
    await expect(field).toHaveValue('')
    // A suggested question asks at once and then leaves the row.
    await userEvent.click(canvas.getByRole('button', { name: 'What does it mean?' }))
    await expect(await canvas.findByText("Answer 2: from the museum's text.")).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'What does it mean?' })).toBeNull()
    await expect(asked[1]?.earlier).toEqual([
      { question: 'Who made it?', answer: "Answer 1: from the museum's text." },
    ])
  },
}

/** The reading angles share the row with the suggested questions. */
export const AnglesBesideQuestions: Story = {
  parameters: {
    // No angle open and an adult reader: only the composer's own texts.
    nextjs: { navigation: { segments: [['lng', 'en']], query: { more: '', audience: '' } } },
  },
  play: async ({ canvas }) => {
    const row = canvas.getByRole('group', { name: 'Ways to go further' })
    await expect(row).toContainElement(canvas.getByRole('button', { name: 'Tell me more' }))
    await expect(row).toContainElement(
      canvas.getByRole('button', { name: 'What should I look at?' }),
    )
  },
}
