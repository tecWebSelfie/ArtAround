import { mockMuseumFull } from '@/mocks/museum.mock'
import { positionPromptKey, positionPromptStore } from '../hooks/use-tour-navigation'
import { mockContentsList } from '@/mocks/content.mock'
import { mockTourFull } from '@/mocks/tour.mock'
import {
  createRouteMuseum,
  createTwoFloorMuseum,
  pascalModelHandler,
  routeCatalog,
} from '@/mocks/tour-navigation.mock'
import { visitableTour } from '@/features/tour-navigation/lib/tour-navigation'
import { AppShell } from '@mantine/core'
import { spotlight } from '@mantine/spotlight'
import { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { expect, screen, userEvent, waitFor, within } from 'storybook/test'
import { Notifications } from '@mantine/notifications'
import { TourNavigationPage } from './TourNavigation'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'

const meta = {
  title: 'Frontend/Navigator/TourNavigation',
  component: TourNavigationPage,
  parameters: {
    layout: 'fullscreen',
    // The live WebGL map never renders two identical frames in a row.
    visual: { disable: true },
    // The markers' model from our own files, never from Pascal's CDN.
    msw: { handlers: [pascalModelHandler] },
  },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        {/* Nearby suggestions and assistant replies are notifications. */}
        <Notifications />
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  render: (args) => (
    <AppShell header={{ height: 'auto', offset: false }} footer={{ height: 64, offset: true }}>
      <TourNavigationPage {...args} />
    </AppShell>
  ),
} satisfies Meta<typeof TourNavigationPage>

export default meta

type Story = StoryObj<typeof meta>

// Root-relative on purpose: Pascal's asset schema only accepts `/path`, https
// or http://localhost, so an absolute URL built from `window.location.origin`
// fails at module load when Storybook is served from another host (e.g. Loki's
// Docker Chrome reaching it via host.docker.internal) and breaks every story.
const ROUTE_MODEL_URL = '/models/exitEntrance.glb'

// The tour's stops are about the route museum's two placed objects (the
// catalog lists them, as `objects.contents` does), so every stop is visitable.
// Stops alternate between the two objects, starting from the gallery one.
const visitableRouteCatalog = routeCatalog.map((object, objectIndex) => ({
  ...object,
  contents: [
    ...object.contents,
    ...mockContentsList
      .filter((_, stop) => stop % 2 !== objectIndex)
      .map(({ id, title }) => ({ id, title })),
  ],
}))

export const Default: Story = {
  args: {
    scope: { kind: 'tour', tour: { ...mockTourFull, museum: mockMuseumFull }, step: 0 },
    // A map where the tour's works are placed: every stop can be visited.
    museum: createRouteMuseum(ROUTE_MODEL_URL),
    catalog: visitableRouteCatalog,
  },
  play: async ({ canvas }) => {
    // The progress bar's bookends: "Start" over the tour's entrance (the
    // map's only one, nearest the first stop), and "End" for a tour without
    // a quiz, which only marks the finish and can't be selected.
    await expect(canvas.getByText('Start')).toBeVisible()
    await expect(canvas.getByText('Entrance')).toBeVisible()
    // Plain text, not a button: there is nothing to open.
    const end = canvas.getByText('End')
    await expect(end).toBeVisible()
    await expect(end.closest('button')).toBeNull()
  },
}

/**
 * The landing on a museum with an entrance upstairs: the ground floor's
 * entrance is a pin on the map, the north entrance on the first floor waits
 * at the map's edge with its floor, and either one sets the start.
 */
export const EntranceOnAnotherFloor: Story = {
  args: { ...Default.args, museum: createTwoFloorMuseum(ROUTE_MODEL_URL) },
  play: async ({ canvas }) => {
    // The chip needs only the loaded scene graph (floors are its levels),
    // not the built meshes the pins wait for.
    const north = await canvas.findByRole(
      'button',
      { name: 'North entrance · Floor 1' },
      { timeout: 30_000 },
    )
    await expect(north).toBeVisible()
    // Picking it sets the start, as a pin does.
    await userEvent.click(north)
    await expect(getRouter().replace).toHaveBeenCalledWith(
      expect.stringContaining('at=exitEntrance_route_north'),
      expect.anything(),
    )
  },
}

/**
 * The map labels only the rooms of the floor it shows: the upper gallery's
 * name appears once the visitor switches to the first floor. Regression: the
 * names of every floor's rooms (and the destination's, on another floor)
 * floated over the floor shown.
 */
export const RoomLabelsOfTheShownFloor: Story = {
  args: EntranceOnAnotherFloor.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const labels = () =>
      [...canvasElement.querySelectorAll('[data-map-label="room"]')].map((el) => el.textContent)
    // Room labels wait for the built scene, the floor switch only for levels.
    const floors = await canvas.findByRole('button', { name: /^Floors:/ }, { timeout: 30_000 })
    await waitFor(() => expect(labels()).toContain('West hall'), { timeout: 30_000 })
    await expect(labels()).not.toContain('Upper gallery')
    await userEvent.click(floors)
    await userEvent.click(await screen.findByRole('menuitemradio', { name: /Floor 1/ }))
    await waitFor(() => expect(labels()).toContain('Upper gallery'))
    await expect(labels()).not.toContain('West hall')
  },
}

