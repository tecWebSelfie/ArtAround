import type { ActiveFilter, FilterDefinition } from 'mantine-composite-filters'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { activeFiltersToWhere, TEXT_OPERATORS } from '@/features/search/lib/search-filters'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the pickers' "starts with" and "ends with" filters never found
 * anything: they were sent as SQL patterns ("Il%"), but Payload searches
 * MongoDB for that text as it is written, percent sign included. They
 * are no longer offered; every operator that is must find a work it describes.
 */
let payload: Payload
let id: string
const name = `Picker ${Math.random().toString(36).slice(2, 8)} vase`

const definition: FilterDefinition = {
  key: 'name',
  label: 'Name',
  type: 'text',
  operators: TEXT_OPERATORS,
}
/** What a visitor would type to find `name` with each operator. */
const typed: Partial<Record<ActiveFilter['operator'], string>> = {
  contains: name.slice(3, -3),
  '=': name,
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const work = await payload.create({
    collection: 'objects',
    data: { name },
    context: { skipMintModelGeneration: true },
  })
  id = work.id
})

afterAll(async () => {
  if (id) await payload.delete({ collection: 'objects', id })
})

describe('the text filters of the pickers', () => {
  it.each(TEXT_OPERATORS)('finds a work with "%s"', async (operator) => {
    const value = typed[operator]!
    const filter: ActiveFilter = {
      id: '1',
      key: 'name',
      label: 'Name',
      type: 'text',
      operator,
      value,
      displayValue: value,
    }
    const { docs } = await payload.find({
      collection: 'objects',
      where: activeFiltersToWhere([filter], [definition]),
      depth: 0,
    })
    expect(docs.map((doc) => doc.id)).toEqual([id])
  })
})
