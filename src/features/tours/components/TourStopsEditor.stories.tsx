import { useForm } from '@mantine/form'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import type { TourCandidate, TourValues } from '@/features/tours/lib/tour-form-values'
import { TourStopsEditor } from './TourStopsEditor'

// The tour editor's stops: the timeline with drag, arrows and directions,
// then the ways to add one (each has its own story in Editing/Stop Picker).
const stop: TourCandidate = {
  id: 'c1',
  title: 'Giotto signs his name',
  objectName: 'Bologna Polyptych',
  price: 0,
  locked: false,
  imageUrl: null,
  difficulty: 'medium',
  durationSeconds: 210,
}

const meta = {
  title: 'Tours/Tour Stops Editor',
  component: TourStopsEditor,
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/en/tour/new', segments: [['lng', 'en']] },
    },
  },
  args: {
    candidates: [stop],
    byId: new Map([[stop.id, stop]]),
    museum: { id: 'm1', name: 'Pinacoteca Nazionale di Bologna' },
    entrances: [],
    returnTo: '/en/tour/new?museum=m1',
    // Replaced by the wrapper's real form.
    form: undefined as never,
  },
  render: function Render(args) {
    const form = useForm<TourValues>({
      initialValues: {
        title: '',
        description: '',
        contents: [stop.id],
        visibility: 'public',
        logistics: '',
        startEntrance: '',
        directions: {},
        quiz: [],
      },
    })
    return (
      <ModelGenerationProviders>
        <div style={{ width: 343 }}>
          <TourStopsEditor {...args} form={form} />
        </div>
      </ModelGenerationProviders>
    )
  },
} satisfies Meta<typeof TourStopsEditor>
export default meta
type Story = StoryObj<typeof meta>

/** On a phone a stop's length and level stay readable, one under the other. */
export const Phone: Story = {
  play: async ({ canvasElement }) => {
    const labels = [...canvasElement.querySelectorAll<HTMLElement>('.mantine-Badge-label')]
    await expect(labels.length).toBeGreaterThanOrEqual(2)
    for (const label of labels)
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
  },
}
