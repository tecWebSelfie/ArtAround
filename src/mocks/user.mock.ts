/**
 * Storybook/test fixtures: typed `User`, `Role` and museum membership documents for
 * the profile, permissions and editing stories.
 */

import type { Museum, Role, User, UserMuseumMembership } from '@/payload-types'
import type { MuseumRole } from '@/fields/MuseumFunction'

import {
  MUSEUM_FUNCTION_CURATOR,
  MUSEUM_FUNCTION_DIRECTOR,
  MUSEUM_FUNCTION_NONE,
  MUSEUM_FUNCTION_VERIFIED,
} from '@/fields/MuseumFunction'
import {
  mockContentMinimal,
  mockContentSecond,
  mockContentThird,
  mockContentsList,
} from '@/mocks/content.mock'
import { mockMuseumBrera, mockMuseumMinimal, mockMuseumUffizi } from '@/mocks/museum.mock'
import { mockTourMinimal, mockTourSecond } from '@/mocks/tour.mock'

const TIMESTAMP = '2026-01-15T10:00:00.000Z'

export function mockRole(overrides?: Partial<Role>): Role {
  return {
    id: 'role-001',
    code: 'curator',
    name: 'Curator',
    description: 'Manages museums and objects.',
    status: 'active',
    dataScope: 'own',
    museumFunction: MUSEUM_FUNCTION_CURATOR,
    updatedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    ...overrides,
  }
}

export const mockRoleCurator: Role = mockRole()

export const mockRoleUser: Role = mockRole({
  id: 'role-003',
  code: 'User',
  name: 'User',
  description: 'A logged in user, who can also create its own content and share it.',
  dataScope: 'own',
  museumFunction: MUSEUM_FUNCTION_NONE,
})

export const mockRoleDirector: Role = mockRole({
  id: 'role-004',
  code: 'Director',
  name: 'Director',
  description: 'A Museum director. He/Her owns the museum',
  dataScope: 'all',
  museumFunction: MUSEUM_FUNCTION_DIRECTOR,
})

export const mockRoleInactive: Role = mockRole({
  id: 'role-002',
  code: 'viewer',
  name: 'Viewer',
  status: 'inactive',
  dataScope: 'all',
  museumFunction: MUSEUM_FUNCTION_NONE,
})

// Mirrors the `name` group on the users collection: `fullName` is a virtual
// field derived by an afterRead hook from firstName + lastName.
function mockName(firstName: string, lastName: string): User['name'] {
  return {
    firstName,
    lastName,
    fullName: [firstName, lastName].filter(Boolean).join(' '),
  }
}

function baseUser(): User {
  return {
    id: 'user-001',
    username: 'giulia.rossi',
    email: 'giulia.rossi@example.com',
    collection: 'users',
    roles: [],
    isSuperAdmin: false,
    name: mockName('Giulia', 'Rossi'),
    updatedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    bio: 'User bio goes here. It can be a short description of the user, their interests, or any other relevant information.',
  }
}

export function createUser(overrides?: Partial<User>): User {
  return { ...baseUser(), ...overrides }
}

// Mirrors a `user-museum-memberships` row: links a user to a museum with a
// per-museum role. `user` stays an ID string (unpopulated side is enough for
// the join-docs mapping in UserBadges), while museum is populated.
function mockMembership(
  id: string,
  userId: string,
  role: MuseumRole,
  museum: Museum,
): UserMuseumMembership {
  return {
    id,
    user: userId,
    role,
    museum,
    updatedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
  }
}

// The per-museum verified badge is a membership too (role = verified).
function mockVerifiedAt(userId: string, museum: Museum): UserMuseumMembership {
  return mockMembership(
    `membership-verified-${museum.id}-${userId}`,
    userId,
    MUSEUM_FUNCTION_VERIFIED,
    museum,
  )
}

export const mockUserMinimal: User = createUser()

export const mockUserFull: User = createUser({
  id: 'user-full-001',
  username: 'mario.bianchi',
  email: 'mario.bianchi@example.com',
  isSuperAdmin: true,
  roles: [mockRoleCurator],
  name: mockName('Mario', 'Bianchi'),
  avatar: {
    id: 'avatar-001',
    alt: 'Ritratto di Mario Bianchi',
    updatedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    // Local asset served from public/: remote photos would break offline and make
    // the visual-regression baselines depend on the network.
    url: '/icons/collection.webp',
    filename: 'mario-bianchi.jpg',
    mimeType: 'image/jpeg',
    width: 512,
    height: 512,
  },
  parentPath: '/user-001',
  authoredTours: {
    docs: [mockTourMinimal, { ...mockTourSecond, title: 'I segreti del Colosseo' }],
  },
  authoredContents: { docs: [mockContentMinimal, mockContentThird] },
})