/**
 * "Where are you starting from?" folded ("Hide"): the dock is whole again,
 * so the visitor can still search, scan or ask the guide. Regression: it
 * stayed the question alone, with no voice and no search.
 */
export const QuestionFolded: Story = {
  beforeEach: () => {
    positionPromptStore.save(positionPromptKey(mockMuseumFull.id), false)
    return () => positionPromptStore.save(positionPromptKey(mockMuseumFull.id), null)
  },
  args: { ...Default.args, museum: { ...mockMuseumFull, map: null } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('button', { name: /^Search$/ })).toBeVisible()
  },
}

export const RouteBetweenObjects: Story = {
  args: Default.args,
  parameters: {
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          // Museum-owned tour URL: `/museum/[id]/navigation/tour/[tourId]/[stepId]`.
          ['id', mockMuseumFull.id],
          ['tourId', mockTourFull.id],
          ['stepId', '0'],
        ],
        query: { at: 'route-start', to: 'route-end' },
      },
    },
  },
}

export const WheelchairRoute: Story = {
  ...RouteBetweenObjects,
  parameters: {
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          // Museum-owned tour URL: `/museum/[id]/navigation/tour/[tourId]/[stepId]`.
          ['id', mockMuseumFull.id],
          ['tourId', mockTourFull.id],
          ['stepId', '0'],
        ],
        query: { at: 'route-start', to: 'route-end', mobility: 'wheelchair' },
      },
    },
  },
  play: async ({ canvas }) => {
    // The wheelchair route is on the overlay's services rail, in sight.
    const services = within(await canvas.findByRole('group', { name: 'Services' }))
    await expect(services.getByRole('button', { name: 'Wheelchair route' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  },
}

export const WheelchairRouteWithoutWheelchairMesh: Story = {
  ...RouteBetweenObjects,
  args: {
    ...RouteBetweenObjects.args,
    museum: {
      ...createRouteMuseum(ROUTE_MODEL_URL),
      navMeshWheelchair: undefined,
    },
  },
  parameters: {
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          // Museum-owned tour URL: `/museum/[id]/navigation/tour/[tourId]/[stepId]`.
          ['id', mockMuseumFull.id],
          ['tourId', mockTourFull.id],
          ['stepId', '0'],
        ],
        query: { at: 'route-start', to: 'route-end', mobility: 'wheelchair' },
      },
    },
  },
  play: async ({ canvas }) => {
    // Without a wheelchair mesh the toggle is not offered at all (rather than
    // shown disabled), and a shared `mobility=wheelchair` URL falls back to
    // the standard route.
    await expect(canvas.findByRole('button', { name: 'Search' })).resolves.toBeTruthy()
    const services = within(await canvas.findByRole('group', { name: 'Services' }))
    await expect(services.queryByRole('button', { name: 'Wheelchair route' })).toBeNull()
  },
}

