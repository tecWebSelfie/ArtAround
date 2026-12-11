/**
 * Base seed (`payload run src/seed.ts`, the `seed` bin of `payload.config.ts`): RBAC roles,
 * demo museums, catalog, tours, accounts and purchases, idempotent by natural keys.
 * Bundled into `standalone-seed.mjs` by `scripts/build-standalone-scripts.mjs` and run by the
 * deploy boot (docs/standalone-deploy.md), so it must not need `tsx` or a shell.
 */

import {
  MUSEUM_FUNCTION_CURATOR,
  MUSEUM_FUNCTION_DIRECTOR,
  MUSEUM_FUNCTION_NONE,
} from '@/fields/MuseumFunction'
import config from '@/payload.config'
import type { RequiredDataFromCollectionSlug } from 'payload'
import { getPayload } from 'payload'
import { mockMuseumFull } from './mocks/museum.mock'
import { PROJECT_ACCOUNTS } from './seed-accounts'
import { must } from '@/lib/must'
import { placeableObjectAsset } from '@/features/object-models/lib/object-assets'
import { seedCatalog } from '../scripts/seed-catalog'
import { unsetStaleJoinValues } from '../scripts/seed-legacy-data'
import { seedDemoMuseum } from '../scripts/seed-demo-museum'
import { backfillSubjectImages } from '@/tasks/importWikidataSubjects'

/**
 * Earlier seeds placed demo objects with `http://localhost:3000/models/Avatar.glb`,
 * a URL baked at seed time: on a deploy the browser fetched it from its own
 * localhost and the object never rendered. Seeded maps are otherwise never
 * rewritten (staff may have edited them), so only nodes still pointing at that
 * exact placeholder are re-pointed at the default standee; the Museums hook
 * then upgrades them to a real model where one exists. Idempotent.
 */
const LEGACY_PLACEHOLDER_MODEL = 'http://localhost:3000/models/Avatar.glb'

async function replaceLegacyPlaceholderModels(payload: Awaited<ReturnType<typeof getPayload>>) {
  const museums = await payload.find({
    collection: 'museums',
    where: { map: { exists: true } },
    pagination: false,
    depth: 0,
    select: { name: true, map: true },
  })
  for (const museum of museums.docs) {
    const map = museum.map as { nodes?: Record<string, { asset?: Record<string, unknown> }> } | null
    if (!map?.nodes) continue
    let replaced = 0
    for (const [id, node] of Object.entries(map.nodes)) {
      const asset = node.asset
      if (asset?.src !== LEGACY_PLACEHOLDER_MODEL) continue
      const standee = placeableObjectAsset({
        id: String(asset.id),
        name: typeof asset.name === 'string' ? asset.name : '',
      })
      map.nodes[id] = {
        ...node,
        asset: {
          ...asset,
          src: standee.src,
          thumbnail: standee.thumbnail,
          dimensions: standee.dimensions,
        },
      }
      replaced++
    }
    if (!replaced) continue
    await payload.update({ collection: 'museums', id: museum.id, depth: 0, data: { map } })
    console.log(`Museum "${museum.name}": ${replaced} placeholder models replaced`)
  }
}

