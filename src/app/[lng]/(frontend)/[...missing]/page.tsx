import { notFound } from 'next/navigation'

/**
 * Any path under a language that no route matches (`/en/profile`): without
 * this catch-all Next answered with its root default 404, outside every
 * layout. Here the frontend `not-found.tsx` renders instead, with the
 * site's header and translations. Catch-alls rank below every other route.
 */
export default function MissingPage() {
  notFound()
}
