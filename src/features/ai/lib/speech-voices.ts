/**
 * The Fish Audio voice for each app language (i18n.config.ts). Used by
 * `/api/speech` (assistant replies, spoken directions, "Tell me more"), the
 * contents' read-aloud audio (`generateContentAudio`) and `tts:check`.
 *
 * Fish Audio has no language parameter: it infers the language from the text
 * and the accent from the voice (`reference_id`), so an English voice reading
 * Italian sounds like an American who learnt Italian without its
 * pronunciation. Each language therefore gets a native voice.
 *
 * Every voice is a "Fish Official" one (author d8b0991f96b44e489422ca2ddf0bd31d
 * in the public library), tagged with that single language: no clones of real
 * people, and the same consistent character as the English "Sarah" — a young
 * woman's conversational or teaching voice, in the European variant of the
 * language where there are several (es-ES, pt-PT, fr-FR, nl-NL, de-DE). To
 * review or change one, list them with
 *   GET https://api.fish.audio/model?author_id=d8b0991f96b44e489422ca2ddf0bd31d&language=<code>&sort_by=task_count
 * and listen on fish.audio/m/<id>. Changing a voice makes the stored audio
 * of that language stale (`audioTextHash`), so it is generated again on the
 * next listen.
 *
 * Fish Audio has no official Irish, Maltese or Slovenian voice (checked
 * 2026-12; the community voices tagged with them are mislabelled character
 * voices): Slovenian uses the Croatian voice, the closest pronunciation;
 * Irish and Maltese keep the English one.
 */

/** "Sarah": the voice the app and the LiveKit agent (`my-agent`) always used. */
const ENGLISH_VOICE = '933563129e564b19a115bedd57b7406a'
const CROATIAN_VOICE = '21621bac1f2344dc8622107497c9d9b3' // Petra (hr-HR)

export const SPEECH_VOICES: Readonly<Record<string, string>> = {
  en: ENGLISH_VOICE,
  bg: '1f21b4f87ec7496f88266be0be0c4ada', // Ралица Ralitsa (bg-BG)
  cs: '51dadb4f7cb4415e9ed3e6a5dfc11a98', // Eliška (cs-CZ)
  da: 'e0425934b42741638e56b6560744350a', // Josefine (da-DK)
  de: 'b5b77e8422b948efbf13be1e567a406c', // Amelie (de-DE)
  el: 'e7e18bd032ea46098a6ff393f83b421f', // Ελένη Eleni (el-GR)
  es: '3f065d660212478a9c697fa965b4d098', // Carmen (es-ES)
  et: '293493107ff04476a618b41776e87df2', // Liis (et-EE)
  fi: '9f003497b380414aaad8bd94c1e26f13', // Venla (fi-FI)
  fr: 'bdfbdcb27253419ba7e0746af7a154f8', // Clémence (fr-FR)
  ga: ENGLISH_VOICE, // no Irish voice
  hr: CROATIAN_VOICE,
  hu: '96d99cfe0a5a409b92a5a948e74811a9', // Réka (hu-HU)
  // Francesca, an expressive narrating voice, chosen by ear (2026-12) over
  // Chiara (ef02f46e6a7540759f9d767d7e22c2e5), a voice for assistants that
  // read a content flatly.
  it: '28a7077ac7714bea90d7b27eb2a0484b', // Francesca (it-IT)
  lt: '73d08f408a2241bb9818122534e1b176', // Gabija (lt-LT)
  lv: '2f4d87e859694084bf21a9ed838bd5ea', // Elīna (lv-LV)
  mt: ENGLISH_VOICE, // no Maltese voice
  nl: 'fa6dc2d97c7c43a1be30879e7fe8b650', // Sanne (nl-NL)
  pl: 'ebd78f5f61154a2b9586d78e1ce03650', // Zuzanna (pl-PL)
  pt: '5f2350f72d864ba0915668843dd1a584', // Matilde (pt-PT)
  ro: '995bb68cd88f4989b3360d1144553b81', // Alexandra (ro-RO)
  sk: '0958b8f201fc440b9dc44c96dd9ae264', // Natália (sk-SK)
  sl: CROATIAN_VOICE, // no Slovenian voice
  sv: '7e3f8c2db5f2441aa3f274ca08bc0c7a', // Alva (sv-SE)
}

/**
 * The voice that reads `language` (an app locale; a regional tag such as
 * `it-IT` uses its base language). Unknown or missing languages read in English.
 */
export function speechVoice(language: string | null | undefined): string {
  const base = (language ?? '').toLowerCase().split(/[-_]/)[0] ?? ''
  return Object.hasOwn(SPEECH_VOICES, base) ? SPEECH_VOICES[base]! : ENGLISH_VOICE
}
