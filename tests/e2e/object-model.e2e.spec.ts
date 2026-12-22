import { expect, test } from '@playwright/test'
import { chooseFromManage } from '../helpers/open-manage'
import { mockMintPreview, mockModelJob } from '@/mocks/model-generation.mock'

/**
 * The object page's 3D model action, on the real app: its manager (the
 * development super admin) opens the generation modal from the page and
 * gets a preview to review. Generation itself is answered in the browser
 * (`page.route`): no Mint credits are spent and no object is changed.
 */
const origin = 'http://localhost:3000'

async function objectId(page: import('@playwright/test').Page, name: string) {
  const response = await page.request.get(
    `${origin}/api/objects?where[name][equals]=${encodeURIComponent(name)}&limit=1&depth=0`,
  )
  expect(response.ok()).toBe(true)
  const { docs } = (await response.json()) as { docs: Array<{ id: string; model?: unknown }> }
  const object = docs[0]
  if (!object) throw new Error(`The seed did not create "${name}"`)
  return object
}

test('an object’s manager generates its 3D model from the object page', async ({ page }) => {
  test.setTimeout(120_000)
  const runtimeErrors: string[] = []
  page.on('pageerror', (error) => runtimeErrors.push(error.message))
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: {
      username: process.env.E2E_USERNAME ?? 'dev',
      password: process.env.E2E_PASSWORD ?? 'test',
    },
  })
  expect(login.status()).toBe(200)
  // A seeded work without a model: the action offers a first generation.
  const object = await objectId(page, 'Il Quarto Stato')
  expect(object.model ?? null).toBeNull()

  const commands: Array<{ action: string; generation?: { prompt?: string } }> = []
  const preview = { ...mockModelJob('preview'), input: { ...mockModelJob('preview').input } }
  preview.input.objectId = object.id
  await page.route(`**/api/objects/${object.id}/generate-model`, async (route) => {
    commands.push(route.request().postDataJSON())
    await route.fulfill({ status: 202, json: preview })
  })
  await page.route(`**/api/payload-jobs/${preview.id}`, (route) => route.fulfill({ json: preview }))
  await page.route('**/api/payload-jobs/run*', (route) => route.fulfill({ json: {} }))
  await page.route('**/api/mint/v1/operations/*', (route) =>
    route.fulfill({ json: mockMintPreview }),
  )

  // Without its Wikidata item, or Wikidata's live answer decides the test: once
  // it says this work is a painting, the form offers "Create the model" (built
  // from the picture, no preview) instead of the preview reviewed here.
  await page.route(`**/api/objects/${object.id}?*`, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), wikidataId: null } })
  })

  // Hydrated first: a click on the server-rendered button would do nothing.
  await page.goto(`${origin}/it/object/${object.id}`, {
    waitUntil: 'networkidle',
    timeout: 90_000,
  })
  await chooseFromManage(page, /^Genera modello 3D/, 'Gestisci')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  // Its manager steers it: the source-language description is the prompt.
  const prompt = dialog.getByRole('textbox', { name: "Descrivi l'oggetto" })
  await expect(prompt).not.toHaveValue('')
  await dialog.getByRole('button', { name: 'Genera anteprima' }).click()
  await expect(dialog.getByRole('img', { name: "Anteprima dell'oggetto generato" })).toBeVisible({
    timeout: 30_000,
  })
  await expect(dialog.getByRole('button', { name: 'Approva e crea il modello' })).toBeVisible()
  // The page has no map: nothing to position.
  await expect(dialog.getByRole('button', { name: 'Posiziona' })).toHaveCount(0)
  expect(commands).toEqual([
    expect.objectContaining({ action: 'start', generation: expect.objectContaining({}) }),
  ])
  expect(runtimeErrors).toEqual([])
})

test('visitors and signed-out users get no 3D model action', async ({ page }) => {
  const object = await objectId(page, 'Il Quarto Stato')
  await page.goto(`${origin}/it/object/${object.id}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // The action lives in the "Manage" panel: without the button there is no way in.
  await expect(page.getByRole('button', { name: 'Condividi' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gestisci' })).toHaveCount(0)
})
