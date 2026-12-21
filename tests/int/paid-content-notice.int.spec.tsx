// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@/mocks/i18n'
import type { Content } from '@/payload-types'
import { ContentDetailsModalContent } from '@/features/contents/components/ContentDetailsModal'

/**
 * The notice that replaces a paid content's text for a visitor who hasn't
 * unlocked it (`ContentDetailsModalContent`). Regression: only the content
 * page translated it; the map's content modals, the tour's step modal and
 * the quiz's drawer fell back to a hard-coded English default, so a French
 * visitor read "This content is paid…" on the map.
 */

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

const locked = { id: 'c1', title: 'Five saints', durationSeconds: 35 } as unknown as Content

describe('the paid content notice', () => {
  it('is in the visitor’s language wherever the content is shown', async () => {
    await i18n.changeLanguage('it')
    render(
      <MantineProvider>
        <ContentDetailsModalContent content={locked} lng="it" />
      </MantineProvider>,
    )
    expect(screen.queryByText('This content is paid. Unlock it to read the full text.')).toBeNull()
    expect(
      screen.getByText('Questo contenuto è a pagamento. Sbloccalo per leggere il testo completo.'),
    ).toBeTruthy()
  })
})
