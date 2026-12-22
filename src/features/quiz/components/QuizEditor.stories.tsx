import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'

import { QuizEditor, type QuizDraft } from './QuizEditor'

/**
 * The tour editor's quiz: multiple-choice questions, added and removed in
 * place. Regression: removing a question unmounted its focused Remove
 * button, dropping the keyboard focus to the page.
 */
const question = (id: string, prompt: string): QuizDraft => ({
  id,
  prompt,
  correctAnswer: 'Giotto',
  wrongAnswers: ['Cimabue', 'Duccio', 'Masaccio'],
  explanation: '',
})

const meta = {
  title: 'Quiz/QuizEditor',
  component: QuizEditor,
  args: {
    value: [question('q1', 'Who painted it?'), question('q2', 'Who signed it?')],
    onChange: fn(),
  },
  render: function Render(args) {
    const [quiz, setQuiz] = useState(args.value)
    return (
      <QuizEditor
        {...args}
        value={quiz}
        onChange={(next) => {
          setQuiz(next)
          args.onChange(next)
        }}
      />
    )
  },
} satisfies Meta<typeof QuizEditor>

export default meta
type Story = StoryObj<typeof meta>

/** Removing questions keeps the focus in the quiz, ending on "Add a question". */
export const RemoveKeepsFocus: Story = {
  play: async ({ canvas }) => {
    canvas.getByRole('button', { name: 'Remove question 1' }).focus()
    await userEvent.keyboard('{Enter}')
    // The second question is now the first: its Remove takes the focus.
    await expect(canvas.getByRole('button', { name: 'Remove question 1' })).toHaveFocus()
    await expect(canvas.getByRole('textbox', { name: 'Question' })).toHaveValue('Who signed it?')
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getByRole('button', { name: 'Add a question' })).toHaveFocus()
  },
}
