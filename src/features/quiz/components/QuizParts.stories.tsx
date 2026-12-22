import { useState } from 'react'
import { AppShell } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent } from 'storybook/test'
import type { QuizQuestionView } from '../lib/quiz-core'
import type { QuizFeedback } from '../lib/quiz-session'
import { QuizHeader, QuizQuestion } from './QuizParts'

/** The question page of the tour quiz: its header, a question, its answers. */
const question = (id: string, prompt: string): QuizQuestionView => ({
  id,
  prompt,
  image: null,
  options: [
    { key: 'a', text: 'Giotto' },
    { key: 'b', text: 'Raphael' },
  ],
  contentIds: [],
})
const first = question('q1', 'Who signed the polyptych?')
const second = question('q2', 'Who painted Saint Cecilia?')
const right: QuizFeedback = { correct: true, correctKey: 'a', explanation: '' }

/** The page's own flow, with the answers checked on the spot. */
function TwoQuestions() {
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<string>()
  const next = () => {
    setIndex(index + 1)
    setChosen(undefined)
  }
  return (
    <main>
      <QuizHeader
        title="Masterpieces"
        backHref={undefined}
        index={index}
        total={2}
        answered={index}
      />
      <QuizQuestion
        question={index === 0 ? first : second}
        chosen={chosen}
        feedback={chosen ? right : undefined}
        pendingKey={null}
        onAnswer={setChosen}
        onReadContent={() => {}}
      />
      <button disabled={!chosen} onClick={next}>
        Next question
      </button>
    </main>
  )
}

const meta = {
  title: 'Tour quiz/Question',
  component: TwoQuestions,
  decorators: [
    (Story) => (
      <AppShell>
        <Story />
      </AppShell>
    ),
  ],
} satisfies Meta<typeof TwoQuestions>
export default meta
type Story = StoryObj<typeof meta>

/**
 * "Next question" is disabled again as the new question arrives, which drops
 * the keyboard's focus: it moves to the new question, one Tab before its
 * answers. The tour's name stays the page's main heading throughout.
 */
export const KeyboardMovesToTheNextQuestion: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'Masterpieces' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Giotto' }))
    canvas.getByRole('button', { name: 'Next question' }).focus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getByRole('heading', { name: 'Who painted Saint Cecilia?' })).toHaveFocus()
    await userEvent.tab()
    await expect(canvas.getByRole('button', { name: 'Giotto' })).toHaveFocus()
  },
}
