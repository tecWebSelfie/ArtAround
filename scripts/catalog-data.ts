/**
 * Editorial data for the base seed's catalog (`seedCatalog` in
 * `scripts/seed-catalog.ts`): six real Italian museums beside the Pinacoteca
 * demo museum, each with real works, the contents written about them and a
 * tour. Facts (Wikidata ids, inventory numbers, dates, addresses, phone
 * numbers, opening hours) were checked on Wikidata, Wikipedia and the
 * museums' own sites on 2026-12-09; hours change, so the museums' notes send
 * visitors to the official site.
 *
 * Photos are Wikimedia Commons files saved in the repository at 900 px
 * (`seed-assets/objects/<key>.jpg`, `seed-assets/museums/<key>.jpg`, credits
 * in `seed-assets/CREDITS.md`), so the seed never needs the network.
 *
 * `legacyNames` / `legacyTitles` are the names earlier seeds gave the same
 * records (Italian titles, the "[DEV]" placeholders of the example museum):
 * the seed finds a record under them and renames it in place, so the IDs and
 * URLs already in use on a deploy survive.
 *
 * Text is English, the app's source language: other languages are
 * translated on demand (docs/ai-translation.md).
 */

type Difficulty = 'easy' | 'medium' | 'hard'
type Condition = { state: 'excellent' | 'good' | 'fair' | 'poor' | 'restoration'; notes?: string }

/** Email of a demo author (`CATALOG_AUTHORS`). */
export type CatalogAuthor =
  | 'davide@example.com'
  | 'chiara@example.com'
  | 'luca@example.com'
  | 'anna@example.com'
  | 'paolo@example.com'
  | 'francesca@example.com'

export type CatalogContent = {
  title: string
  legacyTitles?: string[]
  author: CatalogAuthor
  difficulty: Difficulty
  audience?: 'everyone' | 'children'
  /** Euro cents: the body stays locked for visitors who haven't bought it. */
  price?: number
  bodyHTML: string
  sources: { label: string; url?: string }[]
}

export type CatalogObject = {
  /** Stable key: photo file name (`seed-assets/objects/<key>.jpg`). */
  key: string
  name: string
  legacyNames?: string[]
  /** The work's Wikidata item, when it has one of its own. */
  wikidataId?: string
  inventoryNumber?: string
  artist: string
  dating: string
  description: string
  provenance: string
  condition: Condition
  creditLine: string
  /** Rights of the work and of its photo (author and licence on Commons). */
  rights: string
  categories: string[]
  /**
   * Where the photo's subject is, in % of its height, when not in the middle
   * (a statue's face): card crops keep it (`pictureFocus`).
   */
  focalY?: number
  /** Ordered; the first one is the object's main text. */
  contents: CatalogContent[]
}

type Hours = { opening: string; closing: string }[]
export type OpeningHours = Record<
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday',
  Hours
> & { notes?: string }

export type CatalogMuseum = {
  /** Stable key: map key and photo file name (`seed-assets/museums/<key>.jpg`). */
  key: string
  name: string
  legacyNames?: string[]
  shortDescription: string
  descriptionHTML: string
  /** Author and licence of the museum's photo, shown under its description. */
  photoCredit: string
  categories: string[]
  address: string
  city: string
  region: string
  postalCode: string
  /** Payload point: [longitude, latitude]. */
  latlng: [number, number]
  phone: string
  email: string
  website: string
  ticketLabel: string
  openingHours: OpeningHours
  accessibility: {
    elevator: boolean
    tactilePaths: boolean
    signLanguage: boolean
    notes: string
  }
  /** Evergreen facts only: never invented events. */
  news: { title: string; content: string; date: string }[]
  /** The demo user who works there (membership) and writes its tour. */
  staff: CatalogAuthor
  objects: CatalogObject[]
}

export type CatalogTour = {
  title: string
  legacyTitles?: string[]
  museumKey: string
  author: CatalogAuthor
  description: string
  bodyHTML: string
  logistics: string
  /** Content titles, in visiting order. */
  stops: string[]
  categories: string[]
  durationMinutes: number
  distanceMeters: number
  wheelchairAccessible: boolean
}

/** The demo authors: fictional people, so no photos of real ones. */
export const CATALOG_AUTHORS = [
  {
    username: 'davide',
    email: 'davide@example.com',
    name: { firstName: 'Davide', lastName: 'Bianchi', fullName: 'Davide Bianchi' },
    bio: 'Licensed tour guide in Rome, specialised in Baroque sculpture',
  },
  {
    username: 'chiara',
    email: 'chiara@example.com',
    name: { firstName: 'Chiara', lastName: 'Moretti', fullName: 'Chiara Moretti' },
    bio: 'Art historian in Milan, writes about Divisionism and Futurism',
  },
  {
    username: 'luca',
    email: 'luca@example.com',
    name: { firstName: 'Luca', lastName: 'Ferrari', fullName: 'Luca Ferrari' },
    bio: 'History of science educator in Florence',
  },
  {
    username: 'anna',
    email: 'anna@example.com',
    name: { firstName: 'Anna', lastName: 'Rossi', fullName: 'Anna Rossi' },
    bio: 'Classical archaeologist and guide in Naples',
  },
  {
    username: 'paolo',
    email: 'paolo@example.com',
    name: { firstName: 'Paolo', lastName: 'Greco', fullName: 'Paolo Greco' },
    bio: 'Venetian art historian, writes about Renaissance painting in Venice',
  },
  {
    username: 'francesca',
    email: 'francesca@example.com',
    name: { firstName: 'Francesca', lastName: 'Marino', fullName: 'Francesca Marino' },
    bio: 'Archaeologist in Reggio Calabria, writes about Magna Graecia',
  },
] as const satisfies {
  username: string
  email: CatalogAuthor
  name: { firstName: string; lastName: string; fullName: string }
  bio: string
}[]

const wikipedia = (title: string, language = 'en') => ({
  label: `Wikipedia: ${decodeURIComponent(title).replaceAll('_', ' ')}`,
  url: `https://${language}.wikipedia.org/wiki/${title}`,
})
const site = (label: string, url: string) => ({ label, url })

const closed: Hours = []
const open = (opening: string, closing: string): Hours => [{ opening, closing }]
/** The same hours every day but the closing day(s). */
function week(hours: Hours, closedDays: (keyof OpeningHours)[] = []): OpeningHours {
  const days = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ] as const
  return Object.fromEntries(
    days.map((day) => [day, closedDays.includes(day) ? closed : hours]),
  ) as unknown as OpeningHours
}
const CHECK_SITE = 'Hours change on holidays: check the official website.'
/** A state museum fact (the "Domenica al museo" scheme), true at every state museum. */
const FIRST_SUNDAY = {
  title: 'Free entry on the first Sunday of the month',
  content:
    'Like every Italian state museum, the museum is free for everyone on the first Sunday of each month.',
  date: '2026-01-01T09:00:00.000Z',
}

