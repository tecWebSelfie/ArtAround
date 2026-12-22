import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect, waitFor } from 'storybook/test'

import { mockContentMinimal, mockContentSecond, mockContentThird } from '@/mocks/content.mock'
import { mockMuseumBrera, mockMuseumMinimal, mockMuseumUffizi } from '@/mocks/museum.mock'
import { mockTourMinimal } from '@/mocks/tour.mock'
import type { Tour, User } from '@/payload-types'
import {
  mockUserAuthor,
  mockUserCurator,
  mockUserCuratorUnpopulated,
  mockUserDirector,
  mockUserFull,
  mockUserInactiveRole,
  mockUserManyContents,
  mockUserMinimal,
  mockUserNoEmail,
  mockUserUnpopulatedRefs,
  mockUserVerifiedCreator,
} from '@/mocks/user.mock'

import { UserPage } from './UserPage'
import { serverComponentStory } from '@/mocks/server-component'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
// Flat User args keep one control per field in the addon panel; the wrapper
// maps them back to the component's { user } prop, so UserPage.tsx itself
// stays a correct App Router Server Component.
type UserPageStoryProps = User & {
  /** Museum mode: the profile's "This museum / All museums" filter. */
  museumFilter?: { name: string; museumOnly: boolean }
  /** The owner's own profile, with their tours that have no visitable stop. */
  isSelf?: boolean
  needsFixingTours?: Tour[]
}

const UserPageStory = serverComponentStory(
  ({ museumFilter, isSelf, needsFixingTours, ...user }: UserPageStoryProps) =>
    UserPage({ user, museumFilter, isSelf, needsFixingTours }),
)

const meta = {
  title: 'Frontend/User/UserPage',
  ...UserPageStory,
  tags: ['autodocs'],
} satisfies Meta<typeof UserPageStory.component>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...mockUserMinimal },
  play: async ({ canvas }) => {
    // The page title must show the user's derived full name.
    await expect(
      canvas.findByRole('heading', { name: mockUserMinimal.name.fullName }),
    ).resolves.toBeTruthy()
    // Anyone can share a profile, from the identity row.
    await expect(canvas.findByRole('button', { name: 'Share' })).resolves.toBeTruthy()
  },
}

/** No bio: the page says so itself (the field no longer stores a placeholder). */
export const NoBio: Story = {
  args: { ...mockUserMinimal, bio: null },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('No bio yet')).resolves.toBeTruthy()
  },
}

/**
 * A bio keeps the paragraphs its author typed, and a long link breaks inside
 * the column instead of running under the tabs and out of the page.
 */
export const LongLinkInBio: Story = {
  args: { ...mockUserMinimal, bio: `Hello\n\nhttps://example.org/${'portfolio'.repeat(30)}` },
  play: async ({ canvas }) => {
    const bio = await canvas.findByText(/^Hello/)
    await expect(bio.scrollWidth).toBeLessThanOrEqual(bio.clientWidth)
    await expect(getComputedStyle(bio).whiteSpace).toBe('pre-line')
  },
}

export const Full: Story = {
  args: { ...mockUserFull },
  play: async ({ canvas }) => {
    // Avatar must carry the full name as its accessible name.
    await expect(
      canvas.findByRole('img', { name: mockUserFull.name.fullName }),
    ).resolves.toBeTruthy()
    // Both carousels are populated: tours and contents render their titles.
    await expect(canvas.findByText(mockTourMinimal.title)).resolves.toBeTruthy()
    await expect(canvas.findByText('I segreti del Colosseo')).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentMinimal.title)).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentThird.title)).resolves.toBeTruthy()
  },
}

/** The owner's profile lists their tours with no visitable stop, flagged for fixing. */
export const OwnToursNeedFixing: Story = {
  args: {
    ...mockUserFull,
    isSelf: true,
    needsFixingTours: [{ ...mockTourMinimal, id: 'tour-empty', title: 'Tour senza tappe' }],
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('Tour senza tappe')).resolves.toBeTruthy()
    // The badge names the state; the card leads to the editor.
    await expect(canvas.findAllByText('Needs fixing')).resolves.toHaveLength(2)
    await expect(canvas.findByRole('link', { name: /Tour senza tappe/ })).resolves.toHaveAttribute(
      'href',
      expect.stringMatching(/\/tour\/tour-empty\/edit$/),
    )
  },
}