export const mockUserNoEmail: User = createUser({
  id: 'user-noemail-001',
  username: 'walk-in-visitor',
  email: null,
  name: mockName('Walk-in', 'Visitor'),
})

// Verified creator: verified by a museum, no staff role.
// Renders the verified badge but no curator badge.
export const mockUserVerifiedCreator: User = createUser({
  id: 'user-creator-001',
  username: 'elena.verdi',
  email: 'elena.verdi@example.com',
  roles: [mockRoleUser],
  name: mockName('Elena', 'Verdi'),
  authoredContents: { docs: [mockContentMinimal] },
  verifiedAt: { docs: [mockVerifiedAt('user-creator-001', mockMuseumMinimal)] },
  highestStatus: 'verified',
})

// Verified by a museum through authored contents alone: no roles, not a
// super-admin. The badge is driven by a verified membership.
export const mockUserAuthor: User = createUser({
  id: 'user-author-001',
  username: 'paolo.neri',
  email: 'paolo.neri@example.com',
  roles: [],
  name: mockName('Paolo', 'Neri'),
  authoredContents: { docs: [mockContentSecond] },
  verifiedAt: { docs: [mockVerifiedAt('user-author-001', mockMuseumMinimal)] },
  highestStatus: 'verified',
  avatar: {
    id: 'avatar-002',
    alt: 'Ritratto di Paolo Neri',
    updatedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    url: '/icons/collection.webp',
    filename: 'paolo-neri.jpg',
    mimeType: 'image/jpeg',
    width: 512,
    height: 512,
  },
})

// Curator of two museums: renders one curator badge per museum.
export const mockUserCurator: User = createUser({
  id: 'user-curator-001',
  username: 'sara.blu',
  email: 'sara.blu@example.com',
  roles: [mockRoleCurator],
  name: mockName('Sara', 'Blu'),
  curatorOf: {
    docs: [
      mockMembership(
        'membership-curator-uffizi',
        'user-curator-001',
        MUSEUM_FUNCTION_CURATOR,
        mockMuseumUffizi,
      ),
      mockMembership(
        'membership-curator-brera',
        'user-curator-001',
        MUSEUM_FUNCTION_CURATOR,
        mockMuseumBrera,
      ),
    ],
    hasNextPage: false,
  },
  verifiedAt: { docs: [mockVerifiedAt('user-curator-001', mockMuseumUffizi)] },
  highestStatus: 'curator',
})

// Curator whose memberships never resolved (IDs only): renders the generic
// Curator badge instead of per-museum badges.
export const mockUserCuratorUnpopulated: User = createUser({
  id: 'user-curator-unpop-001',
  username: 'sara.blu.unpop',
  email: 'sara.blu.unpop@example.com',
  roles: [mockRoleCurator],
  name: mockName('Sara', 'Blu'),
  curatorOf: {
    docs: ['membership-unknown'],
    hasNextPage: false,
  },
  highestStatus: 'curator',
})

// Director: curation rights like a curator, exercised with a museum list.
export const mockUserDirector: User = createUser({
  id: 'user-director-001',
  username: 'luca.grigi',
  email: 'luca.grigi@example.com',
  roles: [mockRoleDirector],
  name: mockName('Luca', 'Grigi'),
  directorOf: {
    docs: [
      mockMembership(
        'membership-director-minimal',
        'user-director-001',
        MUSEUM_FUNCTION_DIRECTOR,
        mockMuseumMinimal,
      ),
    ],
    hasNextPage: false,
  },
  verifiedAt: { docs: [mockVerifiedAt('user-director-001', mockMuseumMinimal)] },
  highestStatus: 'director',
})

// Inactive roles grant nothing: no badges, empty contents.
export const mockUserInactiveRole: User = createUser({
  id: 'user-inactive-001',
  username: 'anna.gialli',
  email: 'anna.gialli@example.com',
  roles: [mockRoleInactive],
  name: mockName('Anna', 'Gialli'),
})

// Unpopulated relationship IDs degrade gracefully: no badges, empty contents.
export const mockUserUnpopulatedRefs: User = createUser({
  id: 'user-unpop-001',
  username: 'ghost.refs',
  email: 'ghost.refs@example.com',
  roles: ['role-unknown'],
  name: mockName('Ghost', 'Refs'),
  authoredContents: { docs: ['content-unknown'] },
})

// Prolific author: several authored contents in the contents tab.
export const mockUserManyContents: User = createUser({
  id: 'user-prolific-001',
  username: 'marco.prolifico',
  email: 'marco.prolifico@example.com',
  roles: [mockRoleUser],
  name: mockName('Marco', 'Prolifico'),
  authoredContents: { docs: mockContentsList },
})
