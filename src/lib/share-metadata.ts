/**
 * Metadata for a page people share (tours, museums): its own description and
 * the Open Graph / Twitter card a chat app or social network previews. Before
 * this every page carried the site-wide description and no card, so a tour
 * sent with the app's Share button previewed as a bare title.
 *
 * Only for dynamic pages: the absolute image URL a preview needs is built
 * from the request (`headers()`), unless `NEXT_PUBLIC_APP_URL` names the
 * public origin (as for printed QR codes).
 */
import type { Metadata } from 'next'
import { headers } from 'next/headers'

/** The public origin of this request: the configured one, else its host. */
async function publicOrigin() {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  const list = await headers()
  const host = list.get('x-forwarded-host') ?? list.get('host')
  if (!host) return null
  const proto = list.get('x-forwarded-proto')?.split(',')[0]?.trim()
  return `${proto || (host.startsWith('localhost') ? 'http' : 'https')}://${host}`
}

export async function shareMetadata({
  title,
  description,
  image,
}: {
  title: string
  /** Falls back to the site-wide description when missing. */
  description?: string | null
  /** The picture's path or URL (`pictureSrc`), made absolute here. */
  image?: string | null
}): Promise<Metadata> {
  const origin = image ? await publicOrigin() : null
  const imageUrl = image && origin ? new URL(image, origin).href : null
  const text = description?.trim() || undefined
  return {
    title,
    ...(text && { description: text }),
    openGraph: {
      type: 'website',
      title,
      ...(text && { description: text }),
      ...(imageUrl && { images: [{ url: imageUrl }] }),
    },
    twitter: {
      card: imageUrl ? 'summary_large_image' : 'summary',
      title,
      ...(text && { description: text }),
      ...(imageUrl && { images: [imageUrl] }),
    },
  }
}
