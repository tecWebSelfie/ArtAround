'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

/**
 * The visitor's written questions in one of the map's modals. They are asked
 * in the voice bar at the modal's foot (`ModalVoiceBar`) and answered in the
 * text (`AskAnswers`): two islands of a server-rendered modal, joined here.
 *
 * Questions are personal: they stay in this modal's state, never in the URL
 * and never saved.
 */
export type AskTurn = { id: number; question: string; answer: string | null }

type Ask = {
  turns: AskTurn[]
  /** An answer is still being written: the next question waits. */
  busy: boolean
  ask: (question: string) => void
  answered: (id: number, answer: string) => void
}

const AskContext = createContext<Ask | null>(null)

export function AskProvider({ children }: { children: ReactNode }) {
  const [turns, setTurns] = useState<AskTurn[]>([])
  const value = useMemo(() => {
    const busy = turns.some((turn) => turn.answer === null)
    return {
      turns,
      busy,
      ask: (question: string) => {
        const asked = question.trim()
        if (asked.length < 2 || busy) return
        setTurns((current) => [
          ...current,
          { id: (current.at(-1)?.id ?? 0) + 1, question: asked, answer: null },
        ])
      },
      answered: (id: number, answer: string) =>
        setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, answer } : turn))),
    }
  }, [turns])
  return <AskContext.Provider value={value}>{children}</AskContext.Provider>
}

/** The modal's questions, or `null` outside the map's modals. */
export const useAsk = () => useContext(AskContext)
