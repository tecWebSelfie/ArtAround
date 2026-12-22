import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { http, HttpResponse } from 'msw'
import { expect, screen, userEvent, waitFor, within } from 'storybook/test'
import { MuseumSwitch, type MuseumOption } from './MuseumSwitch'

/** A flat picture, so the story needs no network. */
const photo = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${color}"/><path d="M12 84V44l36-24 36 24v40z" fill="#fff8"/></svg>`,
  )}`

const museums: MuseumOption[] = [
  {
    id: 'm1',
    name: 'Galleria Borghese',
    city: 'Roma',
    color: '#8a3b5c',
    imageUrl: photo('#b98aa0'),
    point: [12.4922, 41.9142],
  },
  // No color and a picture that can't load: the placeholder, no ring.
  { id: 'm2', name: 'Museo Egizio', city: 'Torino', imageUrl: 'data:image/png;base64,broken' },
  {
    id: 'm3',
    name: 'Pinacoteca Nazionale di Bologna e delle collezioni storiche dell’Accademia',
    city: 'Bologna',
    color: '#2b6e6a',
    imageUrl: photo('#7fb0ad'),
    point: [11.3536, 44.4988],
  },
  { id: 'm4', name: 'Museo senza città', color: '#5f3dc4' },
]

/** Replaces a browser API for one story; returns the undo. */
const stub = (key: 'geolocation' | 'permissions', value: unknown) => {
  Object.defineProperty(navigator, key, { configurable: true, value })
  return () => Reflect.deleteProperty(navigator, key)
}

/** The visitor's position is not shared unless a story grants it. */
const sharePosition = (state: PermissionState) => {
  const undo = [
    stub('permissions', {
      query: async () => ({ state, addEventListener() {}, removeEventListener() {} }),
    }),
    stub('geolocation', {
      // Central Bologna.
      getCurrentPosition: (ok: PositionCallback) =>
        ok({
          coords: { latitude: 44.4949, longitude: 11.3426, accuracy: 20 },
        } as GeolocationPosition),
    }),
  ]
  return () => undo.forEach((restore) => restore())
}

/** Opens the modal (portaled outside the canvas) and returns its queries. */
const openSwitch = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /^Museum: / }))
  const dialog = await screen.findByRole('dialog', { name: 'Change museum' })
  await waitFor(() => expect(dialog).toBeVisible())
  return within(dialog)
}

/**
 * "Change museum": the header's museum picker. Its rows show the museum as the
 * navigator's search does (photo, colored ring, "near you"), and pick it for
 * the whole app.
 */
const meta = {
  title: 'Museums/MuseumSwitch',
  component: MuseumSwitch,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true, navigation: { segments: [['lng', 'en']] } },
    msw: {
      handlers: [
        http.post('*/api/museum-mode', () => HttpResponse.json({ ok: true })),
        http.delete('*/api/museum-mode', () => HttpResponse.json({ ok: true })),
      ],
    },
  },
  args: { current: null, museums },
  beforeEach: () => sharePosition('prompt'),
} satisfies Meta<typeof MuseumSwitch>

export default meta

type Story = StoryObj<typeof meta>

/** Global mode: "All museums" is the current choice; no position, no distance. */
export const AllMuseums: Story = {
  play: async () => {
    const dialog = await openSwitch()
    await expect(dialog.getByRole('button', { name: 'All museums' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(dialog.getByRole('button', { name: /Galleria Borghese/ })).toHaveTextContent(
      'Roma',
    )
    await expect(dialog.queryByText(/Near you/)).toBeNull()
  },
}

/** Locked to a museum, by a visitor who already shares their position. */
export const LockedAndNearby: Story = {
  args: { current: { id: 'm1', name: 'Galleria Borghese' } },
  beforeEach: () => sharePosition('granted'),
  play: async () => {
    const dialog = await openSwitch()
    await expect(dialog.getByRole('button', { name: /Galleria Borghese/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    // Only the museum around the corner is marked.
    await expect(await dialog.findAllByText(/Near you/)).toHaveLength(1)
    await expect(dialog.getByRole('button', { name: /Pinacoteca/ })).toHaveTextContent(/1 km/)
    // Under the city even where there is room beside it (this row has no check).
    const city = dialog.getByText('Bologna', { exact: true })
    const badge = dialog.getByText(/Near you/)
    await expect(badge.getBoundingClientRect().left).toBeLessThan(
      city.getBoundingClientRect().right,
    )
  },
}

/** A very long name stops at two lines; a museum with no city keeps its name level with the others. */
export const NameLayout: Story = {
  play: async () => {
    const dialog = await openSwitch()
    const long = dialog.getByText(/^Pinacoteca Nazionale/)
    await expect(long.getBoundingClientRect().height).toBeLessThan(
      2.5 * parseFloat(getComputedStyle(long).lineHeight),
    )
    /** From the row's top edge to its name. */
    const nameTop = (name: string) => {
      const label = dialog.getByText(name)
      return (
        label.getBoundingClientRect().top - label.closest('button')!.getBoundingClientRect().top
      )
    }
    await expect(nameTop('Museo senza città')).toBeCloseTo(nameTop('Museo Egizio'), 0)
  },
}

/** Picking a museum closes the modal and refreshes the page in its mode. */
export const PickMuseum: Story = {
  play: async () => {
    const dialog = await openSwitch()
    await userEvent.type(dialog.getByRole('textbox', { name: 'Search a museum' }), 'torino')
    await expect(dialog.queryByRole('button', { name: 'All museums' })).toBeNull()
    await userEvent.click(dialog.getByRole('button', { name: /Museo Egizio/ }))
    await waitFor(() => expect(getRouter().refresh).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  },
}

/** A museum the server no longer knows: said in the modal, which stays open. */
export const NotFound: Story = {
  parameters: {
    msw: {
      handlers: [http.post('*/api/museum-mode', () => new HttpResponse(null, { status: 404 }))],
    },
  },
  play: async () => {
    const dialog = await openSwitch()
    await userEvent.click(dialog.getByRole('button', { name: /Museo Egizio/ }))
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      'This museum was not found here.',
    )
  },
}