/** Directions built from the route and the map's rooms, in the navbar. */
export const RouteDirections: Story = {
  ...RouteBetweenObjects,
  // Needs a computed route, and the headless test browser never finishes
  // loading the WebGPU map: preview it in Storybook. The logic is unit-tested
  // in tests/int/tour-guidance.int.spec.ts.
  tags: ['!test'],
  play: async ({ canvas }) => {
    await expect(
      canvas.findByText('Start in West hall', {}, { timeout: 45_000 }),
    ).resolves.toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Next step' }))
    await expect(canvas.getByText(/into East hall/)).toBeVisible()
  },
}

/**
 * Opted in to suggestions: the confirmed position is in the West hall, so its
 * object's off-tour content is suggested once, with Open / Go there.
 */
export const NearbySuggestion: Story = {
  ...RouteBetweenObjects,
  // Needs a computed route, and the headless test browser never finishes
  // loading the WebGPU map: preview it in Storybook. The logic is unit-tested
  // in tests/int/tour-guidance.int.spec.ts.
  tags: ['!test'],
  beforeEach: () => {
    localStorage.setItem('aa-nearby-suggestions', 'true')
    return () => localStorage.removeItem('aa-nearby-suggestions')
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await expect(
      body.findByText('Nearby in West hall', {}, { timeout: 45_000 }),
    ).resolves.toBeVisible()
    await expect(body.getByText('How the hall was built')).toBeVisible()
    await expect(body.getByRole('button', { name: 'Go there' })).toBeVisible()
  },
}

/**
 * Simulated GPS with suggestions on: the D-pad moves the progress dot along
 * the route, advancing the step. Each arrow also turns the simulated compass;
 * facing a nearby work shows a live next-stop/discovery notice. Room history
 * remains available in search without stacking a second notification.
 */
export const SimulatedGps: Story = {
  ...RouteBetweenObjects,
  tags: ['!test'],
  beforeEach: () => {
    localStorage.setItem('aa-gps', '"simulated"')
    localStorage.setItem('aa-nearby-suggestions', 'true')
    return () => {
      localStorage.removeItem('aa-gps')
      localStorage.removeItem('aa-nearby-suggestions')
    }
  },
}

