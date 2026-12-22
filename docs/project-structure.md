# Project structure: where is the code of a feature?

Start here when you have to find, explain or change a feature. The map below
answers "feature → folder" in one lookup; the rest of the page explains the
rules behind it, so you can predict where a file lives before you search.

## Feature map

Every feature of the app has **one folder** in `src/features/<feature>/` with
its components, hooks, helpers, server actions, stories and mocks. The URLs
that show it live in `src/app/` (thin route files that import from the
feature); the data it stores is a Payload collection in `src/collections/`.

| Feature (what the user sees)                                                                | Code                                                          | Routes (`src/app/[lng]/(frontend)/…`, `src/app/api/…`)             | Data and server pieces                                                                  | Guide                                                     |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **Tour navigation**: live map, GPS, directions, Spotlight, avatar, QR steps, voice commands | `features/tour-navigation`                                    | `museum/[id]/navigation/**`, `tour/[id]/navigation/**`             | `Tours`, `Objects`; `lib/navigation-tour.server.ts`                                     | [tour-navigation](tour-navigation.md)                     |
| **Museum map editor** (Pascal editor, services, doors, markers)                             | `features/map-editor` (`museum-plugin/` = the Pascal plugin)  | `museum/[id]/edit/mapeditor`                                       | `Museums.map`                                                                           | [interactive-object-models](interactive-object-models.md) |
| **Museum map viewer** (read-only map, floorplan basics)                                     | `features/map`                                                | used by navigation, museum page, editor                            | –                                                                                       | –                                                         |
| **Object 3D models** (Mint generation, flat artwork, catalog)                               | `features/object-models` (`mint/` = Mint API + generated SDK) | object page, editor panels                                         | `src/jobs`, `src/tasks`, `src/endpoints/mint.ts`                                        | [interactive-object-models](interactive-object-models.md) |
| **Tour quiz** (single and group)                                                            | `features/quiz`                                               | `tour/[id]/quiz/**`                                                | `QuizQuestions`, `QuizAttempts`                                                         | [tour-quiz](tour-quiz.md)                                 |
| **Group tours** (LiveKit rooms, host, requests)                                             | `features/group-tours`                                        | `room/[code]`, `api/rooms/**`                                      | LiveKit                                                                                 | [group-tours](group-tours.md)                             |
| **Search** (Typesense, marketplace and navigator scopes)                                    | `features/search`                                             | `search/**`, `api/navigator-search`                                | collection hooks write the index (`lib/sync.ts`)                                        | [search](search.md)                                       |
| **Marketplace** (tab with tours/contents/objects)                                           | `features/marketplace`                                        | `(tabs)/marketplace`                                               | –                                                                                       | [search](search.md)                                       |
| **Navigator / home** (discover rails, museums near you)                                     | `features/navigator`                                          | `(tabs)/navigator`                                                 | –                                                                                       | –                                                         |
| **AI translation** (content translated on demand)                                           | `features/translation`                                        | every localized page                                               | `src/plugins/autoTranslate.ts`, `src/fields/editorial.ts`, `src/endpoints/localized.ts` | [ai-translation](ai-translation.md)                       |
| **Subjects and Wikidata**                                                                   | `features/subjects`                                           | `subject/[id]`                                                     | `Subjects`, `src/tasks/importWikidataSubjects.ts`                                       | [subjects-and-wikidata](subjects-and-wikidata.md)         |
| **Permissions** (visibility, roles, who may read/edit)                                      | `features/permissions` (rules) + `features/editing` (UI)      | –                                                                  | `src/access/**`, collection `access` blocks                                             | [permissions-and-editing](permissions-and-editing.md)     |
| **Editing forms** (generic inputs: cover, price, members, visibility)                       | `features/editing`                                            | `*/new`, `*/edit`                                                  | –                                                                                       | [permissions-and-editing](permissions-and-editing.md)     |
| **Checkout and unlocks** (Stripe)                                                           | `features/checkout`                                           | `checkout/**`, `api/checkout`, `api/purchases`                     | `Purchases`, `src/hooks/onCheckoutCompleted.ts`                                         | –                                                         |
| **Planned visit** (describe your visit, get a tour)                                         | `features/plan-visit`                                         | `tour/plan`, `api/plan-tour`                                       | –                                                                                       | [planned-visits](planned-visits.md)                       |
| **Content expansion** (longer/simpler versions of a text)                                   | `features/content-expansion`                                  | `api/expand`                                                       | `ContentVariants`                                                                       | –                                                         |
| **Contents** (texts, audio, rights)                                                         | `features/contents`                                           | `content/**`, `api/content-audio/**`                               | `Contents`, `ContentAudio`, `src/tasks/generateContentAudio.ts`                         | –                                                         |
| **Tours** (tour page, tour form)                                                            | `features/tours`                                              | `tour/**`                                                          | `Tours`                                                                                 | –                                                         |
| **Museums** (museum page, forms, location, opening hours)                                   | `features/museums`                                            | `museum/**`, `my-museums`                                          | `Museums`, `MuseumCategories`                                                           | [museum-location](museum-location.md)                     |
| **Objects** (object page pieces, metadata form)                                             | `features/objects`                                            | `object/[id]`                                                      | `Objects`                                                                               | –                                                         |
| **Profile** (user page, profile form)                                                       | `features/profile`                                            | `user/[id]`                                                        | `Users`                                                                                 | –                                                         |
| **Auth** (login, signup, session)                                                           | `features/auth`                                               | `(auth)/login`, `(auth)/signup`                                    | `Users` (Payload auth cookie)                                                           | –                                                         |
| **QR** (scanner, QR sheet, share)                                                           | `features/qr`                                                 | `scan`, `api/qr-sheet`                                             | –                                                                                       | [tour-navigation](tour-navigation.md)                     |
| **Voice assistant** (speech, VAD, assistant button)                                         | `features/assistant`                                          | `api/assistant`, `api/speech`, `api/transcribe`, `api/guide/token` | `my-agent/` (LiveKit agent)                                                             | [tour-navigation](tour-navigation.md)                     |
| **App shell** (header, nav bar, providers, language switcher)                               | `features/shell`                                              | `layout.tsx` files                                                 | –                                                                                       | –                                                         |
| **AI models** (Groq / Fish Audio / mock)                                                    | `features/ai`                                                 | –                                                                  | –                                                                                       | [development](development.md)                             |

