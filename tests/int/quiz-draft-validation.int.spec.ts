import { describe, expect, it } from 'vitest'
import { validateQuiz, type QuizDraft } from '@/features/quiz/components/QuizEditor'

/**
 * Regression: the tour editor saved a question whose wrong answer repeated
 * the correct one. The quiz then showed "Giotto" twice and graded one of them
 * wrong, telling the visitor that the right answer was "Giotto".
 */
const draft = (correctAnswer: string, ...wrongAnswers: QuizDraft['wrongAnswers']): QuizDraft => ({
  prompt: 'Who painted it?',
  correctAnswer,
  wrongAnswers,
  explanation: '',
})
const validate = validateQuiz({ incomplete: 'incomplete', repeated: 'repeated' })

describe('validateQuiz', () => {
  it('accepts four different answers', () => {
    expect(validate([draft('Giotto', 'Reni', 'Raphael', 'Guercino')])).toBeNull()
  })

  it('refuses an answer written twice, whatever its case and spaces', () => {
    expect(validate([draft('Giotto', 'giotto ', 'Raphael', 'Guercino')])).toBe('repeated')
    expect(validate([draft('Giotto', 'Reni', 'Raphael', 'Reni')])).toBe('repeated')
  })

  it('asks for the missing answers first', () => {
    expect(validate([draft('Giotto', '', '', 'Guercino')])).toBe('incomplete')
  })
})
