import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect, screen, userEvent, waitFor } from 'storybook/test'

import {
  mockMuseumClosed,
  mockMuseumFull,
  mockMuseumMinimal,
  mockMuseumNoMedia,
  mockMuseumWithServices,
} from '@/mocks/museum.mock'
import type { Museum } from '@/payload-types'
import type { Route } from 'next'

import MuseumPage, { type MuseumEditing } from './MuseumPage'
import { serverComponentStory } from '@/mocks/server-component'
import { expectBackRowGap } from '@/mocks/back-row-gap'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
// Flat Museum args keep one control per field in the addon panel.
// The wrapper maps them back to the component's { museum } props,
// so MuseumPage.tsx itself stays a correct App Router Server Component.
// `editing` says who is looking (absent: a signed-out visitor).
const MuseumPageStory = serverComponentStory(
  ({ editing, ...museum }: Museum & { editing?: MuseumEditing }) =>
    MuseumPage({ museum, editing, navigationHref: '/en/museum/m/navigation' as Route }),
)

/** Someone signed in, without a role in the museum. */
const visitorAuthor: MuseumEditing = {
  lng: 'en',
  canEditDetails: false,
  canManageMap: false,
  isSignedIn: true,
  source: { ...mockMuseumWithServices, descriptionHTML: '' },
}

const meta = {
  title: 'Frontend/Museum/MuseumPage',
  ...MuseumPageStory,
  tags: ['autodocs'],
} satisfies Meta<typeof MuseumPageStory.component>

export default meta
type Story = StoryObj<typeof meta>

export const Full: Story = {
  args: { ...mockMuseumFull },
  play: async ({ canvas, canvasElement }) => {
    // Regression guard: museum.objects must reach the carousel populated
    await expect(canvas.findByText('Anfora a figure rosse')).resolves.toBeTruthy()
    // Share sits in the title row, as on the tour page.
    await expect(canvas.findByRole('button', { name: 'Share' })).resolves.toBeTruthy()
    // The reference the other detail pages align to (BACK_ROW_GAP).
    await expectBackRowGap(canvasElement)
  },
}

export const Minimal: Story = {
  args: { ...mockMuseumMinimal },
}

export const NoMedia: Story = {
  args: { ...mockMuseumNoMedia },
}

export const Closed: Story = {
  args: { ...mockMuseumClosed },
}

export const WithServices: Story = {
  args: { ...mockMuseumWithServices },
  play: async ({ canvas }) => {
    // Facts in a named list, never buttons; a signed-out visitor gets no tools.
    await expect(canvas.findByRole('list', { name: 'Services' })).resolves.toBeTruthy()
    await expect(canvas.queryByRole('button', { name: 'Toilets' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: /^(Manage|Create)$/ })).toBeNull()
  },
}

/** Any signed-in visitor can create, and sees nothing of the museum's management. */
export const VisitorAuthor: Story = {
  args: { ...mockMuseumWithServices, editing: visitorAuthor },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Create' }))
    const panel = await screen.findByRole('dialog', { name: mockMuseumWithServices.name })
    await waitFor(() => expect(panel).toBeVisible())
    // Regression: "Add content" dropped the museum, so the form's object
    // picker listed every museum's works.
    for (const [name, path] of [
      [/^New tour/, 'tour/new'],
      [/^New content/, 'content/new'],
    ] as const) {
      await expect(screen.getByRole('link', { name })).toHaveAttribute(
        'href',
        `/en/${path}?museum=${mockMuseumWithServices.id}`,
      )
    }
    await expect(screen.queryByText('Museum management')).toBeNull()
  },
}

/** Curators and the director: creating and managing, in two named groups. */
export const Curator: Story = {
  args: { ...mockMuseumWithServices, editing: { ...visitorAuthor, canManageMap: true } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Manage' }))
    await expect(screen.findByRole('heading', { name: 'Create' })).resolves.toBeTruthy()
    await expect(screen.getByRole('heading', { name: 'Museum management' })).toBeTruthy()
    await expect(screen.getByRole('link', { name: /^Edit map/ })).toBeTruthy()
    await expect(screen.getByRole('link', { name: /^Staff/ })).toBeTruthy()
    await expect(screen.getByRole('link', { name: /^QR labels/ })).toHaveAttribute('download')
  },
}