Not feature code, so not in `features/`:

| What                                                                 | Where                                                                                                                                                                       |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payload collections, fields, access, jobs, tasks, endpoints, plugins | `src/collections`, `src/fields`, `src/access`, `src/jobs`, `src/tasks`, `src/endpoints`, `src/plugins` (the Payload layer; hooks that guard collections are in `src/hooks`) |
| Payload config, generated types, SDK                                 | `src/payload.config.ts`, `src/payload-types.ts` (generated), `src/payload-sdk.ts`                                                                                           |
| Generic UI used by many features                                     | `src/components/mantine` (ours), `src/components/ui` (shadcn registry, keep the CLI's paths), `src/components/agents-ui` (vendored LiveKit kit)                             |
| Generic helpers used by many features                                | `src/lib` (`utils.ts` is shadcn's fixed `cn` path)                                                                                                                          |
| Locale files                                                         | `src/app/i18n/locales/<lng>/<namespace>.json`                                                                                                                               |
| Storybook mocks, MSW handlers, fixtures                              | `src/mocks`                                                                                                                                                                 |
| Seed, reindex and deploy scripts                                     | `src/seed*.ts`, `src/scripts`, `scripts/` ([standalone deploy](standalone-deploy.md))                                                                                       |
| Tests                                                                | `tests/int` (Vitest), `tests/e2e` (Playwright), `tests/helpers`; component stories sit beside their component                                                               |
| The LiveKit voice agent (separate subproject)                        | `my-agent/`                                                                                                                                                                 |

## The structure in one picture

```txt
src/
├── app/                      Routes only. Thin: parse params, check access, load data, render a feature component.
│   ├── [lng]/(frontend)/…    Public site (URLs unchanged by the restructure)
│   ├── (payload)/            Payload admin + REST/GraphQL
│   ├── api/                  Custom route handlers
│   └── i18n/locales/         Translations
├── features/<feature>/       One folder per feature, always the same shape:
│   ├── components/           React components (PascalCase.tsx) + their *.stories.tsx, *.module.css
│   ├── hooks/                React hooks (use-something.ts)
│   ├── lib/                  Plain TypeScript: rules, queries, helpers, types (kebab-case.ts)
│   ├── actions.ts            'use server' actions of the feature (optional)
│   └── __mocks__/actions.ts  What Storybook loads instead of actions.ts (optional)
├── components/               Shared UI (no feature imports)
├── lib/                      Shared helpers (no feature imports)
├── collections/ fields/ access/ jobs/ tasks/ endpoints/ plugins/ hooks/   Payload layer
├── mocks/                    Storybook / test mocks
└── payload.config.ts …       Entry files the frameworks look for
```

Two extras exist because the code is generated or plugin-shaped:
`features/object-models/mint/` (hand-written Mint API wrappers and the
generated SDK in `mint/client/`, regenerated with `pnpm openapi-ts`, never
edited) and `features/map-editor/museum-plugin/` (the Pascal plugin: node
definitions, renderers, placement tool).

### Rules that keep it understandable

1. **A feature folder is self-contained.** Everything that only makes sense
   for the feature (its components, hooks, rules, stories, mocks) lives in it.
   Open the folder, read `components/`, you have the UI; read `lib/`, you
   have the rules.
2. **Route files stay thin.** `page.tsx`, `layout.tsx`, `route.ts` read the
   params, guard access (`notFound`, redirects), fetch, and render
   `<SomethingPage …/>` from a feature. The URL layout (`src/app/**` folder
   names, route groups, `@modal` slots, intercepting routes) is part of the
   product and never changes with a refactor.
3. **Dependencies point downwards**: `app → features → shared (components, lib)`.
   Shared code never imports a feature and features never import a route
   (checked by `pnpm lint:deps`). Features may import each other when one is
   built on another (tour navigation uses map, quiz uses permissions); if two
   features need the same piece, move the piece to shared.
4. **Shared means used by several features and knowing none of them.** If a
   helper imports a feature, it is not shared: move it into that feature.
5. **Server and client stay apparent from the name**: `*.server.ts` for code
   that must never reach the browser, `'use client'` at the top of client
   components, `actions.ts` for server actions.
6. **Stories, CSS modules and mocks sit beside what they belong to**
   (`Foo.tsx`, `Foo.stories.tsx`, `Foo.module.css`), tests live under `tests/`
   because they cross features.

### Naming rules

| Thing                             | Rule                                                                                                   | Example                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Feature, folder                   | `kebab-case` (only `__mocks__` is special)                                                             | `features/group-tours/`              |
| React component file              | `PascalCase.tsx`, one main component per file                                                          | `components/TourQuiz.tsx`            |
| Story / CSS module                | component name + `.stories.tsx` / `.module.css`                                                        | `TourQuiz.stories.tsx`               |
| Hook                              | `use-kebab-case.ts` inside `hooks/`                                                                    | `hooks/use-checkout.ts`              |
| Helper, rule, query               | `kebab-case.ts` inside `lib/`                                                                          | `lib/quiz-core.ts`                   |
| Server-only helper                | `name.server.ts`                                                                                       | `lib/quiz.server.ts`                 |
| Server actions                    | `actions.ts` at the feature root                                                                       | `features/quiz/actions.ts`           |
| Payload collection / field / task | `PascalCase.ts` for collections, `camelCase.ts` for fields, tasks and hooks (Payload convention, kept) | `collections/Tours.ts`               |
| Next special files                | fixed by Next.js                                                                                       | `page.tsx`, `layout.tsx`, `route.ts` |
| Import style                      | `@/` alias for anything outside the current folder, `./` for siblings                                  | `@/features/quiz/lib/quiz-core`      |

Names say what the file is, not who uses it. A file you cannot place in a
single feature is a candidate for `src/lib` or `src/components`; if you are
unsure, put it in the feature that uses it most and move it when a second
feature needs it.

### Adding something new

- **A new page**: create the route folder under `src/app/[lng]/(frontend)/…`
  with a thin `page.tsx`; put the components in `features/<feature>/components`.
- **A new feature**: create `src/features/<name>/` with only the folders you
  need (`components/`, `hooks/`, `lib/`), add it to the map above, and to the
  docs guide list in `AGENTS.md` if it has one.
- **New server action**: `features/<feature>/actions.ts`; if a story uses
  components that import it, add `__mocks__/actions.ts` (the Storybook config
  swaps it in).
- **New collection**: `src/collections/<Name>.ts`, registered in
  `payload.config.ts`; the feature code that reads it lives in the feature.

## How it is enforced

| Check                                                  | What it enforces                                                                                                                    | Run by                           |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `eslint-plugin-check-file` (oxlint `jsPlugins`)        | File and folder names by role (table above)                                                                                         | `pnpm lint`, the pre-commit hook |
| `eslint-plugin-project-structure` (oxlint `jsPlugins`) | Top level of `src/` and the fixed shape of a feature folder (`components/`, `hooks/`, `lib/`, `__mocks__/`, `actions.ts`)           | `pnpm lint`, the pre-commit hook |
| `dependency-cruiser`                                   | Layering: shared code does not import features, features do not import routes, the browser never reaches the Typesense admin client | `pnpm lint:deps`, CI             |
| `ls-lint`                                              | Names of non-code files (CSS, MDX) and route folders                                                                                | `pnpm lint:names`, CI            |

Configuration: `.oxlintrc.json` (the override "Project structure"),
`.dependency-cruiser.json`, `.ls-lint.yml`. `eslint-plugin-boundaries` was
evaluated and is not used: it needs a module resolver that oxlint's JS plugin
layer does not provide, so it silently reports nothing.

## Why this structure

- **Next.js is unopinionated about it**: the official guide lists three
  strategies (everything outside `app`, everything in top-level folders inside
  `app`, or split by feature/route) and says the only rule is to be
  consistent ([Next.js: Project structure](https://nextjs.org/docs/app/getting-started/project-structure)).
  It also states that colocated files are never routable until a `page` or
  `route` file exists, which is what makes thin routes plus a `features/`
  folder safe.
- **Community practice for apps this size** converges on a `features/` (or
  `modules/`) folder next to `app/`, one folder per feature with
  components/hooks/lib inside, and routes that only compose
  ([DEV: feature-driven architecture with Next.js](https://dev.to/rufatalv/feature-driven-architecture-with-nextjs-a-better-way-to-structure-your-application-1lph),
  [freeCodeCamp: reusable architecture for large Next.js applications](https://www.freecodecamp.org/news/reusable-architecture-for-large-nextjs-applications/),
  [DEV: modular architecture for Next.js 16](https://dev.to/ramacan/modular-architecture-example-for-nextjs-16-1nln)).
  Before, code was grouped by _kind_ (`components/`, `lib/` with 184 flat
  files) and by _route_ (navigation code lived under
  `museum/[id]/navigation/`); finding one feature meant searching three trees.
- **Payload keeps its own conventions**: collections, fields and access
  functions stay where every Payload project (and its docs and templates) puts
  them, because Payload's tooling and every newcomer from the Payload world
  look there. Features own the UI and rules around them.
- **Why not barrel files / strict module APIs**: the project is a university
  app with many small cross-feature reads; an `index.ts` per feature adds a
  layer to maintain and to explain, and hides where a function is defined,
  which is the opposite of the goal ("where is the code of this feature?").
  Direct paths are greppable and clickable.
- **Why enforce with lint**: a structure that depends on memory decays. The
  checks fail the commit when a file is misplaced or misnamed, so the map in
  this page stays true.