export const NoEmail: Story = {
  args: { ...mockUserNoEmail },
}

export const VerifiedCreator: Story = {
  args: { ...mockUserVerifiedCreator },
  play: async ({ canvas }) => {
    // Active creator role: verified badge plus the authored content, no curator badge.
    await expect(canvas.findByText('Verified creator')).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentMinimal.title)).resolves.toBeTruthy()
    await expect(canvas.queryByText('Curator')).toBeNull()
  },
}

export const AuthorVerifiedByContents: Story = {
  args: { ...mockUserAuthor },
  play: async ({ canvas }) => {
    // No roles at all: verified through authored contents alone.
    await expect(
      canvas.findByRole('img', { name: mockUserAuthor.name.fullName }),
    ).resolves.toBeTruthy()
    await expect(canvas.findByText('Verified creator')).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentSecond.title)).resolves.toBeTruthy()
    await expect(canvas.queryByText('Curator')).toBeNull()
  },
}

export const CuratorWithMuseums: Story = {
  args: { ...mockUserCurator },
  play: async ({ canvas }) => {
    // One curator badge per museum, plus the verified badge. Per-museum
    // badges replace the generic Curator badge entirely (inactive tab panels
    // are unmounted, so the info-tab Roles row is not in the DOM).
    await expect(canvas.findByText('Verified creator')).resolves.toBeTruthy()
    await expect(canvas.findByText(mockMuseumUffizi.name)).resolves.toBeTruthy()
    await expect(canvas.findByText(mockMuseumBrera.name)).resolves.toBeTruthy()
    await expect(canvas.queryByText('Curator')).toBeNull()
  },
}

export const DirectorWithMuseum: Story = {
  args: { ...mockUserDirector },
  play: async ({ canvas }) => {
    // Directors hold curation rights just like curators.
    await expect(canvas.findByText(mockMuseumMinimal.name)).resolves.toBeTruthy()
  },
}

export const CuratorMuseumsUnpopulated: Story = {
  args: { ...mockUserCuratorUnpopulated },
  play: async ({ canvas }) => {
    // Unpopulated museum IDs fall back to the generic Curator badge, the only
    // 'Curator' text on screen (inactive tab panels are unmounted).
    await waitFor(() => expect(canvas.getAllByText('Curator')).toHaveLength(1))
  },
}

export const InactiveRole: Story = {
  args: { ...mockUserInactiveRole },
  play: async ({ canvas }) => {
    // Inactive roles grant nothing: no badges at all.
    await expect(
      canvas.findByRole('heading', { name: mockUserInactiveRole.name.fullName }),
    ).resolves.toBeTruthy()
    await expect(canvas.queryByText('Verified creator')).toBeNull()
    await expect(canvas.queryByText('Curator')).toBeNull()
  },
}

export const UnpopulatedReferences: Story = {
  args: { ...mockUserUnpopulatedRefs },
  play: async ({ canvas }) => {
    // String IDs are un-populated relations: empty state instead of a crash.
    await expect(
      canvas.findByRole('heading', { name: 'Contents' }, { timeout: 5000 }),
    ).resolves.toBeTruthy()
    await expect(canvas.queryByText('Verified creator')).toBeNull()
  },
}

export const ManyContents: Story = {
  args: { ...mockUserManyContents },
  play: async ({ canvas }) => {
    // Every authored content renders in the contents tab.
    await expect(canvas.findByText(mockContentMinimal.title)).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentSecond.title)).resolves.toBeTruthy()
    await expect(canvas.findByText(mockContentThird.title)).resolves.toBeTruthy()
  },
}

/**
 * Museum mode with the filter on and nothing made at this museum: the
 * visible filter, and empty sections that name the museum instead of
 * claiming the person has made nothing.
 */
export const MuseumFilterEmpty: Story = {
  args: {
    ...mockUserMinimal,
    museumFilter: { name: mockMuseumBrera.name, museumOnly: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('radiogroup')).resolves.toBeTruthy()
    await expect(canvas.findByText(`No tours at ${mockMuseumBrera.name}`)).resolves.toBeTruthy()
  },
}
