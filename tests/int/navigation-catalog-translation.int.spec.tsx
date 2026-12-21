import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Regression: in free navigation the works kept their English names in the
 * Italian UI (the destination label read "Head of the Philosopher", and the
 * Spotlight found nothing for "filosofo"). The navigation layout read the
 * catalog with the visitor's locale, but translations are made on demand
 * (docs/ai-translation.md) and nothing asked for these works: Payload fell
 * back to English for good. The layout must queue the museum and its catalog
 * works and refresh quietly while they are on their English fallback.
 *
 * The reads and the queue are stubbed: what is checked is that the layout
 * asks for the translations and renders the refresher.
 */

const catalog = [
  { id: 'obj-philosopher', name: 'Head of the Philosopher' },
  { id: 'obj-warrior', name: 'Warrior A' },
]
const museum = { id: 'museum-1', name: 'Museo' }

const requestTranslations = vi.fn<(...args: unknown[]) => Promise<boolean>>()

vi.mock('server-only', () => ({}))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => ({}),
}))
vi.mock('@/features/tour-navigation/lib/data', () => ({
  getNavigationMuseum: async () => museum,
  getNavigationCatalog: async () => catalog,
  getMuseumNavigationTours: async () => ({ tours: [], summaries: [] }),
}))
vi.mock('@/features/translation/lib/localized', () => ({
  normalizeLocale: (lng: string) => lng,
  requestTranslations: (...args: unknown[]) => requestTranslations(...args),
}))
vi.mock('@/features/tour-navigation/components/TourNavigationShell', () => ({
  TourNavigationShell: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@/features/translation/components/TranslationPending', () => ({
  TranslationPending: () => null,
}))

const { default: MuseumNavigationLayout } =
  await import('@/app/[lng]/(frontend)/museum/[id]/navigation/layout')
const { TranslationPending } = await import('@/features/translation/components/TranslationPending')

/** Every element of a rendered tree, depth first (function components are not called). */
function elements(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement(node)) return []
  const { children } = node.props as { children?: ReactNode }
  return [node, ...elements(children)]
}

const render = () =>
  MuseumNavigationLayout({
    params: Promise.resolve({ lng: 'it', id: museum.id }),
    children: null,
    modal: null,
  } as never)

describe('free navigation in the visitor language', () => {
  beforeEach(() => requestTranslations.mockReset())

  it('queues the catalog works and the museum for translation', async () => {
    requestTranslations.mockResolvedValue(false)
    await render()
    expect(requestTranslations).toHaveBeenCalledWith(
      expect.anything(),
      'objects',
      ['obj-philosopher', 'obj-warrior'],
      'it',
    )
    expect(requestTranslations).toHaveBeenCalledWith(
      expect.anything(),
      'museums',
      [museum.id],
      'it',
      { urgent: true },
    )
  })

  it('refreshes quietly while a name is still in English', async () => {
    requestTranslations.mockImplementation(async (_payload, collection) => collection === 'objects')
    const pending = elements(await render()).filter((el) => el.type === TranslationPending)
    expect(pending).toHaveLength(1)
    expect(pending[0]!.props).toEqual({ silent: true })
  })

  it('renders no refresher once everything is translated', async () => {
    requestTranslations.mockResolvedValue(false)
    expect(elements(await render()).some((el) => el.type === TranslationPending)).toBe(false)
  })
})