try {
  const payload = await getPayload({ config })

  console.log('Seeding database...')
  console.log('Creating super admin user if it does not exist...')
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: 'dev@payloadcms.com' } },
    limit: 1,
  })
  let superAdminId: string | undefined =
    existing.docs[0] != null ? String(existing.docs[0].id) : undefined
  if (existing.docs.length === 0) {
    const created = await payload.create({
      collection: 'users',
      data: {
        username: 'dev',
        email: 'dev@payloadcms.com',
        password: 'test',
        isSuperAdmin: true,
        name: { firstName: 'Dev', lastName: 'Admin', fullName: 'Dev Admin' },
      },
    })
    superAdminId = String(created.id)
  } else {
    console.log('SuperAdmin user already exists, skipping')
  }

  // --- RBAC seed (values snapshotted from live MongoDB) ---
  // Collections provided by @zealamic/payload-plugin-rbac:
  // permission-actions, permission-features, permissions, roles, roles-permissions
  // All lookups are by natural key (code/name) so re-seeds are idempotent
  // and survive fresh DBs with different ObjectIds.

  const findOneBy = async (
    collection: 'permission-actions' | 'permission-features' | 'permissions' | 'roles',
    field: string,
    value: string,
  ) => {
    const res = await payload.find({
      collection,
      where: { [field]: { equals: value } },
      limit: 1,
      depth: 0,
    })
    const doc = res.docs[0] as { id: string | number } | undefined
    return doc != null ? String(doc.id) : undefined
  }

  console.log('Seeding permission-actions...')
  const permissionActionsSeed = [
    { code: 'Create', type: 'main' as const, sortOrder: 0, status: 'active' as const },
    { code: 'Read', type: 'main' as const, sortOrder: 0, status: 'active' as const },
    { code: 'Update', type: 'main' as const, sortOrder: 0, status: 'active' as const },
    { code: 'Delete', type: 'main' as const, sortOrder: 0, status: 'active' as const },
  ]
  const actionIdsByCode: Record<string, string> = {}
  for (const action of permissionActionsSeed) {
    const foundId = await findOneBy('permission-actions', 'code', action.code)
    if (foundId) {
      actionIdsByCode[action.code] = foundId
      continue
    }
    const created = await payload.create({
      collection: 'permission-actions',
      data: { ...action, ...(superAdminId ? { createdBy: superAdminId } : {}) },
    })
    actionIdsByCode[action.code] = String(created.id)
  }

  console.log('Seeding permission-features...')
  const permissionFeaturesSeed = [
    { code: 'Museum', sortOrder: 0, status: 'active' as const },
    { code: 'Content', sortOrder: 0, status: 'active' as const },
    { code: 'Object', sortOrder: 0, status: 'active' as const },
  ]
  const featureIdsByCode: Record<string, string> = {}
  for (const feature of permissionFeaturesSeed) {
    const foundId = await findOneBy('permission-features', 'code', feature.code)
    if (foundId) {
      featureIdsByCode[feature.code] = foundId
      continue
    }
    const created = await payload.create({
      collection: 'permission-features',
      data: { ...feature, ...(superAdminId ? { createdBy: superAdminId } : {}) },
    })
    featureIdsByCode[feature.code] = String(created.id)
  }

  console.log('Seeding permissions...')
  // Basic CRUD operations for every collection managed by the RBAC plugin
  // (payloadPluginRBAC targetCollections): museums, objects, contents, tours.
  // Feature codes below mirror the live DB values ('Museum', 'Content', ...).
  const crudFeatures = ['Museum', 'Content', 'Object']
  const crudActions = ['Create', 'Read', 'Update', 'Delete']
  const permissionsSeed = crudFeatures.flatMap((featureCode) =>
    crudActions.map((actionCode) => ({
      name: `${actionCode} ${featureCode}`,
      featureCode,
      actionCode,
    })),
  )
  const permissionIdsByName: Record<string, string> = {}
  for (const perm of permissionsSeed) {
    const foundId = await findOneBy('permissions', 'name', perm.name)
    if (foundId) {
      permissionIdsByName[perm.name] = foundId
      continue
    }
    const created = await payload.create({
      collection: 'permissions',
      data: {
        name: perm.name,
        permissionFeature: must(featureIdsByCode[perm.featureCode]),
        permissionAction: must(actionIdsByCode[perm.actionCode]),
        sortOrder: 0,
        status: 'active',
        ...(superAdminId ? { createdBy: superAdminId } : {}),
      },
    })
    permissionIdsByName[perm.name] = String(created.id)
  }

  console.log('Seeding roles...')
  // Director owns the museum: grant the full CRUD matrix. Curator/User get no
  // permissions by default; assign them via the admin UI as needed.
  const directorPermissions = permissionsSeed.map((perm) => perm.name)
  const buildDirectorDraft = () => {
    const draft: Record<string, boolean> = {}
    for (const permName of directorPermissions) {
      const permId = permissionIdsByName[permName]
      if (permId) draft[permId] = true
    }
    return draft
  }
  const rolesSeed = [
    {
      code: 'User',
      name: 'User',
      description: 'A logged in user, who can also create its own content and share it',
      status: 'active' as const,
      dataScope: 'own' as const,
      museumFunction: MUSEUM_FUNCTION_NONE,
    },
    {
      code: 'Curator',
      name: 'Curator',
      description: 'A museum curator',
      status: 'active' as const,
      dataScope: 'all' as const,
      museumFunction: MUSEUM_FUNCTION_CURATOR,
    },
    {
      code: 'Director',
      name: 'Director',
      description: 'A Museum director. He/Her owns the museum',
      status: 'active' as const,
      dataScope: 'all' as const,
      museumFunction: MUSEUM_FUNCTION_DIRECTOR,
    },
  ]
  const roleIdsByCode: Record<string, string> = {}
  for (const role of rolesSeed) {
    const foundId = await findOneBy('roles', 'code', role.code)
    if (foundId) {
      roleIdsByCode[role.code] = foundId
      // Keep the museum function in sync on re-seed (same policy as
      // Director's permissionMatrixDraft below): the seed owns the mapping
      // between system roles and museum functions.
      await payload.update({
        collection: 'roles',
        id: foundId,
        data: {
          museumFunction: role.museumFunction,
          ...(role.code === 'Director' ? { permissionMatrixDraft: buildDirectorDraft() } : {}),
        },
      })
      continue
    }
    const created = await payload.create({
      collection: 'roles',
      data: {
        ...role,
        ...(role.code === 'Director' ? { permissionMatrixDraft: buildDirectorDraft() } : {}),
        ...(superAdminId ? { createdBy: superAdminId } : {}),
      },
    })
    roleIdsByCode[role.code] = String(created.id)
  }

  // roles-permissions rows are auto-synced from roles.permissionMatrixDraft by
  // the plugin's syncPermissionMatrixDraftAfterChange hook, but ensure the
  // Director rows exist in case hooks were bypassed.
  console.log('Seeding roles-permissions...')
  const directorRoleId = roleIdsByCode['Director']
  if (directorRoleId) {
    for (const permName of directorPermissions) {
      const permId = permissionIdsByName[permName]
      if (!permId) continue
      const res = await payload.find({
        collection: 'roles-permissions',
        where: {
          and: [{ role: { equals: directorRoleId } }, { permission: { equals: permId } }],
        },
        limit: 1,
        depth: 0,
      })
      if (res.docs.length === 0) {
        await payload.create({
          collection: 'roles-permissions',
          data: { role: directorRoleId, permission: permId, enabled: true },
        })
      }
    }
  }

  // --- MCP dev API key (payload-mcp-api-keys) ---
  // Seeds a single `dev-mcp` key from PAYLOAD_MCP_KEY for local development.
  // Verification uses HMAC_SHA256(PAYLOAD_SECRET, rawKey) -> apiKeyIndex, so the
  // same PAYLOAD_SECRET must be used at seed time and at runtime. Passing the
  // plaintext `apiKey` + `enableAPIKey: true` to payload.create triggers the
  // standard encrypt/index hooks, same as Admin UI creation. Local API runs
  // with overrideAccess (bypass), which is required to set the `user` field
  // (create:false in the plugin collection).
  // Policy: missing env -> skip; existing `dev-mcp` label -> skip (no rotation).
  // Admin UI is source of truth for rotation; sync .env manually afterwards.
  console.log('Seeding MCP dev API key...')
  const rawMcpKey = process.env.PAYLOAD_MCP_KEY?.trim()
  if (!rawMcpKey) {
    console.log('PAYLOAD_MCP_KEY not set, skipping MCP key seed')
  } else if (!superAdminId) {
    console.log('SuperAdmin user missing, skipping MCP key seed')
  } else {
    const existingMcpKey = await payload.find({
      collection: 'payload-mcp-api-keys',
      where: { label: { equals: 'dev-mcp' } },
      limit: 1,
      depth: 0,
    })
    if (existingMcpKey.docs.length > 0) {
      console.log('MCP dev key already exists, skipping')
    } else {
      await payload.create({
        collection: 'payload-mcp-api-keys',
        data: {
          user: superAdminId,
          label: 'dev-mcp',
          description: 'Development MCP key (find+create on mcp-enabled collections)',
          museums: { find: true, create: true, update: false, delete: false },
          objects: { find: true, create: true, update: false, delete: false },
          contents: { find: true, create: true, update: false, delete: false },
          enableAPIKey: true,
          apiKey: rawMcpKey,
        },
      })
      console.log('MCP dev key created')
    }
  }

  // --- Demo content -------------------------------------------------------
  // Created in dependency order so every relation points at an existing doc:
  // users → categories → contents → objects → museums (objects placed on
  // their maps) → tours → memberships → purchases. Reverse sides (authored
  // contents/tours, museum tours/objects) are joins or derived, never written.
  // Every lookup is by natural key, so re-running the seed only adds what is
  // missing. Five documents per editorial collection keeps the catalog demo
  // realistic while staying small enough to inspect by hand.
  const findId = async (
    collection:
      'users' | 'museums' | 'objects' | 'contents' | 'tours' | 'museumCategories' | 'purchases',
    field: string,
    value: string,
  ): Promise<string | undefined> => {
    const res = await payload.find({
      collection,
      where: { [field]: { equals: value } },
      limit: 1,
      depth: 0,
    })
    return res.docs[0] != null ? String(res.docs[0].id) : undefined
  }

  console.log('Seeding project accounts...')
  // The accounts the course specification names: every seeded database must
  // let the examiners log in as authors and visitors. The catalog adds the
  // demo authors of its contents (`seedCatalog`).
  for (const user of PROJECT_ACCOUNTS) {
    if (await findId('users', 'email', user.email)) continue
    await payload.create({ collection: 'users', data: user })
    console.log(`User "${user.email}" created`)
  }

  console.log('Seeding museum categories...')
  const categorySeed = [
    {
      slug: 'arte-antica',
      name: 'Arte antica',
      featured: true,
      description: 'Collections from antiquity through the early Renaissance.',
      icon: 'landmark',
      color: '#B45309',
    },
    {
      slug: 'arte-moderna',
      name: 'Arte moderna',
      description: 'Painting and sculpture from the Renaissance to the 19th century.',
      icon: 'palette',
      color: '#7C3AED',
    },
    {
      slug: 'arte-contemporanea',
      name: 'Arte contemporanea',
      featured: true,
      description: 'Twentieth-century and contemporary art.',
      icon: 'sparkles',
      color: '#DB2777',
    },
    {
      slug: 'archeologia',
      name: 'Archeologia',
      description: 'Archaeological finds and ancient civilisations.',
      icon: 'amphora',
      color: '#0F766E',
    },
    {
      slug: 'scienza',
      name: 'Scienza',
      description: 'Science, technology and the history of ideas.',
      icon: 'atom',
      color: '#0369A1',
    },
  ] satisfies RequiredDataFromCollectionSlug<'museumCategories'>[]
  const categoryIdBySlug: Record<string, string> = {}
  for (const category of categorySeed) {
    const foundId = await findId('museumCategories', 'slug', category.slug)
    if (foundId) {
      categoryIdBySlug[category.slug] = foundId
      continue
    }
    const created = await payload.create({ collection: 'museumCategories', data: category })
    categoryIdBySlug[category.slug] = String(created.id)
    console.log(`Category "${category.slug}" created`)
  }

  console.log('Seeding the example museum...')
  // The editor tests' fixture (tests/e2e/mapeditor.e2e.spec.ts): the full story
  // museum, a complete editable scene with services and entrances/exits. It
  // has no public tours: the works older seeds stood there now belong to the
  // catalog's MArRC (`seedCatalog`). Story mocks use synthetic ids for related records, so
  // those relations are omitted and MongoDB creates real Payload records.
  const {
    id: _mockId,
    createdAt: _mockCreatedAt,
    updatedAt: _mockUpdatedAt,
    thumbnails: _mockThumbnails,
    tours: _mockTours,
    staff: _mockStaff,
    objects: _mockObjects,
    ...fullMuseumSeed
  } = mockMuseumFull
  if (!(await findId('museums', 'name', fullMuseumSeed.name))) {
    await payload.create({ collection: 'museums', data: fullMuseumSeed })
    console.log(`Museum "${fullMuseumSeed.name}" created`)
  }

  // Before any museum write: older documents Payload can no longer read back.
  await unsetStaleJoinValues(payload)
  await replaceLegacyPlaceholderModels(payload)

  console.log('Seeding the catalog of real museums...')
  // Six real museums with their works, contents, tours, demo authors and
  // photos (`scripts/seed-catalog.ts`, data in `scripts/catalog-data.ts`).
  const { userIdByEmail, contentIdByTitle, tourIdByTitle } = await seedCatalog(payload, {
    categoryIdBySlug,
  })

  console.log('Seeding demo purchases...')
  // Receipts that exercise the entitlement paths without hitting Stripe
  // (`src/access/entitlements.ts`): a direct content purchase, a tour purchase
  // that unlocks the tour's paid content, and a refund that unlocks nothing.
  // Buyers are not the authors, who can always read their own contents.
  const galileoContent = must(contentIdByTitle['Galileo and the birth of modern science'])
  const veniceContent = must(contentIdByTitle['Venice and the myth of the Serenissima'])
  const purchaseSeed = [
    {
      buyer: 'davide@example.com',
      target: { relationTo: 'contents' as const, value: galileoContent },
      unlockedContents: [galileoContent],
      productTitle: 'Galileo and the birth of modern science',
      amountCents: 499,
      status: 'paid' as const,
    },
    {
      buyer: 'chiara@example.com',
      target: {
        relationTo: 'tours' as const,
        value: must(tourIdByTitle["The halls of power in the Doge's Palace"]),
      },
      unlockedContents: [veniceContent],
      productTitle: "The halls of power in the Doge's Palace",
      amountCents: 299,
      status: 'paid' as const,
    },
    {
      buyer: 'anna@example.com',
      target: {
        relationTo: 'tours' as const,
        value: must(tourIdByTitle["Galileo's instruments and discoveries"]),
      },
      unlockedContents: [galileoContent],
      productTitle: "Galileo's instruments and discoveries",
      amountCents: 499,
      status: 'refunded' as const,
    },
  ]
  for (const [index, { buyer, ...purchase }] of purchaseSeed.entries()) {
    const stripeSessionID = `cs_seed_demo_${index + 1}`
    const foundId = await findId('purchases', 'stripeSessionID', stripeSessionID)
    if (foundId) continue
    await payload.create({
      collection: 'purchases',
      data: {
        ...purchase,
        user: must(userIdByEmail[buyer]),
        stripeSessionID,
        stripePaymentIntentID: `pi_seed_demo_${index + 1}`,
        currency: 'eur',
        email: buyer,
        purchasedAt: '2026-04-01T10:00:00.000Z',
      },
    })
    console.log(`Purchase ${stripeSessionID} created`)
  }

  // The course specification's demo museum (Pinacoteca: three tours of ten
  // works or more, one with a quiz), created once: a single seed fills what
  // the demo needs, and later runs leave the staff's edits alone.
  console.log('Seeding the demo museum...')
  await seedDemoMuseum(payload, { onlyIfMissing: true })

  // Subjects imported before they had images get their Commons picture
  // (docs/subjects-and-wikidata.md). Online, unlike the demo import: Wikidata
  // being unreachable must not fail the seed, so the boot still serves and
  // the next boot tries again.
  console.log('Backfilling subject images from Wikidata...')
  // Not under AI_MOCK (CI and tests): seeds there stay offline and repeatable.
  if (process.env.AI_MOCK === 'true') {
    console.log('Subject image backfill skipped (AI_MOCK).')
  } else {
    try {
      const filled = await backfillSubjectImages(payload)
      console.log(`Subject images backfilled: ${filled}`)
    } catch (error) {
      console.warn('Subject image backfill skipped (Wikidata unreachable?):', error)
    }
  }

  console.log('Database seeded successfully. Closing connection...')
  await payload.destroy()
  console.log('Payload connection closed. Exiting process.')
  process.exit(0)
} catch (e) {
  console.error('Error seeding database:', e)
  process.exit(1)
}
