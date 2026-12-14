# Struttura del progetto

Branch: `project-structure` (partita da `origin/db-populate`, 44059ae7), 17 commit, pushato. Nessuna PR, nessun merge, nessun altro branch toccato.

## Perché

Il professore chiederà "dov'è il codice di questa funzionalità?". Prima il codice era raggruppato per _tipo_ (`src/components`, `src/lib` con 184 file piatti) e per _rotta_ (la navigazione viveva in `museum/[id]/navigation/`): per trovare una feature bisognava cercare in tre alberi. Ora ogni feature ha **una cartella** `src/features/<feature>/` con la stessa forma (`components/`, `hooks/`, `lib/`, `actions.ts`, `__mocks__/`). Il punto di ingresso per orientarsi è [`docs/project-structure.md`](../docs/project-structure.md) (mappa "feature → cartella", regole di nome, motivazioni), linkato da `AGENTS.md` e `README.md`.

Fonti della ricerca:

- [Next.js: Project structure](https://nextjs.org/docs/app/getting-started/project-structure) (colocazione sicura, nessuna strategia imposta, "scegline una e sii coerente");
- [DEV: Feature-driven architecture with Next.js](https://dev.to/rufatalv/feature-driven-architecture-with-nextjs-a-better-way-to-structure-your-application-1lph), [freeCodeCamp: reusable architecture for large Next.js apps](https://www.freecodecamp.org/news/reusable-architecture-for-large-nextjs-applications/), [DEV: modular architecture Next.js 16](https://dev.to/ramacan/modular-architecture-example-for-nextjs-16-1nln) (cartella `features/` accanto ad `app/`, route sottili);
- [documentazione dei JS plugin di oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins) (stato alpha, nessun resolver di moduli esposto ai plugin).

Scelte principali: `src/app` resta solo routing (URL invariati: nessuna cartella di route, gruppo, slot `@modal` o intercepting route è stata rinominata); Payload (`collections/`, `fields/`, `access/`, `jobs/`, `tasks/`, `endpoints/`, `plugins/`) resta dov'è per convenzione Payload; codice condiviso in `src/components` e `src/lib` (non importa mai una feature); niente barrel `index.ts` per feature (nasconderebbero dove è definita una funzione). Nomi: componenti `PascalCase.tsx`, tutto il resto `kebab-case.ts` (hook `use-x.ts`), cartelle `kebab-case`.

## Plugin e regole aggiunti

| Strumento                                                     | Esito                                           | Cosa fa                                                                                                                                                                            |
| ------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint-plugin-check-file` 3.3.2 (oxlint `jsPlugins`)         | **Funziona**                                    | Nome dei file per ruolo (Pascal per i componenti, kebab altrove) e delle cartelle                                                                                                  |
| `eslint-plugin-project-structure` 3.14.7 (oxlint `jsPlugins`) | **Funziona**                                    | Forma del livello alto di `src/` e di ogni `src/features/<feature>/` (solo `components/ hooks/ lib/ __mocks__/ actions.ts`; estensioni `mint/`, `museum-plugin/`)                  |
| `eslint-plugin-boundaries` 7.4.5                              | **Non utilizzabile** (rimosso dalle dipendenze) | Sotto oxlint 1.90 non ha il resolver dei moduli: non segnala nulla neanche su una violazione inserita apposta                                                                      |
| `unicorn/filename-case`                                       | non adottato                                    | check-file copre già i nomi per ruolo con più precisione                                                                                                                           |
| `dependency-cruiser` (già presente)                           | **Esteso**                                      | Nuove regole: il codice condiviso non importa le feature; le feature non importano le route. Aggiunto `tsConfig` (prima non risolveva l'alias `@/` e le regole non vedevano nulla) |
| `ls-lint` (già presente)                                      | Aggiornato                                      | `__mocks__` ammesso; resta per CSS/MDX                                                                                                                                             |

Configurazione: override "Project structure" in `.oxlintrc.json`, `.dependency-cruiser.json`, `.ls-lint.yml`. Ho verificato che le regole falliscono davvero con file di prova (file fuori posto, nome sbagliato, import vietato). oxlint non è stato aggiornato (1.90.0).

## Cosa si è spostato (vecchio → nuovo)

Spostamento fatto con `git mv` (la storia segue i file) tramite un codemod che ha riscritto gli import (418 file toccati), poi aggiornati docs, config (Storybook, knip, vitest, i18next, openapi-ts, dependency-cruiser, prettierignore) e due spec che leggevano percorsi (`page-end-space`, `viewport-heights-stability`, `no-ai-labels`). 434 file spostati; elenco completo per cartelle (tra parentesi il numero di file):

| Nuova cartella               | Provenienza                                                                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `features/assistant`         | `components/assistant` (6), `lib` (2)                                                                                                                                                                                                  |
| `features/auth`              | `components/auth` (5), `lib` (3)                                                                                                                                                                                                       |
| `features/checkout`          | `app/…/checkout` (2), `components/mantine` (2), `components/payments` (4), `lib` (5)                                                                                                                                                   |
| `features/content-expansion` | `components/expansion` (7), `lib` (5)                                                                                                                                                                                                  |
| `features/contents`          | `app/…/content/[id]` (3), `components/editing` (4), `components/mantine` (4), `lib` (5)                                                                                                                                                |
| `features/editing`           | `components/editing` (14)                                                                                                                                                                                                              |
| `features/group-tours`       | `app/…/room/[code]` (2), `components/group` (22), `lib` (3)                                                                                                                                                                            |
| `features/is-populated.ts`   | `lib` (1)                                                                                                                                                                                                                              |
| `features/map`               | `components/pascal` (3), `components/three` (1), `lib/pascal` (5)                                                                                                                                                                      |
| `features/map-editor`        | `app/…/museum/[id]/edit/mapeditor` (2), `components/pascal` (8), `lib/pascal` (3), `lib/pascal/museum-plugin` (11), `lib/pascal/museum-plugin/components` (6)                                                                          |
| `features/marketplace`       | `components/mantine` (6)                                                                                                                                                                                                               |
| `features/museums`           | `app/…/museum/[id]/(details)` (4), `app/…/my-museums` (1), `components` (1), `components/editing` (6), `components/location` (6), `components/mantine` (2), `hooks` (1), `lib` (12)                                                    |
| `features/navigator`         | `app/…/(tabs)/navigator` (10), `components/mantine` (9), `lib` (2)                                                                                                                                                                     |
| `features/object-models`     | `components/pascal` (13), `lib` (8), `lib/mint` (6), `lib/pascal/mint/client/@tanstack` (1), `lib/pascal/mint/client` (6), `lib/pascal/mint/client/client` (4), `lib/pascal/mint/client/core` (8), `lib/pascal` (1)                    |
| `features/objects`           | `components/editing` (1), `components/mantine` (3), `lib` (2)                                                                                                                                                                          |
| `features/permissions`       | `lib` (5)                                                                                                                                                                                                                              |
| `features/plan-visit`        | `app/…/tour/plan` (8), `lib` (2)                                                                                                                                                                                                       |
| `features/profile`           | `app/…/user/[id]` (3), `components/editing` (1)                                                                                                                                                                                        |
| `features/qr`                | `app/…/scan` (3), `components` (4), `lib` (3)                                                                                                                                                                                          |
| `features/quiz`              | `app/…/tour/[id]/quiz` (7), `app/…/tour/[id]/quiz/result/[token]` (2), `components/editing` (1), `lib` (3)                                                                                                                             |
| `features/search`            | `components/mantine` (16), `lib` (3), `lib/search` (8)                                                                                                                                                                                 |
| `features/shell`             | `app/…/(tabs)` (1), `components/mantine` (3), `components/navigation` (9), `lib` (3)                                                                                                                                                   |
| `features/subjects`          | `app/…/subject/[id]` (2), `components/editing` (2), `components/pascal` (1), `lib` (3)                                                                                                                                                 |
| `features/tour-navigation`   | `app/…/museum/[id]/navigation` (37), `app/…/museum/[id]/navigation/tour/[tourId]` (3), `app/…/museum/[id]/navigation/tour/[tourId]/[stepId]/@modal/open` (2), `components/pascal` (2), `lib` (21), `lib/pascal` (5), `lib/schemas` (2) |
| `features/tours`             | `app/…/tour/[id]` (3), `app/…/tour` (1), `components/editing` (1), `components/mantine` (3), `lib` (5)                                                                                                                                 |
| `features/translation`       | `components` (2), `lib` (3)                                                                                                                                                                                                            |

Altri spostamenti: `src/lib/pascal/mint/client` (SDK generato, ripristinato byte per byte) → `features/object-models/mint/client`; `lib/mint/*` → `features/object-models/mint/`; `lib/pascal/museum-plugin` → `features/map-editor/museum-plugin`; `lib/schemas/navmesh*` → `features/tour-navigation/lib`. `src/components/ui` e `agents-ui` (registry shadcn/LiveKit) e `src/lib/utils.ts` restano dove sono (percorsi fissi per la CLI shadcn, `components.json`).

Spostati poi nel livello condiviso per rispettare "shared non importa feature": `LinkButton`, `ProgressLink`, `DifficultyBadge`, `DurationBadge`, `ModelViewer`, `PerfStats` → `src/components/mantine`; `use-progress-router` → `src/hooks`; `navigation-progress`, `gltf-decoder`, `auth-client` → `src/lib`; `ai-models`, `ai-mock` → `features/ai`.

## Warning di lint

|                        | Prima | Dopo  |
| ---------------------- | ----- | ----- |
| `pnpm lint`            | 45    | 0     |
| `pnpm lint:type-aware` | 60    | **1** |

Risolti rifattorizzando (funzioni/hook/componenti estratti, early return, tabelle al posto di ternari annidati), senza disabilitare regole né aggiungere commenti di ignore: tour-navigation (`TourNavigation`, `NavigationControls`, `MuseumMap`), `TourForm`/`TourPage`/`tour-order`, `ObjectModelGeneration` (hook e form estratti), `documents.ts`, `reindex.ts`, pagine di ricerca e marketplace, rotta `content-audio`, script di seed (`seed-catalog`, `seed-demo-museum` spezzati in file), `field-value-types`, spec. Deprecazioni: `fetchQuery`→`query`, `FormEvent`→`SubmitEvent`, AI SDK `system`→`instructions` e `onFinish`→`onEnd`. `scripts/catalog-data.ts` (1303 righe di dati piatti) è stato aggiunto all'override "lungo ma piatto" in `.oxlintrc.json`, come `demo-museum-data.ts`.

**Warning rimasto (1)**: `src/plugins/autoTranslate.ts` `inlineMarks` deprecato in `@focus-reactive/payload-plugin-translator` 0.13.4. Toglierlo disattiverebbe la modalità container e cambierebbe l'output delle traduzioni; si risolve solo con un major upgrade del plugin (pin esatto, e non si patcha una dipendenza senza il tuo consenso). Decisione tua.

Nota su `operation` deprecato di Payload: `beforeOperation` passa ancora `'read'` (solo `afterOperation` usa `find/findByID`), quindi passare ai nuovi nomi avrebbe disattivato silenziosamente la guardia `locale=all`. Ho aggiunto un accessor `src/hooks/operationOf.ts` che legge l'operazione con tipo `string` lasciando invariati i valori confrontati. Se preferisci, si può rivedere.

## Commenti

Ogni file non banale ha un commento di testata (cosa è, a quale feature appartiene, chi lo chiama, trabocchetti realmente visti): 342 file modificati con 2015 righe di soli commenti; gli altri avevano già una docblock descrittiva. Le rotte `api/purchases` e `api/token` non hanno chiamanti in `src` e le testate lo dicono.

## knip

Config (`knip.json`): dichiarati entry e percorsi voluti (script, seed, `i18next.config.ts`), con motivi nei commenti dei docs.

Rimossi: `.ui5.mjs` (script di prova con id Mongo fissi, nessun riferimento), `components/ui/orbiting-circles.tsx` e `shine-border.tsx` (DESIGN.md li dava come "da adottare o eliminare"), `features/map/lib/index.ts` (barrel inutilizzato), `fields/Coordinates.ts` e `Portals.ts`, le dipendenze `@mantine/colors-generator`, `@payloadcms/plugin-nested-docs`, `embla-carousel-class-names`, 495 + 484 `export` di funzioni/tipi mai usati da nessuno (tolta la parola `export`) e 5 simboli morti scoperti da lì (`getOwnedContentIds`, `isPurchased`, `storedAnswerKey`, `SEARCH_KINDS`, `TOURS_COLLECTION_SLUG` in `Users.ts`).

Tenuti di proposito (in `knip.json`, ignorati): `my-agent/`, SDK Mint generato, kit vendored `agents-ui`, `src/mocks/`, `navmesh.ts` (sorgente dello schema JSON), skill (`.agents`, `.claude`), `scripts/*` e `src/scripts/*`, seed e boot. Dipendenze non importate ma tenute: `@dnd-kit/dom`, `@livekit/components-styles`, `three-mesh-bvh`, `@types/howler` (peer dependency di pacchetti usati), `@hey-api/client-next` (usato da `openapi-ts.config.ts`), `@payloadcms/plugin-redirects` (citato in `next.config.ts`), `leaflet`, `@geoman-io/leaflet-geoman-free`, `mantine-map` (valutate nei documenti di audit `docs/plan/`; nel dubbio le ho tenute: da rimuovere se confermi che non servono). Binari non elencati `lk` e `dockerd`: usati da script/docs.

## Controlli eseguiti

- `pnpm typecheck`: ok. `pnpm lint`: 0 warning. `pnpm lint:type-aware`: 1 warning (sopra). `pnpm lint:deps`, `pnpm lint:names`: ok. `i18next-cli extract --ci`: nessuna modifica. `knip`: pulito.
- `pnpm test:int` (MongoDB/Typesense/LiveKit avviati con `pnpm services:start`): 86 file, 578 test passati.
- `pnpm test:stories`: 69 file, 254 test passati (identico al baseline su `db-populate`). Qui ho trovato e corretto una regressione mia: il plugin Storybook dei mock di `actions` non copriva né le nuove posizioni né l'alias `@/`; ora risolve dopo Vite.
- `pnpm build`: ok (anche `.next/standalone/scripts`: boot, seed, reindex, tts-check).
- **Non eseguiti**: e2e (`test:e2e`), visual (`test:visual*`, serve la tua approvazione), `test:nightly`. Le rotte non sono state cambiate, ma gli e2e restano da vedere in CI. Gli spec di seed girano in pochi ms nei test int (probabilmente non eseguono il seed su Mongo): il seed refactorato non è stato eseguito davvero.

## Incerto / da fare

- Decisione sul warning `inlineMarks` (major upgrade del traduttore) e su `operationOf`.
- Dipendenze leaflet/geoman/mantine-map e `plugin-redirects`: confermare se rimuoverle.
- Import con 3+ livelli verso la root (`i18n.config`, `.storybook/...`) restano relativi: l'alias `@/` copre solo `src`.
- Il mio euristico indicava ~400 file senza testata; molti avevano già una docblock dopo gli import, non spostata.
- Documenti storici (`qa-reports/`, `reports/`, `research_notes/`, `.impeccable/surfaces/`, `docs/plan/`) citano ancora i vecchi percorsi: sono registri di quel momento, non li ho riscritti.

## ⚠ Conflitti con i branch aperti

Questa ristrutturazione tocca quasi tutti i file (772 file cambiati, ~430 rinominati). I branch aperti (**nav-design-live / PR #57**, la sua base **PR #54**, **PR #53**, **multifloor**, **db-populate**) andranno in conflitto. Consiglio: **fare il merge di quelli prima**, poi rebasare/mergiare `project-structure`; in alternativa rebasare i branch dopo, con `git rebase` + `git mv` (git segue i rinomini per similarità, ma i file di componenti molto modificati possono perderli). Un buon ordine: #54 → #57, #53, multifloor → `db-populate` → questo branch.
