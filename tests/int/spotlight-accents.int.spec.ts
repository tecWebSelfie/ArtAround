import { describe, expect, it } from 'vitest'
import {
  matchingCommands,
  type NavigationCommand,
} from '@/features/tour-navigation/lib/navigation-commands'

/**
 * What the map's Spotlight lists for a query (`matchingCommands`).
 * Regression: the match was an exact substring, so on the French map, where
 * the Pinacoteca's Raphael is "Raphaël", typing "Raphael" found nothing; a
 * visitor seldom types accents, and on a phone keyboard often can't.
 */
const command = (label: string, description: string) =>
  ({ id: label, label, description, group: 'object', href: '/' }) as unknown as NavigationCommand

const cecilia = command('Ecstasy of Saint Cecilia', 'Objet · Raphaël · Primo piano')
const reni = command('Massacre of the Innocents', 'Objet · Guido Reni · Primo piano')
const commands = [cecilia, reni]

describe('matchingCommands', () => {
  // The two words sit apart in "Ecstasy of Saint Cecilia · Raphaël": the
  // query was looked for as one piece of text and found nothing.
  it('finds a work by words that are not next to each other', () => {
    expect(matchingCommands(commands, 'raphael cecilia')).toEqual([cecilia])
    expect(matchingCommands(commands, 'cecilia reni')).toEqual([])
    expect(matchingCommands(commands, ' ')).toEqual(commands)
  })

  it('finds a work whatever accents the visitor types or leaves out', () => {
    expect(matchingCommands(commands, 'Raphael')).toEqual([cecilia])
    expect(matchingCommands(commands, 'raphaël')).toEqual([cecilia])
    expect(matchingCommands(commands, 'RAPHAEL')).toEqual([cecilia])
  })

  it('still narrows by plain text, and an empty query keeps every command', () => {
    expect(matchingCommands(commands, 'reni')).toEqual([reni])
    expect(matchingCommands(commands, 'Picasso')).toEqual([])
    expect(matchingCommands(commands, '  ')).toEqual(commands)
  })
})
