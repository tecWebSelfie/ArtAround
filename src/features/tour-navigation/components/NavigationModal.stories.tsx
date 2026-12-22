import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, screen, waitFor } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { createContent, mockBody } from '@/mocks/content.mock'
import { readyAudioHandler, stubMediaPlayback } from '@/mocks/content-audio.mock'
import { tourNavigationPath } from '@/features/tour-navigation/lib/tour-navigation'
import { ContentVoiceBar } from './ModalVoiceBar'
import { NavigationModal } from './NavigationModal'
import { StepModal } from './StepModal'

const step = createContent({
  id: 'c',
  title: 'Primavera',
  durationSeconds: 90,
  body: mockBody(
    'Nine figures stand in an orange grove. Read from the right: the wind Zephyr seizes the nymph Chloris, who turns into Flora and scatters roses. '.repeat(
      8,
    ),
  ),
})

/** The next stop as the tour's `open` route shows it: the text, then the voice bar at the foot. */
const meta = {
  title: 'Tour navigation/Stop dialog',
  component: NavigationModal,
  args: {
    kind: 'stop',
    bar: <ContentVoiceBar content={step} />,
    children: <StepModal step={step} nextHref={tourNavigationPath('en', 'm', 't', 2)} />,
  },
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
        segments: [
          ['lng', 'en'],
          ['id', 'm'],
          ['tourId', 't'],
        ],
        query: {},
      },
    },
    msw: { handlers: [readyAudioHandler] },
  },
} satisfies Meta<typeof NavigationModal>
export default meta
type Story = StoryObj<typeof meta>

/** However far the visitor has read, the bar sits at the foot of the dialog. */
export const BarStaysAtTheFoot: Story = {
  beforeEach: stubMediaPlayback,
  play: async () => {
    const dialog = await screen.findByRole('dialog')
    const listen = await screen.findByRole('button', { name: 'Listen to the text' })
    const gap = () => dialog.getBoundingClientRect().bottom - listen.getBoundingClientRect().bottom
    // Once the dialog has settled in: the bar's own inset and nothing more.
    await waitFor(() => expect(gap()).toBeCloseTo(10, 0))
    dialog.scrollTop = dialog.scrollHeight
    await waitFor(() => expect(gap()).toBeCloseTo(10, 0))
    await expect(screen.getByRole('button', { name: 'Go to next step' })).toBeVisible()
  },
}
