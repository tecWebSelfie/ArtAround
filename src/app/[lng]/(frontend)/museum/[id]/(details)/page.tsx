import { relationshipIds } from '@/lib/relationship-ids'
import { filterPopulated } from '@/lib/is-populated'
import { pictureSrc } from '@/lib/picture'
import { shareMetadata } from '@/lib/share-metadata'
import type { MuseumThumbnail } from '@/payload-types'
import { TranslationPending } from '@/features/translation/components/TranslationPending'
import { normalizeLocale, requestTranslations } from '@/features/translation/lib/localized'
import { lexicalToHTML } from '@/lib/richtext'
import { TOUR_CARD_POPULATE } from '@/features/tours/lib/tour-summary'
import { museumNavigationEntry } from '@/features/tour-navigation/lib/navigation-entry'
import { asViewer, can, getSession } from '@/features/auth/lib/session'
import { NotFound } from 'payload'
import { notFound } from 'next/navigation'
import MuseumPage from '@/features/museums/components/MuseumPage'
import type { Metadata } from 'next'
import { cache } from 'react'

/**
 * The page reads the visitor's session (`headers()`) on every request, so it
 * renders dynamically: declaring it keeps Next from attempting the on-demand
 * static render an unprerendered dynamic param would otherwise get, which
 * fails on `headers()` (DYNAMIC_SERVER_USAGE). No `generateStaticParams`, so
 * a build without a database prerenders nothing here either.
 */
export const dynamic = 'force-dynamic'

/**
 * The museum, read once per request (React `cache`) for the page and its
 * metadata. As the visitor, so nested paid contents keep their body hidden.
 * In the visitor's language (English where a text is not translated yet: the
 * page queues those, see below); the metadata form is seeded from a separate
 * source-locale read, since it edits the English text.
 */
const readMuseum = cache(async (id: string, lng: string) => {
  const [{ payload }, viewer] = await Promise.all([getSession(), asViewer()])
  return payload.findByID({
    collection: 'museums',
    id,
    depth: 2,
    // The `tours` join's docs carry only what their cards show (with their
    // covers populated): not each tour's museum, map included, nor author.
    populate: { tours: TOUR_CARD_POPULATE },
    locale: normalizeLocale(lng) ?? 'en',
    ...viewer,
  })
})

/** The tab names the museum; a shared link previews with its summary and first photo. */
export async function generateMetadata(props: PageProps<'/[lng]/museum/[id]'>): Promise<Metadata> {
  const { lng, id } = await props.params
  const museum = await readMuseum(id, lng).catch(() => null)
  if (!museum) return {}
  return shareMetadata({
    title: museum.name,
    description: museum.shortDescription,
    image: pictureSrc(filterPopulated<MuseumThumbnail>(museum.thumbnails)[0], 'cover'),
  })
}

export default async function Museum(props: PageProps<'/[lng]/museum/[id]'>) {
  const { user, payload } = await getSession()
  const [{ lng, id }, { tab }] = await Promise.all([props.params, props.searchParams])
  const locale = normalizeLocale(lng) ?? 'en'
  // The permissions only need the id, so they are read alongside the museum.
  const [museum, canEditDetails, canManageMap] = await Promise.all([
    // A missing or malformed id makes Payload throw `NotFound`: answer 404, not 500.
    readMuseum(id, lng).catch((error: unknown) => {
      if (error instanceof NotFound) notFound()
      throw error
    }),
    can('museums', id, 'update', 'name'),
    can('museums', id, 'update', 'map'),
  ])
  const [source, ...pending] = await Promise.all([
    // What the metadata form edits: the English source text, not a
    // translation. Only the form's fields: never the map again.
    canEditDetails && locale !== 'en'
      ? payload.findByID({
          collection: 'museums',
          id,
          depth: 0,
          locale: 'en',
          select: {
            name: true,
            shortDescription: true,
            email: true,
            location: true,
            brandColor: true,
            description: true,
          },
        })
      : museum,
    // Whatever the page shows in English for lack of a translation is queued;
    // the page then refreshes until it reads in the visitor's language.
    requestTranslations(payload, 'museums', [id], locale, { urgent: true }),
    requestTranslations(payload, 'tours', relationshipIds(museum.tours?.docs), locale),
    // Capped: a large museum must not queue (or look up) hundreds at once;
    // the rest are translated when their own page or modal is opened.
    requestTranslations(payload, 'objects', relationshipIds(museum.objects).slice(0, 40), locale),
  ])

  return (
    <MuseumPage
      museum={museum}
      navigationHref={museumNavigationEntry(lng, museum)}
      // `?tab=info` opens on the Info tab (where the museum's color is
      // edited), as "Your museums" links a director without one there.
      openOnInfo={tab === 'info'}
      translationNotice={pending.some(Boolean) && <TranslationPending />}
      editing={{
        lng,
        canEditDetails,
        canManageMap,
        isSignedIn: Boolean(user),
        // Only what the form needs: the full doc (map JSON) must not reach the client.
        source: {
          id: source.id,
          name: source.name,
          shortDescription: source.shortDescription,
          email: source.email,
          location: source.location,
          brandColor: source.brandColor,
          descriptionHTML: lexicalToHTML(source.description),
        },
      }}
    />
  )
}