/** The microphone button sits, off, at the right of the navbar until the visitor opts in. */
export const AssistantOff: Story = {
  ...RouteBetweenObjects,
  parameters: {
    nextjs: {
      navigation: {
        ...RouteBetweenObjects.parameters?.nextjs?.navigation,
        // A position and no destination chosen: the dock's way forward is
        // the next stop (with one, it is "I'm here", see NavigationDock).
        query: { at: 'route-start' },
      },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Turn on the voice assistant' })).toBeVisible()
    // The dock's way forward, once the visitor has a position.
    await expect(canvas.getByRole('button', { name: /^Open stop \d+$/ })).toBeVisible()
  },
}

export const NoMap: Story = {
  args: { ...Default.args, museum: { ...mockMuseumFull, map: null } },
  // No map, so the navigation chrome can be screenshotted.
  parameters: { visual: { disable: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Map not available')).toBeVisible()
  },
}

export const Completed: Story = {
  args: {
    ...Default.args,
    scope: {
      kind: 'tour',
      tour: { ...mockTourFull, museum: mockMuseumFull },
      step: mockTourFull.contents.length,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Tour completed')).toBeVisible()
  },
}

/**
 * A tour with a quiz ends on "Quiz" instead of "End", and that stop opens it:
 * it stays a button (the End/Quiz bookend is one timeline stop, selectable
 * only with a quiz).
 */
export const CompletedWithQuiz: Story = {
  args: {
    ...Completed.args,
    scope: {
      kind: 'tour',
      tour: { ...mockTourFull, museum: mockMuseumFull, quiz: { questions: ['question-1'] } },
      step: mockTourFull.contents.length,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText('End')).toBeNull()
    const quiz = canvas.getByText('Quiz').closest('button')
    await expect(quiz).not.toBeNull()
    await expect(quiz).toBeEnabled()
    // The dock offers it too, where the next stop was.
    await expect(canvas.getByRole('link', { name: 'Take the quiz' })).toBeVisible()
  },
}

/**
 * Free navigation (`/museum/[id]/navigation`): the header names the museum,
 * there is no tour progress or default destination, and the empty Spotlight
 * leads with the museum's tours.
 */
export const FreeNavigation: Story = {
  // Spotlight's store is global: close the search this story opens, or the
  // next story in the file starts with its dialog still on screen.
  beforeEach: () => {
    // "Where are you?" opens afresh: a previous run folded it in this tab.
    positionPromptStore.save(positionPromptKey(mockMuseumFull.id), null)
    return () => spotlight.close()
  },
  args: {
    scope: { kind: 'free', museumId: mockMuseumFull.id },
    museum: { ...mockMuseumFull, map: null },
    catalog: [],
    tours: [
      {
        id: mockTourFull.id,
        title: mockTourFull.title,
        stops: mockTourFull.contents.length,
        canStart: true,
      },
      { id: 'locked-tour', title: 'Paid tour', stops: 2, canStart: false },
    ],
  },
  parameters: {
    visual: { disable: false },
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          ['id', mockMuseumFull.id],
        ],
      },
    },
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('Free visit')).toBeVisible()
    await expect(canvas.queryByLabelText('Tour progress')).toBeNull()
    // Directions ask for a start before an end: with no position yet, the
    // dock is only "Where are you?" (DirectionsBar's "no-position" state, the
    // Start-First Rule); this mock map has no entrance marker (no pins), and
    // this browser can't scan, so it offers search.
    const prompt = canvas.getByRole('region', { name: 'Where are you starting from?' })
    await expect(prompt).toBeVisible()
    // Nothing competes with the question: no voice, no find group.
    await expect(canvas.queryByRole('button', { name: 'Search' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Turn on the voice assistant' })).toBeNull()
    // The prompt's search lists the museum's startable tours first.
    await userEvent.click(
      within(prompt).getByRole('button', { name: 'Pick the work in front of you' }),
    )
    const body = within(canvasElement.ownerDocument.body)
    await expect(body.findByRole('button', { name: mockTourFull.title })).resolves.toBeVisible()
    await expect(body.queryByRole('button', { name: 'Paid tour' })).toBeNull()
  },
}

/**
 * A tour with a stop whose work is no longer on the map (the second one):
 * navigation drops it before the visitor sees anything (`visitableTour`), so
 * the header counts the two visitable stops, the stepper never lists the
 * missing one, and there is no "Skipped" badge or blocking modal.
 */
const stopCatalog = routeCatalog.map((object, index) => ({
  ...object,
  // The first and third stops are listed on the map's objects; the second is not.
  contents: [
    ...object.contents,
    { id: mockContentsList[index * 2]!.id, title: mockContentsList[index * 2]!.title },
  ],
}))
// Its own tour id: the stops every other story showed are kept per tour in
// sessionStorage (RemovedStopsModal), and a story still settling when this one
// starts could otherwise write them back and raise "a stop left the tour".
const visitableStopsTour = visitableTour(
  { ...mockTourFull, id: 'tour-with-unavailable-stop', museum: mockMuseumFull },
  stopCatalog,
  new Set(routeCatalog.map(({ id }) => id)),
)

export const UnavailableStop: Story = {
  ...RouteBetweenObjects,
  args: {
    ...RouteBetweenObjects.args,
    scope: { kind: 'tour', tour: visitableStopsTour, step: 0 },
    catalog: stopCatalog,
  },
  parameters: {
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          // Museum-owned tour URL: `/museum/[id]/navigation/tour/[tourId]/[stepId]`.
          ['id', mockMuseumFull.id],
          ['tourId', visitableStopsTour.id],
          ['stepId', '0'],
        ],
        query: { at: 'route-start' },
      },
    },
  },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await expect(canvas.getByText(/Stop 1 of 2/)).toBeVisible()
    await expect(canvas.getByText(mockContentsList[0]!.title)).toBeVisible()
    await expect(canvas.getByText(mockContentsList[2]!.title)).toBeVisible()
    await expect(canvas.queryByText(mockContentsList[1]!.title)).toBeNull()
    await expect(canvas.queryByText('Skipped')).toBeNull()
    await expect(body.queryByRole('dialog')).toBeNull()
  },
}
