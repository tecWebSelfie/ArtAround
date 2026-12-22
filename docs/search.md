# Search (Typesense)

Marketplace, navigator (home dropdown) and the `/search/{tours,contents,objects}`
pages read one Typesense collection. Payload is the source of truth: its
collection hooks write the index through the Next server (`src/lib/search/*`),
and every read goes through the Next server too. The browser never talks to
Typesense and no key ever has a `NEXT_PUBLIC_` prefix.

## Cluster and environment

| Variable                               | Meaning                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TYPESENSE_HOST`, `TYPESENSE_API_KEY`  | The cluster (Typesense Cloud) and its admin key. Both required.                                                                                           |
| `TYPESENSE_PORT`, `TYPESENSE_PROTOCOL` | Default `443` / `https` (Cloud); the local node uses `8108` / `http`. A deployment sets both explicitly, since a build's `.env` may carry the local ones. |
| `TYPESENSE_COLLECTION`                 | The collection name, default `artaround` (one per environment/database).                                                                                  |

**Locally and in CI** the same variables point at the compose `typesense`
node that `pnpm services:start` runs (Typesense 30.1, `127.0.0.1:8108`,
`http`, development key `xyz`, loopback only): `.env.example` and
`tests.yml` carry those values, so the search pages, the indexing hooks and
integration specs work without a Cloud cluster. A new local database is
indexed as it is seeded (the hooks write on save); an existing one needs
`pnpm search:reindex` once.

There is no fallback in code and no Payload fallback: the node is reached only
because the variables name it. Without the two
required variables, or with the cluster unreachable, reads throw
`SearchUnavailableError` and each surface shows its error state
(`SearchUnavailableAlert`, the dropdown's error line); writes are logged and
skipped, so a Payload save always succeeds. The production container must be
able to reach the cluster over HTTPS and carry the variables in its environment
or `.env.production` ([Standalone deploy](standalone-deploy.md)).

## What is indexed

One document per source document, `id` = `{kind}_{sourceId}`
(`buildSearchDocument()` in `src/features/search/lib/documents.ts`; the schema is
`src/features/search/lib/schema.ts`, the vocabulary `src/features/search/lib/types.ts`):

| Payload collection | `kind`    | Searched text                                   | Also                                  |
| ------------------ | --------- | ----------------------------------------------- | ------------------------------------- |
| `tours`            | `tour`    | title, museum name and city, works of its stops | price, duration, difficulty, subjects |
| `contents`         | `content` | title, works                                    | price, duration, difficulty, subjects |
| `objects`          | `object`  | name, artist, museum name and city              | public description                    |
| `museums`          | `museum`  | name, city, region                              |                                       |
| `users`            | `user`    | full name, username                             |                                       |

- The row's own fields are English (`locale: 'en'`), so they don't depend on who
  saved last. The names of tours, contents and works (and their artists) in the
  other languages they are already translated into go in the excerpt
  (`translatedNames`, searched and never shown), so "raffaello" finds the card
  that reads "Raffaello e Bologna". A translation is a save, so the hooks
  refresh the row; rows written before this need a reindex. Cards
  are hydrated from Payload in the visitor's locale (`src/features/search/lib/hydrate.ts`
  and the routes' own hydration), so titles, prices and images stay correct.
- A city is also found by its foreign names ("Rome", "Rom" for Roma,
  `src/features/search/lib/city-names.ts`); they sit in the excerpt, never shown.
- A content body is never indexed, so a paid body can't leak through a match or
  a subtitle.
- `museum_id` lists every museum a document belongs to (museum mode is one
  `filter_by`); `author_id` and `subject_ids` back the scoped search pages
  (`?author=`, `?subject=`, `src/features/search/lib/search-scope.ts`).
- A tour counts only its visitable stops (`withVisitableStops`) for its price,
  duration and difficulty, as its card, page and checkout do.
- "Works" in tour and content rows: the names and artists of the works behind
  their stops, searched but never shown, so "Caravaggio" finds the tours and
  contents that show his works.

Every searchable text field has `infix: true`: `query.ts` sends
`infix: 'fallback'` (substring match when the prefix one found nothing), and
Typesense refuses that query without it. Change the schema and the query
together.

## Hybrid (semantic) search

Opt-in: with `TYPESENSE_SEMANTIC=true` (`isSemanticSearchEnabled()` in
`src/features/search/lib/client.ts`) a text query is a hybrid one (`searchItems()`):
besides the keyword fields it looks at `embedding`, a vector Typesense computes itself from the title,
excerpt, description, artist, museum name and city with the built-in
multilingual model `ts/paraphrase-multilingual-mpnet-base-v2` (no remote API,
no key). Typesense fuses the two rankings (`alpha: 0.3`, the semantic share),
so an exact title still leads, while a query in any language finds documents
by meaning ("statue greche" → the Riace bronzes). `distance_threshold: 0.4`
drops the semantic matches too far from the query: the vector side otherwise
returns nearly every document. Browsing (`*`) stays keyword-only.

Without the flag (the default: CI, local development, the current production
cluster) the schema has no `embedding` and every query is keyword-only. The
schema and the query read the same flag, so changing it needs a reindex: the
standalone boot runs one at every start, so set the variable in the
deployment's environment and restart. It stays off in CI: there the compose
node would download the model during the first collection create while every
Payload save waits on the index (3 s client timeout, one retry), and the
integration specs time out (`search-typesense.int.spec.ts` checks the
keyword-only schema).

Costs, measured on the local node limited to 2 CPUs (Dec 2026, 129 rows):

- **Memory**: the model is 1.1 GB on disk and loaded whole; the node used
  1.24 GB. With the production cluster's ~414 MB it is killed out of memory
  while creating the collection, so the cluster needs at least 2 GB first.
- **Latency**: ~105 ms more per text query inside Typesense (embedding the
  query), ~530 ms for the first one after a start.
- **First create**: the node downloads the model (~2 minutes) during the
  collection create, longer than the client's 3 s timeout: that create (and
  the reindex around it) reports a failure while the node finishes it.

## Keeping the index in step

- `searchSyncAfterChange` / `searchSyncAfterDelete` (`src/features/search/lib/sync.ts`)
  on each indexed collection: one sync per save. Writes for one row go through
  a per-document queue and decide upsert vs delete from a fresh read of the
  stored document (never the hook's own doc), after the save's transaction has
  finished (Payload has no after-commit hook: the task waits for
  `req.transactionID` to clear), so concurrent saves always end with the row
  matching the latest stored state. In-process; `pnpm search:reindex` repairs
  anything else.
- Reads never trust the index for access: `docsInHitOrder` and the navigator
  hydrate as the visitor (`asViewer`), so a stale row of a document the
  visitor can't read simply drops out.
- Dependent rows: a museum's rename refreshes its tours and objects, and the
  contents of its objects with their authors' user rows (so does a map edit,
  for the objects added or removed: `museum_id`/`museum_name` follow the
  museum that exhibits the object); a
  content's price or a work's name refreshes the tours that include it
  (`resyncToursIncluding`); a tour's visitable stops changing (map edit,
  deleted content: `src/features/tour-navigation/lib/visitable-stops.ts`, `src/features/tour-navigation/lib/tour-stop-cleanup.ts`)
  re-syncs those tours (`resyncSearchDocuments`).
- The collection is created on first use (`ensureSearchCollection`), so
  `pnpm seed` fills a fresh cluster.

## What is never listed

`isUnlistedInSearch()` is the one rule for the hooks and the reindex: private
contents and tours, the tours of one visitor (planned visits, visit copies:
`isPersonalTour`) and tours with no visitable stop (`isEmptyTour`,
`tours.visitableStops` is 0: see
[permissions](permissions-and-editing.md#visitable-stops-derived-server-written))
get no row; a document that becomes unlisted has its row deleted, and gets it
back when it is listed again. The same rules (`LISTED_TOURS`, a `where`, in
`src/features/permissions/lib/visibility.ts`) keep them out of every list of tours.

The museum navigation's actions ("Open next stop", "Nearest food", the
reading options) are client-side commands built from the navigation state
(`navigation-commands.ts`), not documents: the map's Spotlight searches them
beside the catalog, and they never enter the index.

## Result scopes

`searchItems()` (`src/features/search/lib/query.ts`) is the single read path: each
surface passes its kinds, fields (`queryBy`) and filters; ranking is relevance,
then `priority` (tours 10, contents 8, museums 6, objects 5, users 4), then
recency (browsing without a query: priority and recency only).

- **Marketplace** (`src/features/marketplace/lib/marketplace.ts`): tours, contents, objects, users
  (people only with a text query); price filters on tours and contents.
- **Navigator** (`/api/navigator-search`): tours, contents and museums; in
  museum mode (`museumSearchMuseumId`) the locked museum's tours, contents and
  works instead. The route ranks a pool of 40 hits by exact city, title and
  partial city match before keeping `limit`, so an exact match is never cut by
  priority, then hydrates the rows (length, difficulty, stops, price,
  thumbnail, the museum's position for "near you"). Enter without a highlighted
  row opens every result in the marketplace (`allResultsHref`).
- **Search pages** (`/search/{tours,contents,objects}`): one kind each, with
  the URL scopes of `src/features/search/lib/search-scope.ts`.

## Reindex

```bash
pnpm search:reindex
```

`src/scripts/search-reindex.ts` drops the collection and rebuilds every row
with the hooks' own projection. Needed after a schema or projection change, a
database restore (which fires no hooks), or to repair rows missed while the
cluster was unreachable. The standalone boot runs it at every start (bundled as
`standalone-reindex.mjs`), so a deploy always serves a fresh index; a failure
is logged and the app starts anyway.
