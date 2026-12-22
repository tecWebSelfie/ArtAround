import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { LanguageSwitcher } from './LanguageSwitcher'

// The header's language picker: a round badge with the code, opening the
// searchable list in a portal (query `screen`, not the canvas).
const meta = {
  title: 'Shell/Language Switcher',
  component: LanguageSwitcher,
  args: {
    supportedLngs: 'bg cs da de el en es et fi fr ga hr hu it lt lv mt nl pl pt ro sk sl sv'.split(
      ' ',
    ),
  },
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/en/navigator', segments: [['lng', 'en']] },
    },
  },
} satisfies Meta<typeof LanguageSwitcher>
export default meta
type Story = StoryObj<typeof meta>

/**
 * On a phone held sideways the list ends on the screen and scrolls: its fixed
 * height ran past the bottom edge, where the last languages can't be reached
 * (the header is fixed, so scrolling the page doesn't bring them up).
 */
export const Sideways: Story = {
  parameters: {
    viewport: {
      options: {
        sideways: { name: 'Phone held sideways', styles: { width: '740px', height: '340px' } },
      },
    },
  },
  globals: { viewport: { value: 'sideways' } },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Language: English (EN)' }))
    const list = await screen.findByRole('listbox')
    await waitFor(() => expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(340))
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
  },
}
