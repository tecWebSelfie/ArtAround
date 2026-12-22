/**
 * Search: the foreign names of Italian cities. A museum stores its city as it
 * is written there ("Roma"), while visitors type it in their own language
 * ("Rome", "Rom"): the search rows carry these too (`documents.ts`, in the
 * excerpt, which is searched and never shown). Only names that typo tolerance
 * and prefixes would not reach from the Italian one need to be here.
 */
const FOREIGN_NAMES: Record<string, string> = {
  bologna: 'Bologne Bolonia',
  firenze: 'Florence Florenz Florencia Florencie Florencja Firenca',
  genova: 'Genoa Genua Gênes Janov',
  mantova: 'Mantua Mantoue',
  milano: 'Milan Mailand Milán Mediolan Miláno',
  napoli: 'Naples Neapel Nápoles Neapol Napels Nápoly',
  padova: 'Padua Padoue',
  roma: 'Rome Rom Rzym Řím Rím Rim Rooma Róma',
  siena: 'Sienne Sienna',
  siracusa: 'Syracuse Syrakus',
  torino: 'Turin Turín Turyn',
  venezia: 'Venice Venedig Venise Venecia Veneza Wenecja Benátky Benetke Velence Venetsia',
}

/** The other names a city is searched by, separated by spaces; none if unknown. */
export const foreignCityNames = (city: string | null | undefined) =>
  FOREIGN_NAMES[city?.trim().toLowerCase() ?? '']