const MODERN = ['arte-moderna']
const ARCHAEOLOGY = ['archeologia', 'arte-antica']

export const CATALOG_MUSEUMS: CatalogMuseum[] = [
  {
    key: 'borghese',
    name: 'Galleria Borghese',
    shortDescription: 'Bernini, Canova and Caravaggio in a Roman villa',
    descriptionHTML: `
<p>The Galleria Borghese occupies the Casino of Villa Borghese, built in the
early seventeenth century for Cardinal Scipione Borghese, nephew of Pope Paul V, to house his
collection. Scipione commissioned the young Gian Lorenzo Bernini and bought or
seized paintings by Caravaggio, Raphael and Titian.</p>
<p>The Italian State bought the villa and the collection in 1902. The
sculptures still stand in the frescoed rooms of the ground floor; the picture
gallery is upstairs.</p>`,
    photoCredit: 'Photo: Blackcat, CC BY-SA 4.0, via Wikimedia Commons',
    categories: ['arte-antica', 'arte-moderna'],
    address: 'Piazzale Scipione Borghese 5',
    city: 'Roma',
    region: 'Lazio',
    postalCode: '00197',
    latlng: [12.492144, 41.91421],
    phone: '+39 06 841 6542',
    email: 'ga-bor@cultura.gov.it',
    website: 'https://galleriaborghese.cultura.gov.it/',
    ticketLabel: 'Timed entry, booking required',
    openingHours: { ...week(open('09:00', '19:00'), ['monday']), notes: CHECK_SITE },
    accessibility: {
      elevator: true,
      tactilePaths: false,
      signLanguage: false,
      notes: 'An elevator links the ground floor to the picture gallery.',
    },
    news: [
      {
        title: 'Booking is required',
        content:
          'Entry is by timed reservation only, with a limited number of visitors in each slot. Bags must be left at the cloakroom.',
        date: '2026-01-01T09:00:00.000Z',
      },
      FIRST_SUNDAY,
    ],
    staff: 'davide@example.com',
    objects: [
      {
        key: 'ratto-proserpina',
        focalY: 25,
        name: 'The Rape of Proserpina',
        legacyNames: ['Ratto di Proserpina'],
        wikidataId: 'Q2352789',
        inventoryNumber: 'CCLXVIII',
        artist: 'Gian Lorenzo Bernini',
        dating: '1621–1622',
        description:
          'Pluto, god of the underworld, carries off Proserpina while the three-headed dog Cerberus guards the gate of Hades. His fingers seem to sink into her thigh.',
        provenance:
          'Commissioned by Cardinal Scipione Borghese, who gave it to Cardinal Ludovico Ludovisi in 1622; back in the Borghese collection since 1908.',
        condition: {
          state: 'good',
          notes: 'Carrara marble; surfaces cleaned in recent campaigns.',
        },
        creditLine: 'Carrara marble, height 255 cm. Galleria Borghese, Rome',
        rights: 'Public domain (sculpture); photo by Architas, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['arte-moderna'],
        contents: [
          {
            title: 'Bernini and Baroque sculpture',
            legacyTitles: ['La scultura barocca del Bernini'],
            author: 'davide@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>Bernini was twenty-three when he carved this group for Scipione Borghese.
He composed it to be walked around: from the left you see Pluto striding in,
from the front the struggle, from the right Proserpina's tears and her hand
pushing against his face.</p>
<p>Baroque sculpture wanted to catch the instant of greatest tension, as a
painter would. Bernini made marble do what it had never done: hair flying,
a tear on a cheek, skin giving way under a hand.</p>`,
            sources: [
              wikipedia('The_Rape_of_Proserpina'),
              site('Galleria Borghese', 'https://galleriaborghese.cultura.gov.it/'),
            ],
          },
          {
            title: "Pluto's hands",
            legacyTitles: ['Le mani di Plutone'],
            author: 'davide@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Get close to Proserpina's thigh: Pluto's fingers press into it as if the
stone were soft flesh. Bernini worked the marble with rasps and files, then
polished the skin with pumice so that it catches the light differently from
the god's rough beard.</p>
<p>Now look down: Cerberus barks with all three heads, the sign that
Proserpina is already at the door of the underworld.</p>`,
            sources: [wikipedia('Ratto_di_Proserpina_(Bernini)', 'it')],
          },
        ],
      },
      {
        key: 'apollo-dafne',
        focalY: 30,
        name: 'Apollo and Daphne',
        wikidataId: 'Q945850',
        inventoryNumber: 'CV',
        artist: 'Gian Lorenzo Bernini',
        dating: '1622–1625',
        description:
          'The nymph Daphne, chased by Apollo, turns into a laurel tree: bark climbs her legs and leaves sprout from her fingers as the god reaches her.',
        provenance: 'Commissioned by Cardinal Scipione Borghese; in the villa ever since.',
        condition: { state: 'good', notes: 'Thin leaves and fingers restored in the past.' },
        creditLine: 'Carrara marble, height 243 cm. Galleria Borghese, Rome',
        rights: 'Public domain (sculpture); photo by Architas, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['arte-moderna'],
        contents: [
          {
            title: 'A metamorphosis in marble',
            author: 'davide@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>Bernini took the story from Ovid's <em>Metamorphoses</em> and chose its
last second: Apollo has just touched Daphne, and her father the river god is
already changing her into a laurel. Her toes become roots, her hair leaves.</p>
<p>Some of the thinnest leaves are barely a few millimetres thick. The
cartouche on the base carries a Latin couplet by Cardinal Maffeo Barberini,
the future Pope Urban VIII, warning that whoever chases fleeting pleasures
ends up with bitter berries in hand.</p>`,
            sources: [wikipedia('Apollo_and_Daphne_(Bernini)')],
          },
        ],
      },
      {
        key: 'paolina-borghese',
        name: 'Pauline Bonaparte as Venus Victrix',
        wikidataId: 'Q1093113',
        inventoryNumber: 'LIV',
        artist: 'Antonio Canova',
        dating: '1804–1808',
        description:
          "Napoleon's sister, wife of Prince Camillo Borghese, lies on a daybed as Venus, holding the apple Paris gave the most beautiful goddess.",
        provenance:
          'Commissioned by Prince Camillo Borghese, Pauline’s husband; Borghese collection.',
        condition: { state: 'good' },
        creditLine: 'Marble and wood, 160 × 192 cm. Galleria Borghese, Rome',
        rights: 'Public domain (sculpture); photo by Architas, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['arte-moderna'],
        contents: [
          {
            title: 'Pauline, the reclining goddess',
            author: 'davide@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Canova portrayed Pauline Bonaparte as the goddess of beauty, holding the
golden apple of the judgement of Paris. The polished marble was once finished
with a thin wax coat that made it glow like skin.</p>
<p>The mattress looks soft enough to sink into, but the wooden base hides a
mechanism: the statue could turn, so that guests could admire it by
candlelight from every side.</p>`,
            sources: [wikipedia('Venus_Victrix_(Canova)')],
          },
        ],
      },
      {
        key: 'canestra-frutta',
        focalY: 25,
        name: 'Boy with a Basket of Fruit',
        wikidataId: 'Q2610936',
        inventoryNumber: '136',
        artist: 'Caravaggio',
        dating: 'c. 1593',
        description:
          'A young man with bare shoulders holds a basket of grapes, figs, apples and peaches, painted with the precision of a still life.',
        provenance:
          "Seized in 1607 from the painter Giuseppe Cesari, the Cavalier d'Arpino, and given to Cardinal Scipione Borghese.",
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, 70 × 67 cm. Galleria Borghese, Rome',
        rights: 'Public domain (painting); photo from Wikimedia Commons',
        categories: ['arte-moderna'],
        contents: [
          {
            title: "Caravaggio's basket of fruit",
            author: 'davide@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Caravaggio was about twenty-two and had just arrived in Rome, working in
the studio of the Cavalier d'Arpino, where he painted flowers and fruit. Look
at the basket: a vine leaf is withered, an apple has a wormhole, a fig is
split open. Nothing is idealised.</p>
<p>Every fruit is painted so precisely that botanists have identified the
varieties one by one. A few years later Scipione Borghese took the painting, with the
rest of the Cavalier's collection, in a tax seizure.</p>`,
            sources: [wikipedia('Boy_with_a_Basket_of_Fruit')],
          },
        ],
      },
    ],
  },
  {
    key: 'novecento',
    name: 'Museo del Novecento',
    legacyNames: ['Palazzo Reale di Milano'],
    shortDescription: 'Twentieth-century Italian art beside the Duomo',
    descriptionHTML: `
<p>Opened in 2010 in the Palazzo dell'Arengario on Piazza del Duomo, the
Museo del Novecento shows the City of Milan's collection of twentieth-century
art: Divisionism, Futurism, metaphysical painting, Arte Povera and the
post-war avant-gardes.</p>
<p>The visit starts with Pellizza da Volpedo's <em>Il Quarto Stato</em> at
the top of the spiral ramp and ends in front of the Duomo, behind the great
window of the Fontana room.</p>`,
    photoCredit: 'Photo: Emanuela Terzi, CC BY-SA 4.0, via Wikimedia Commons',
    categories: ['arte-contemporanea'],
    address: 'Piazza del Duomo 8',
    city: 'Milano',
    region: 'Lombardia',
    postalCode: '20123',
    latlng: [9.190261, 45.463414],
    phone: '+39 02 8844 4061',
    email: 'info@museodelnovecento.org',
    website: 'https://www.museodelnovecento.org/',
    ticketLabel: 'Tickets at the museum or online',
    openingHours: {
      ...week(open('10:00', '19:30'), ['monday']),
      thursday: open('10:00', '22:30'),
      notes: CHECK_SITE,
    },
    accessibility: {
      elevator: true,
      tactilePaths: false,
      signLanguage: false,
      notes: 'Elevators serve every floor beside the spiral ramp.',
    },
    news: [],
    staff: 'chiara@example.com',
    objects: [
      {
        key: 'quarto-stato',
        // Kept in Italian: the title it is known by in English too (and the
        // name tests/e2e/object-model.e2e.spec.ts looks up).
        name: 'Il Quarto Stato',
        wikidataId: 'Q1199809',
        artist: 'Giuseppe Pellizza da Volpedo',
        dating: '1898–1901',
        description:
          'A crowd of farm labourers walks towards the viewer behind three figures, a woman with a child among them: the painting became the emblem of the workers’ movement.',
        provenance:
          'Bought by the City of Milan through a public subscription in 1920; shown at the Museo del Novecento since 2010.',
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, 293 × 545 cm. Museo del Novecento, Milan',
        rights: 'Public domain (painting); photo from Wikimedia Commons',
        categories: ['arte-contemporanea'],
        contents: [
          {
            title: 'The Fourth Estate and social painting',
            legacyTitles: ['Il Quarto Stato e la pittura sociale'],
            author: 'chiara@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Pellizza da Volpedo worked on this canvas for ten years, through earlier
versions called <em>Ambassadors of Hunger</em> and <em>The Flood</em>. The
people are his neighbours in Volpedo, in Piedmont, who posed for him in the
village square.</p>
<p>The "fourth estate" are the workers, after the clergy, the nobility and
the bourgeoisie. The crowd does not run or shout: it advances calmly, sure of
its rights, a march towards the future.</p>`,
            sources: [
              wikipedia('The_Fourth_Estate_(painting)'),
              site('Museo del Novecento', 'https://www.museodelnovecento.org/'),
            ],
          },
          {
            title: 'Divisionism up close',
            legacyTitles: ['Il divisionismo da vicino'],
            author: 'chiara@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>Up close the canvas breaks into small strokes of pure colour set side by
side and never mixed on the palette: the eye blends them from a distance, and
the light stays brighter than with mixed paint.</p>
<p>Pellizza studied the optical theories of his time and applied them with
patience: the warm light falls from behind the viewer onto the faces, while
the background stays in the shade of the trees.</p>`,
            sources: [wikipedia('Divisionism')],
          },
        ],
      },
      {
        key: 'forme-uniche',
        name: 'Unique Forms of Continuity in Space',
        wikidataId: 'Q55840711',
        artist: 'Umberto Boccioni',
        dating: '1913 (bronze cast after the artist’s death)',
        description:
          'A striding figure whose muscles stream backwards like flames: the Futurist image of a body in motion, today on the Italian 20-cent euro coin.',
        provenance:
          'Cast from the original plaster, now in the Museu de Arte Contemporânea in São Paulo; Civic collections of Milan.',
        condition: { state: 'excellent' },
        creditLine: 'Bronze. Museo del Novecento, Milan',
        rights: 'Public domain (sculpture); photo by Paolobon140, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['arte-contemporanea'],
        contents: [
          {
            title: "Boccioni's striding figure",
            author: 'chiara@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>Boccioni did not want to sculpt a body, but the movement of a body through
the air. The figure has no arms and no face: what you see are the shapes the
air takes as the walker pushes forward.</p>
<p>Boccioni modelled it in plaster in 1913 and never saw it in bronze: he
died in 1916, at thirty-three, after falling from a horse during military
training. The bronze casts were made later from his plaster.</p>`,
            sources: [wikipedia('Unique_Forms_of_Continuity_in_Space')],
          },
        ],
      },
      {
        key: 'elasticita',
        name: 'Elasticity',
        wikidataId: 'Q46998093',
        artist: 'Umberto Boccioni',
        dating: '1912',
        description:
          'A rider and a red horse dissolve into planes of colour, with the chimneys and pylons of the Milan suburbs behind them.',
        provenance: 'Civic collections of Milan.',
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, 100 × 100 cm. Museo del Novecento, Milan',
        rights: 'Public domain (painting); photo from Wikimedia Commons',
        categories: ['arte-contemporanea'],
        contents: [
          {
            title: 'Elasticity: a horse made of speed',
            author: 'chiara@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Can you find the horse? Its red back and legs break into wedges of colour,
the rider merges with it, and the landscape of factories and electric pylons
behind them moves too.</p>
<p>The Futurists loved the horse as much as the car: both meant energy and
speed. Boccioni gave the painting a word from physics, elasticity, the force
of a body that stretches and springs back.</p>`,
            sources: [wikipedia('Umberto_Boccioni')],
          },
        ],
      },
    ],
  },
  {
    key: 'galileo',
    name: 'Museo Galileo',
    shortDescription: 'Scientific instruments of the Medici and of Galileo',
    descriptionHTML: `
<p>The Museo Galileo, in Palazzo Castellani on the Arno next to the Uffizi,
holds the scientific instruments collected by the Medici and the Lorraine
grand dukes: globes, astrolabes, thermometers, electrical machines and the
only surviving telescopes made by Galileo Galilei.</p>
<p>Its eighteen rooms follow the history of science from the Renaissance to
the nineteenth century.</p>`,
    photoCredit: 'Photo: Ebonaiuti, CC BY-SA 4.0, via Wikimedia Commons',
    categories: ['scienza'],
    address: 'Piazza dei Giudici 1',
    city: 'Firenze',
    region: 'Toscana',
    postalCode: '50122',
    latlng: [11.256023, 43.767681],
    phone: '+39 055 265311',
    email: 'info@museogalileo.it',
    website: 'https://www.museogalileo.it/',
    ticketLabel: 'Tickets at the museum or online',
    openingHours: {
      ...week(open('09:30', '18:00')),
      tuesday: open('09:30', '13:00'),
      notes: CHECK_SITE,
    },
    accessibility: {
      elevator: true,
      tactilePaths: true,
      signLanguage: false,
      notes: 'Both exhibition floors are reached by elevator.',
    },
    news: [],
    staff: 'luca@example.com',
    objects: [
      {
        key: 'cannocchiale-galileo',
        name: "Galileo's Telescope",
        legacyNames: ['Cannocchiale galileiano'],
        inventoryNumber: '2428',
        artist: 'Galileo Galilei',
        dating: '1609–1610',
        description:
          'One of the two telescopes built by Galileo that survive: a long wooden tube with a convex objective lens and a concave eyepiece.',
        provenance: 'Medici collections, Florence.',
        condition: { state: 'fair', notes: 'Fragile; kept in a climate-controlled case.' },
        creditLine: 'Wood and glass. Museo Galileo, Florence',
        rights: 'Public domain (instrument); photo by Zde, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['scienza'],
        contents: [
          {
            title: 'Galileo and the birth of modern science',
            legacyTitles: ['Galileo e la nascita della scienza moderna'],
            author: 'luca@example.com',
            difficulty: 'medium',
            // Paid content: exercises the checkout and entitlement paths.
            price: 499,
            bodyHTML: `
<p>In 1609 Galileo heard of a Dutch spectacle-maker's tube that made distant
things look near. He did not buy one: he worked out how it had to be made,
ground his own lenses and in a few months went from three to about twenty
magnifications.</p>
<p>What changed science was not the instrument but its use. Galileo pointed
it at the sky, drew what he saw night after night and published it, so that
anyone with a telescope could check. Observation, measurement and proof
became the method of modern science.</p>`,
            sources: [
              wikipedia('Galileo_Galilei'),
              site('Museo Galileo', 'https://www.museogalileo.it/'),
            ],
          },
          {
            title: 'Looking at the sky in 1610',
            legacyTitles: ['Guardare il cielo nel 1610'],
            author: 'luca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>With a tube of wood and two lenses Galileo saw mountains and craters on
the Moon, countless stars in the Milky Way and four small "stars" circling
Jupiter. He named them the Medicean Stars, after the grand dukes of
Florence.</p>
<p>He published everything in March 1610 in a short book, the <em>Sidereus
Nuncius</em>, "Starry Messenger". The Earth was no longer obviously the
centre of everything.</p>`,
            sources: [wikipedia('Sidereus_Nuncius')],
          },
        ],
      },
      {
        key: 'sfera-armillare',
        name: "Santucci's Armillary Sphere",
        inventoryNumber: '714',
        artist: 'Antonio Santucci',
        dating: '1588–1593',
        description:
          'A huge gilded model of the universe as Ptolemy described it, with the Earth at the centre and the rings of the planets and stars around it.',
        provenance: 'Made for Grand Duke Ferdinando I de’ Medici.',
        condition: { state: 'good' },
        creditLine: 'Gilded and painted wood, metal. Museo Galileo, Florence',
        rights: 'Public domain (instrument); photo Museo Galileo, CC BY-SA 3.0, Wikimedia Commons',
        categories: ['scienza'],
        contents: [
          {
            title: 'The universe in a sphere',
            author: 'luca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Antonio Santucci, cosmographer to the grand duke, built this sphere to
show the whole universe at once. In the middle sits the Earth; around it the
rings carry the Moon, the Sun, the planets and, outermost, the fixed stars,
with God beyond them.</p>
<p>It is the universe Galileo grew up with. Twenty years later his telescope
would show that the moons of Jupiter did not turn around the Earth.</p>`,
            sources: [wikipedia('Armillary_sphere')],
          },
        ],
      },
      {
        key: 'dito-galileo',
        focalY: 35,
        name: "Galileo's Middle Finger",
        inventoryNumber: '2432',
        artist: 'Unknown (reliquary)',
        dating: 'Removed in 1737',
        description:
          'The middle finger of Galileo’s right hand, kept in a glass case on a marble base with a Latin inscription, like the relic of a saint of science.',
        provenance:
          'Taken in 1737, when Galileo’s remains were moved to his tomb in Santa Croce; later in the Florentine scientific collections.',
        condition: { state: 'good' },
        creditLine: 'Glass reliquary on a marble base. Museo Galileo, Florence',
        rights: 'Photo by FbrG, CC BY-SA 4.0, Wikimedia Commons',
        categories: ['scienza'],
        contents: [
          {
            title: "Galileo's finger, a secular relic",
            author: 'luca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Galileo died in 1642 under house arrest, and the Church allowed no
monument. Almost a century later, in 1737, his body was moved to a grand
tomb in Santa Croce, and some admirers took a few small parts of it as
keepsakes.</p>
<p>This finger is shown the way churches show relics of saints. The
inscription on the base celebrates the hand that pointed the telescope at the
sky and discovered new worlds.</p>`,
            sources: [wikipedia('Galileo_Galilei')],
          },
        ],
      },
    ],
  },
  {
    key: 'mann',
    name: 'Museo Archeologico Nazionale di Napoli',
    shortDescription: 'The Farnese marbles and the treasures of Pompeii',
    descriptionHTML: `
<p>The National Archaeological Museum of Naples (MANN) is one of the world's
great collections of Greek and Roman art. Its core is the Farnese collection,
brought to Naples by the Bourbon kings, joined by the finds from Pompeii,
Herculaneum and the other cities buried by Vesuvius in AD 79.</p>
<p>The building, begun in the late sixteenth century as cavalry barracks, was
the seat of the city's university before becoming a museum.</p>`,
    photoCredit: 'Photo: Mister No, CC BY 3.0, via Wikimedia Commons',
    categories: ['archeologia', 'arte-antica'],
    address: 'Piazza Museo 19',
    city: 'Napoli',
    region: 'Campania',
    postalCode: '80135',
    latlng: [14.250555, 40.853611],
    phone: '+39 081 442 2149',
    email: 'man-na@cultura.gov.it',
    website: 'https://mann-napoli.it/',
    ticketLabel: 'Tickets at the museum or online',
    openingHours: { ...week(open('09:00', '19:30'), ['tuesday']), notes: CHECK_SITE },
    accessibility: {
      elevator: true,
      tactilePaths: true,
      signLanguage: false,
      notes: 'Elevators reach every floor; ask at the desk for the step-free route.',
    },
    news: [FIRST_SUNDAY],
    staff: 'anna@example.com',
    objects: [
      {
        key: 'ercole-farnese',
        focalY: 15,
        name: 'Farnese Hercules',
        legacyNames: ['Ercole Farnese'],
        wikidataId: 'Q374591',
        inventoryNumber: '6001',
        artist: 'Glykon of Athens, after Lysippos',
        dating: 'Early 3rd century AD (Greek original, 4th century BC)',
        description:
          'Hercules leans on his club, tired after his labours; behind his back he hides the golden apples of the Hesperides, the prize of his last task.',
        provenance:
          'Found in 1546 in the Baths of Caracalla in Rome; Farnese collection; in Naples since 1787.',
        condition: {
          state: 'good',
          notes: 'The legs, found later, were reattached in place of the 16th-century ones.',
        },
        creditLine: 'Marble, height 317 cm. Museo Archeologico Nazionale di Napoli',
        rights:
          'Public domain (sculpture); photo by Marie-Lan Nguyen, CC BY 2.5, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'Farnese marbles: from myth to museum',
            legacyTitles: ['Il marmo Farnese: dal mito al museo'],
            author: 'anna@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>In the 1540s Pope Paul III, Alessandro Farnese, had the ruins of the Baths
of Caracalla excavated to decorate his family palace in Rome. Out came the
Hercules, the Farnese Bull and dozens of other statues.</p>
<p>Two centuries later the collection passed by inheritance to Charles of
Bourbon, King of Naples, whose son had it moved south. That is why the
masterpieces of a Roman bath now stand in Naples.</p>`,
            sources: [wikipedia('Farnese_collection'), site('MANN', 'https://mann-napoli.it/')],
          },
          {
            title: 'Hercules at rest',
            legacyTitles: ['Ercole a riposo'],
            author: 'anna@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>This Hercules is not fighting: he leans on his club, covered by the skin of
the Nemean lion, head bowed with tiredness. Walk around him: in his right
hand, behind his back, he holds the golden apples of the Hesperides.</p>
<p>The sculptor Glykon signed his name on the rock. He copied, more than
three times life size, a bronze by Lysippos, sculptor of Alexander the
Great.</p>`,
            sources: [wikipedia('Farnese_Hercules')],
          },
        ],
      },
      {
        key: 'toro-farnese',
        focalY: 35,
        name: 'Farnese Bull',
        wikidataId: 'Q581804',
        inventoryNumber: '6002',
        artist: 'After Apollonios and Tauriskos of Tralles',
        dating: 'Early 3rd century AD (Hellenistic original, 2nd century BC)',
        description:
          'Amphion and Zethus tie Queen Dirce to a raging bull to avenge their mother Antiope: the largest sculptural group to survive from antiquity.',
        provenance:
          'Found in 1545 in the Baths of Caracalla in Rome; Farnese collection; in Naples since 1788.',
        condition: { state: 'good', notes: 'Extensive 16th-century restorations.' },
        creditLine: 'Marble, height 370 cm. Museo Archeologico Nazionale di Napoli',
        rights:
          'Public domain (sculpture); photo by Marie-Lan Nguyen, CC BY 2.5, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'A mountain of marble',
            author: 'anna@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>The group was carved from a single block of marble. Pliny the Elder
describes a version by Apollonios and Tauriskos of Tralles, brought to Rome
from Rhodes; this is a Roman copy made for the Baths of Caracalla.</p>
<p>The story is a revenge: the twins Amphion and Zethus punish Dirce, who had
mistreated their mother, by tying her to a bull. Their mother Antiope watches
from behind, while a shepherd boy and his dog sit on the rocks below.</p>`,
            sources: [wikipedia('Farnese_Bull')],
          },
        ],
      },
      {
        key: 'mosaico-alessandro',
        name: 'Alexander Mosaic',
        wikidataId: 'Q841762',
        inventoryNumber: '10020',
        artist: 'Unknown (after a Greek painting, perhaps by Philoxenos of Eretria)',
        dating: 'c. 100 BC',
        description:
          'Alexander the Great charges Darius III of Persia, who flees on his chariot: a floor mosaic of about one and a half million tiny tiles.',
        provenance: 'House of the Faun, Pompeii; discovered in 1831, in the museum since 1843.',
        condition: {
          state: 'restoration',
          notes: 'Under study and restoration in a campaign begun in 2021.',
        },
        creditLine: 'Mosaic, 582 × 313 cm. Museo Archeologico Nazionale di Napoli',
        rights: 'Public domain (mosaic); photo by Magrippa, CC BY-SA 3.0, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'Alexander and Darius at Issus',
            author: 'anna@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>On the left, bareheaded, Alexander spears a Persian nobleman. On the
right Darius, from his chariot, stretches out his hand as his driver turns
the horses to flee. The battle is probably Issus, in 333 BC, or Gaugamela.</p>
<p>The mosaic paved a room of the House of the Faun in Pompeii. It copies a
lost Greek painting with only four colours, black, white, red and yellow,
but the foreshortened horses and the faces reflected in a shield show
everything Greek painting could do.</p>`,
            sources: [wikipedia('Alexander_Mosaic')],
          },
        ],
      },
    ],
  },
  {
    key: 'ducale',
    name: 'Palazzo Ducale di Venezia',
    shortDescription: 'The Gothic palace of the Doges on Saint Mark’s Square',
    descriptionHTML: `
<p>For centuries the Doge's Palace was the seat of the government of the
Republic of Venice, its courts and its prisons. Its Gothic façades on the
lagoon and on the Piazzetta date from the fourteenth and fifteenth
centuries.</p>
<p>After the fires of 1574 and 1577 its halls were redecorated by Tintoretto,
Veronese and Palma il Giovane, in a cycle that celebrates Venice and its
myth. The Bridge of Sighs links the palace to the New Prisons.</p>`,
    photoCredit: 'Photo: Didier Descouens, CC BY-SA 4.0, via Wikimedia Commons',
    categories: ['arte-moderna'],
    address: 'Piazza San Marco 1',
    city: 'Venezia',
    region: 'Veneto',
    postalCode: '30124',
    latlng: [12.340416, 45.433666],
    phone: '+39 041 271 5911',
    email: 'info@fmcvenezia.it',
    website: 'https://palazzoducale.visitmuve.it/',
    ticketLabel: 'Tickets at the museum or online',
    openingHours: {
      ...week(open('09:00', '18:00')),
      notes: 'Longer hours in summer: check the official website.',
    },
    accessibility: {
      elevator: false,
      tactilePaths: false,
      signLanguage: false,
      notes: 'Some halls are reached only by stairs; ask the staff for the accessible route.',
    },
    news: [],
    staff: 'paolo@example.com',
    objects: [
      {
        key: 'leone-carpaccio',
        name: 'Lion of Saint Mark',
        legacyNames: ['Leone di San Marco'],
        wikidataId: 'Q3830575',
        artist: 'Vittore Carpaccio',
        dating: '1516',
        description:
          'The winged lion of Saint Mark stands with its front paws on land and its hind legs in the sea, holding the open Gospel, with Venice behind it.',
        provenance:
          'Painted for the office of the Camerlenghi, the Republic’s treasurers, at Rialto.',
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, 130 × 368 cm. Palazzo Ducale, Venice',
        rights: 'Public domain (painting); photo from Wikimedia Commons',
        categories: MODERN,
        contents: [
          {
            title: 'Venice and the myth of the Serenissima',
            legacyTitles: ['Venezia e il mito della Serenissima'],
            author: 'paolo@example.com',
            difficulty: 'easy',
            // Paid content: exercises the checkout and entitlement paths.
            price: 299,
            bodyHTML: `
<p>The Venetians called their state the Most Serene Republic and told its
story as a myth: a city founded on the day of the Annunciation, protected by
Saint Mark, wise, just and unconquered for a thousand years.</p>
<p>The Doge's Palace was built to tell that myth. Ambassadors climbed the
Giants' Staircase, crossed halls covered in gold and painted with victories,
and reached the Doge already convinced of the power of Venice.</p>`,
            sources: [
              wikipedia('Doge%27s_Palace,_Venice'),
              site('Palazzo Ducale', 'https://palazzoducale.visitmuve.it/'),
            ],
          },
          {
            title: 'The lion and the book',
            legacyTitles: ['Il leone e il libro'],
            author: 'paolo@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Read the open book: <em>Pax tibi Marce evangelista meus</em>, "Peace to
you, Mark, my evangelist", the words an angel spoke to the saint in the
lagoon, according to legend.</p>
<p>Carpaccio's lion has its front paws on dry land and its hind legs in the
water: Venice ruled both its mainland territories and the sea. Behind it you
can recognise the Doge's Palace and the bell tower of Saint Mark.</p>`,
            sources: [wikipedia('Lion_of_Saint_Mark')],
          },
        ],
      },
      {
        key: 'paradiso-tintoretto',
        name: 'Paradise',
        wikidataId: 'Q5996597',
        artist: 'Jacopo Tintoretto and workshop',
        dating: '1588–1592',
        description:
          'Christ and the Virgin at the centre of hundreds of saints and angels arranged in rings of light: one of the largest paintings on canvas in the world.',
        provenance:
          'Painted for the Hall of the Great Council after the fire of 1577 destroyed Guariento’s fresco.',
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, about 7 × 22 m. Palazzo Ducale, Venice',
        rights: 'Public domain (painting); photo by Didier Descouens, Wikimedia Commons',
        categories: MODERN,
        contents: [
          {
            title: "Tintoretto's Paradise",
            author: 'paolo@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>Behind the Doge's throne in the Hall of the Great Council, where up to two
thousand patricians met to vote, Venice placed a vision of Paradise: the
reward of good government.</p>
<p>Tintoretto was about seventy when he won the commission. The canvas was
painted in sections and finished with his son Domenico and the workshop.
Count the figures if you can: there are several hundred.</p>`,
            sources: [wikipedia('Paradise_(Tintoretto)')],
          },
        ],
      },
      {
        key: 'trionfo-venezia',
        name: 'Triumph of Venice',
        wikidataId: 'Q9158640',
        artist: 'Paolo Veronese',
        dating: 'c. 1582',
        description:
          'Venice, a queen enthroned among the clouds, is crowned by Victory above a balcony crowded with spectators and knights.',
        provenance: 'Painted for the ceiling of the Hall of the Great Council.',
        condition: { state: 'good' },
        creditLine: 'Oil on canvas, 904 × 580 cm (oval). Palazzo Ducale, Venice',
        rights: 'Public domain (painting); photo from Wikimedia Commons',
        categories: MODERN,
        contents: [
          {
            title: "Veronese's Triumph of Venice",
            author: 'paolo@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Look up: in the great oval of the ceiling, Venice sits enthroned like a
queen between two towers, crowned by a winged Victory. Below, behind a
balustrade, the people of Venice look on, with knights on horseback.</p>
<p>Veronese painted it from below, as if the sky opened above the hall.
Nobody needed a guide to understand it: Venice was the queen of the sea.</p>`,
            sources: [wikipedia('Paolo_Veronese')],
          },
        ],
      },
    ],
  },
  {
    key: 'marrc',
    name: 'Museo Archeologico Nazionale di Reggio Calabria',
    shortDescription: 'The Riace Bronzes and the art of Magna Graecia',
    descriptionHTML: `
<p>The National Archaeological Museum of Reggio Calabria (MArRC) tells the
history of Calabria from prehistory to the Roman age, with the finds of the
Greek colonies of Magna Graecia: Locri, Kaulonia, Medma, Rhegion.</p>
<p>Its best-known works are the Riace Bronzes, two Greek warriors of the
fifth century BC found in the sea in 1972, shown in a dedicated room with the
bronzes from the Porticello wreck. The building, designed by Marcello
Piacentini, reopened in 2016 after a full renovation.</p>`,
    photoCredit: 'Photo: Sailko, CC BY 3.0, via Wikimedia Commons',
    categories: ['archeologia', 'arte-antica'],
    address: 'Piazza Giuseppe De Nava 26',
    city: 'Reggio Calabria',
    region: 'Calabria',
    postalCode: '89123',
    latlng: [15.651114, 38.114716],
    phone: '+39 0965 812255',
    email: 'man-rc@cultura.gov.it',
    website: 'https://www.museoarcheologicoreggiocalabria.it/',
    ticketLabel: 'Tickets at the museum or online',
    openingHours: { ...week(open('09:00', '20:00'), ['monday']), notes: CHECK_SITE },
    accessibility: {
      elevator: true,
      tactilePaths: true,
      signLanguage: false,
      notes: 'Every floor is step-free and served by elevators.',
    },
    news: [FIRST_SUNDAY],
    staff: 'francesca@example.com',
    objects: [
      {
        key: 'bronzo-a',
        focalY: 12,
        name: 'Riace Bronze A',
        legacyNames: ['Anfora a figure rosse'],
        wikidataId: 'Q113686714',
        artist: 'Unknown Greek sculptor',
        dating: 'c. 460–450 BC',
        description:
          'A young, bearded warrior, once holding a shield and a spear, with copper lips and nipples, silver teeth and inlaid eyes.',
        provenance:
          'Found on 16 August 1972 in the sea off Riace Marina, at a depth of about eight metres.',
        condition: {
          state: 'good',
          notes: 'Restored in Florence (1975–1980) and in Reggio Calabria (1992–1995, 2009–2013).',
        },
        creditLine: 'Bronze, height 198 cm. Museo Archeologico Nazionale di Reggio Calabria',
        rights: 'Public domain (sculpture); photo by Sailko, CC BY-SA 4.0, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'Riace Bronze A, the young warrior',
            legacyTitles: ['[DEV] Storia della ceramica attica'],
            author: 'francesca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Statue A is the younger of the two warriors, with thick curly hair and
beard tied by a band. His weight rests on the right leg, the left one
relaxed: a pose of calm strength typical of Greek art around 460 BC.</p>
<p>Look at the details: lips and nipples in copper, teeth in silver, eyes
inlaid in other materials. On his left arm he held a shield, in his right
hand a spear, both lost.</p>`,
            sources: [
              wikipedia('Riace_bronzes'),
              site('MArRC', 'https://www.museoarcheologicoreggiocalabria.it/'),
            ],
          },
        ],
      },
      {
        key: 'bronzo-b',
        focalY: 12,
        name: 'Riace Bronze B',
        legacyNames: ['Statua in marmo di atleta'],
        wikidataId: 'Q113686741',
        artist: 'Unknown Greek sculptor',
        dating: 'c. 450–430 BC',
        description:
          'An older warrior whose skull is shaped to wear a Corinthian helmet pushed back on the head; he once held a shield and a spear.',
        provenance: 'Found on 16 August 1972 in the sea off Riace Marina, next to Statue A.',
        condition: {
          state: 'good',
          notes: 'Restored in Florence (1975–1980) and in Reggio Calabria (1992–1995, 2009–2013).',
        },
        creditLine: 'Bronze, height 197 cm. Museo Archeologico Nazionale di Reggio Calabria',
        rights: 'Public domain (sculpture); photo by Sailko, CC BY-SA 4.0, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'Restoring the Riace Bronzes',
            legacyTitles: ['[DEV] Il restauro del bronzo'],
            author: 'francesca@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>When the two statues came out of the sea they were covered in limestone
concretions and filled with the clay of their casting cores. The first
restoration, in Florence between 1975 and 1980, cleaned the surfaces; their
exhibition there and then at the Quirinale in Rome drew huge crowds.</p>
<p>Later campaigns in Reggio Calabria removed most of the inner earth, which
fed corrosion, and studied the bronze alloy and the casting technique. Today
the Bronzes stand on anti-seismic bases in a room with controlled climate,
which visitors enter after a short wait in a filter chamber.</p>`,
            sources: [wikipedia('Bronzi_di_Riace', 'it')],
          },
          {
            title: 'Riace Bronze B, the older warrior',
            author: 'francesca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>Statue B looks older and more tired than A. The top of his head is
strangely flat: it was made to wear a Corinthian helmet pushed back, now
lost. One eye is missing.</p>
<p>Scholars still debate who the two warriors are, which sculptors made
them and whether they come from the same monument. Many think B was made a
few decades after A, perhaps in a different workshop.</p>`,
            sources: [wikipedia('Riace_bronzes')],
          },
        ],
      },
      {
        key: 'testa-filosofo',
        name: 'Head of the Philosopher',
        legacyNames: ['Mosaico pavimentale'],
        wikidataId: 'Q3985164',
        artist: 'Unknown Greek sculptor',
        dating: 'c. 440–430 BC',
        description:
          'The head of an old man with a long beard and a balding forehead, from a bronze statue: one of the earliest individual portraits in Greek art.',
        provenance:
          'Recovered in 1969–1970 from the Porticello shipwreck in the Strait of Messina.',
        condition: { state: 'good' },
        creditLine: 'Bronze. Museo Archeologico Nazionale di Reggio Calabria',
        rights: 'Public domain (sculpture); photo by Salli, public domain, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'The Philosopher from the Porticello wreck',
            legacyTitles: ['[DEV] Leggere un dipinto rinascimentale'],
            author: 'francesca@example.com',
            difficulty: 'medium',
            bodyHTML: `
<p>A ship sank near Porticello, on the Calabrian side of the Strait of
Messina, at the end of the fifth century BC, carrying amphorae and bronze
statues, perhaps to be melted down. Divers recovered this head, part of the
cargo, around 1970.</p>
<p>The face is not idealised like the Riace warriors: deep wrinkles, a
broken nose, a long untidy beard. It is one of the first Greek portraits of a
real individual, perhaps a poet or a philosopher.</p>`,
            sources: [wikipedia('Porticello_shipwreck')],
          },
        ],
      },
      {
        key: 'dioscuri-locri',
        name: 'Dioscuri of Locri',
        wikidataId: 'Q21141606',
        artist: 'Unknown Greek sculptor',
        dating: 'Late 5th century BC',
        description:
          'The twins Castor and Pollux leap from their horses, held up by tritons: marble groups from the roof of the Ionic temple of Marasà at Locri.',
        provenance: 'Temple of Marasà, Locri Epizefiri.',
        condition: { state: 'fair', notes: 'Fragmentary; heads and limbs partly lost.' },
        creditLine: 'Parian marble. Museo Archeologico Nazionale di Reggio Calabria',
        rights: 'Public domain (sculpture); photo by Rjdeadly, CC BY 4.0, Wikimedia Commons',
        categories: ARCHAEOLOGY,
        contents: [
          {
            title: 'The Dioscuri of Locri',
            author: 'francesca@example.com',
            difficulty: 'easy',
            bodyHTML: `
<p>The people of Locri believed that Castor and Pollux, the twin sons of
Zeus, had fought on their side at the battle of the Sagra river against
Kroton. They put the twins on the roof of their temple, jumping from their
horses as they arrive from the sea.</p>
<p>Under the horses, half-human sea creatures, the tritons, hold them up:
the gods come from the water, as the Greek colonists did.</p>`,
            sources: [wikipedia('Locri')],
          },
        ],
      },
    ],
  },
]

export const CATALOG_TOURS: CatalogTour[] = [
  {
    title: 'Masterpieces of the Galleria Borghese',
    legacyTitles: ['Capolavori della Galleria Borghese'],
    museumKey: 'borghese',
    author: 'davide@example.com',
    description: 'Bernini, Canova and Caravaggio in one visit.',
    bodyHTML: `<p>The ground floor of the villa, room by room: three marble
masterpieces and the young Caravaggio. Ideal for a first visit within the
two-hour slot.</p>`,
    logistics:
      'Entry is by timed reservation only: arrive 30 minutes early to collect the tickets. Bags and umbrellas must be left at the free cloakroom on the lower floor. Each visit lasts two hours.',
    stops: [
      'Pauline, the reclining goddess',
      'Bernini and Baroque sculpture',
      "Pluto's hands",
      'A metamorphosis in marble',
      "Caravaggio's basket of fruit",
    ],
    categories: ['arte-moderna'],
    durationMinutes: 60,
    distanceMeters: 400,
    wheelchairAccessible: true,
  },
  {
    title: 'From the Fourth Estate to Futurism',
    legacyTitles: ['Palazzo Reale tra Ottocento e Avanguardia'],
    museumKey: 'novecento',
    author: 'chiara@example.com',
    description: 'Pellizza da Volpedo and Boccioni at the Museo del Novecento.',
    bodyHTML: `<p>From the workers' march at the top of the ramp to the
Futurist rooms: how Italian painting moved from the social realism of the
1890s to the speed of the avant-garde in less than twenty years.</p>`,
    logistics:
      'The entrance is in Piazza del Duomo 8, in the Arengario palace; the Duomo metro station (lines M1 and M3) is in front. The visit starts at the top of the spiral ramp, also served by an elevator.',
    stops: [
      'The Fourth Estate and social painting',
      'Divisionism up close',
      'Elasticity: a horse made of speed',
      "Boccioni's striding figure",
    ],
    categories: ['arte-contemporanea'],
    durationMinutes: 45,
    distanceMeters: 350,
    wheelchairAccessible: true,
  },
  {
    title: "Galileo's instruments and discoveries",
    legacyTitles: ['Galileo: strumenti e scoperte'],
    museumKey: 'galileo',
    author: 'luca@example.com',
    description: 'From the Ptolemaic universe to the telescope.',
    bodyHTML: `<p>The universe before Galileo, the instrument that changed it
and the curious relic of its inventor.</p>`,
    logistics:
      'The museum is in Piazza dei Giudici 1, on the Arno next to the Uffizi. Galileo’s rooms are on the first floor, reached by stairs or elevator.',
    stops: [
      'The universe in a sphere',
      'Galileo and the birth of modern science',
      'Looking at the sky in 1610',
      "Galileo's finger, a secular relic",
    ],
    categories: ['scienza'],
    durationMinutes: 60,
    distanceMeters: 300,
    wheelchairAccessible: true,
  },
  {
    title: 'From the Farnese marbles to Pompeii',
    legacyTitles: ['Pompei al MANN'],
    museumKey: 'mann',
    author: 'anna@example.com',
    description: 'Giant Farnese sculptures and the great mosaic from Pompeii.',
    bodyHTML: `<p>The Farnese sculptures on the ground floor, then upstairs to
the mosaics from Pompeii: the masterpieces of the collection in one walk.</p>`,
    logistics:
      'The entrance is in Piazza Museo 19, a short walk from the Museo metro station (Line 1). The Farnese collection is on the ground floor; the mosaics are on the mezzanine, reached by elevator.',
    stops: [
      'Farnese marbles: from myth to museum',
      'Hercules at rest',
      'A mountain of marble',
      'Alexander and Darius at Issus',
    ],
    categories: ['archeologia', 'arte-antica'],
    durationMinutes: 75,
    distanceMeters: 600,
    wheelchairAccessible: true,
  },
  {
    title: "The halls of power in the Doge's Palace",
    legacyTitles: ['Itinerario del potere a Palazzo Ducale'],
    museumKey: 'ducale',
    author: 'paolo@example.com',
    description: 'The lion of Saint Mark, Tintoretto and Veronese.',
    bodyHTML: `<p>How the Republic of Venice told its own story: from
Carpaccio's lion to the Hall of the Great Council, the largest hall of the
palace.</p>`,
    logistics:
      'Enter through the Porta del Frumento on the waterfront side. The halls are on the upper floors, reached by stairs; ask the staff for the accessible route.',
    stops: [
      'Venice and the myth of the Serenissima',
      'The lion and the book',
      "Tintoretto's Paradise",
      "Veronese's Triumph of Venice",
    ],
    categories: ['arte-moderna'],
    durationMinutes: 60,
    distanceMeters: 700,
    wheelchairAccessible: false,
  },
  {
    title: 'The Riace Bronzes and Magna Graecia',
    legacyTitles: ['[DEV] Capolavori del museo civico'],
    museumKey: 'marrc',
    author: 'francesca@example.com',
    description: 'The two warriors from the sea and the Greek art of Calabria.',
    bodyHTML: `<p>The essential visit to the MArRC: the temple sculptures of
Locri, then the room of the Riace Bronzes with the Philosopher of
Porticello.</p>`,
    logistics:
      'The entrance is in Piazza De Nava 26, on Corso Garibaldi. The Bronzes room is entered in small groups after a few minutes in a filter chamber that keeps its climate stable.',
    stops: [
      'The Dioscuri of Locri',
      'Riace Bronze A, the young warrior',
      'Riace Bronze B, the older warrior',
      'The Philosopher from the Porticello wreck',
    ],
    categories: ['archeologia', 'arte-antica'],
    durationMinutes: 60,
    distanceMeters: 450,
    wheelchairAccessible: true,
  },
  {
    title: 'Restoring the Riace Bronzes',
    legacyTitles: ['[DEV] Il restauro del bronzo'],
    museumKey: 'marrc',
    author: 'francesca@example.com',
    description: 'A short visit about how the Bronzes were saved.',
    bodyHTML: `<p>Two stops in the Bronzes room: from the discovery in 1972 to
the restorations that let the two warriors stand again.</p>`,
    logistics:
      'The Bronzes room is entered in small groups after a few minutes in a filter chamber that keeps its climate stable.',
    stops: ['Restoring the Riace Bronzes', 'Riace Bronze A, the young warrior'],
    categories: ['archeologia'],
    durationMinutes: 20,
    distanceMeters: 150,
    wheelchairAccessible: true,
  },
  {
    title: 'Bronzes from the sea: Riace and Porticello',
    legacyTitles: ['[DEV] Mosaici e geometrie antiche'],
    museumKey: 'marrc',
    author: 'francesca@example.com',
    description: 'Greek bronzes recovered from the waters of Calabria.',
    bodyHTML: `<p>Shipwrecks have kept Greek bronzes that on land were melted
down: the Philosopher from Porticello and the older Riace warrior.</p>`,
    logistics:
      'The Bronzes room is entered in small groups after a few minutes in a filter chamber that keeps its climate stable.',
    stops: ['The Philosopher from the Porticello wreck', 'Riace Bronze B, the older warrior'],
    categories: ['archeologia'],
    durationMinutes: 25,
    distanceMeters: 150,
    wheelchairAccessible: true,
  },
]

/** Every work of the catalog, for lookups by key. */
export const CATALOG_OBJECTS = CATALOG_MUSEUMS.flatMap((museum) => museum.objects)

/** The example museum the editor tests use: it keeps no public tours. */
export const EXAMPLE_MUSEUM_NAME = 'Museo Civico di Esempio'
