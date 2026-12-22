import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { getRouter } from '@storybook/nextjs-vite/navigation.mock'
import { expect, userEvent, waitFor } from 'storybook/test'
import {
  MarketplacePagination,
  MarketplaceSearch,
  type MarketplaceLabels,
} from './MarketplaceControls'

const labels: MarketplaceLabels = {
  searchPlaceholder: 'Search tours, contents, objects and people',
  search: 'Search',
  filters: 'Filters',
  clearFilters: 'Clear filters',
  type: 'Type',
  all: 'All',
  tours: 'Tours',
  contents: 'Contents',
  objects: 'Objects',
  users: 'People',
  usersNoPrice: "Profiles don't have a price.",
  objectsNoPrice: "Objects don't have a price.",
  price: 'Price',
  anyPrice: 'Any price',
  free: 'Free',
  paid: 'Paid',
}

const meta = {
  title: 'Marketplace/Controls',
  component: MarketplaceSearch,
  args: {
    basePath: '/en/marketplace',
    initialQuery: '',
    initialKind: 'all',
    initialPrice: 'all',
    labels,
  },
  parameters: { nextjs: { navigation: { segments: [['lng', 'en']] } } },
} satisfies Meta<typeof MarketplaceSearch>

export default meta
type Story = StoryObj<typeof meta>

/** Filters expand below search, and the URL remains the source of truth. */
export const InlineFilters: Story = {
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole('button', { name: 'Filters' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.findByText('Type')).resolves.toBeVisible()
    await expect(canvas.findByText('Price')).resolves.toBeVisible()
  },
}

/** The disabled price filter names the chosen type, not always profiles. */
export const ObjectsHaveNoPrice: Story = {
  args: { initialKind: 'objects' },
  play: async ({ canvas }) => {
    await expect(canvas.findByText(labels.objectsNoPrice)).resolves.toBeVisible()
    await expect(canvas.queryByText(labels.usersNoPrice)).toBeNull()
  },
}

/** Submitting a draft query carries only the search state and resets pagination. */
export const SearchSubmits: Story = {
  play: async ({ canvas }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: labels.searchPlaceholder }), 'Rome')
    await userEvent.click(canvas.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(getRouter().push).toHaveBeenCalledWith('/en/marketplace?q=Rome'))
  },
}

/**
 * The result pages: every control is named (the arrows were unnamed buttons
 * to screen readers on the deployed marketplace) and moving keeps the search.
 */
export const Pages: Story = {
  render: () => (
    <MarketplacePagination
      basePath="/en/marketplace"
      query="bronze"
      kind="all"
      price="all"
      page={1}
      totalPages={4}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('navigation', { name: 'Result pages' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(getRouter().push).toHaveBeenCalled())
    await expect(String(getRouter().push.mock.lastCall?.[0])).toContain('page=2')
  },
}
