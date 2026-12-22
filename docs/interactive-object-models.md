# Interactive object models

The map editor's "Objects" panel (`ObjectCatalogPanel`) is our own Mantine
panel: full-width "Create a new object" and "Browse the catalog" buttons, a
search field, the collapsible "Needs a model" list with Generate actions, and
a grid of object tiles. It no longer wraps Pascal's `ItemsPanel`, whose
category row (a two-letter tile for our one category) and Library / Community
/ Mine chips can't be turned off; a tile still calls Pascal's
`activateCatalogItem()`, so placement is Pascal's own flow. Create and
Generate open the same Mantine modal, using useForm and Dropzone. A tile
whose object has a generated model also carries "Regenerate model" for those
who manage the object (see Regeneration).

## Automatic generation

Whoever adds a work does nothing: its model appears in the app some minutes
later. `queueAutomaticModelGeneration` (`src/features/object-models/lib/automatic-model-generation.ts`,
the `objects` afterChange hook) queues `generateObjectModel` (default queue,
every five minutes, Mint's `auto` mode, no review, no notification) once: when
the object is created, or edited while it still has no model. An object with a
model keeps it: editing its text neither spends credits nor replaces it. A
generation still pending for the object is not queued twice, and the
interactive flow and the workflow's own persistence pass
`skipMintModelGeneration`.

The workflow then:

1. stands down (the job completes, no error) unless Mint's available
   credits cover the model's whole estimated cost (`estimatedTotal`, ~250
   credits for a `fast` model, not the ~123 `requiredToStart`: Mint
   charges the rest as it builds, and pauses a model it can't pay for). No
   reserve is kept back for the generations staff ask for;
2. skips an object that got a model since it was queued;
3. takes the object's own photo as Mint's reference image (below);
4. adds the work's Wikidata reference (below), searching the object's name;
5. starts Mint, polls, and persists the model like before.

## What Mint is told

- **The preamble.** Mint has no system prompt, only the prompt, so every
  generation leads with `MINT_PROMPT_PREAMBLE` (`src/features/object-models/lib/model-generation.ts`,
  added in `startMintModelGeneration`, where every start goes through): "a
  real object from a museum collection, modelled as the physical object
  itself… as it looks today… no display case, label or background". Neutral
  on purpose: "a work of art" would push a science museum's engine or a
  fossil toward ornament, and add frames or pedestals; a pedestal isn't
  banned, since for many sculptures the base is part of the work. Only Mint
  sees it: the stored prompt (a thumbnail's alt text, a job's input) stays
  the object's. Tried live on the bust of Nefertiti (`fast`, same picture,
  2026-12): the same model as without it, nothing added around it; with a
  reference image, the picture decides. A text-only comparison was not run.
- **The object's photo** (`objectPhotoReference`,
  `src/features/object-models/lib/model-reference.ts`): the generations nobody steers (the
  automatic flow, a non-owner's from the editor) send the object's
  thumbnail, as its curator uploaded it, as `imageUrl`, before the Wikidata
  picture: it shows this very piece, the Wikidata one may be another
  version or another angle. A thumbnail that is a model's render (an
  `objectsModels` doc with a `mintModelId` or a `wikidataId` uses it: Mint
  and Wikidata pictures replace the object's) is no photo and is left out.
  The owner's own reference images in the editor win over both.

## Wikidata reference

`withWikidataReference` (`src/features/object-models/lib/model-reference.ts`, both workflows) appends
the item's English label and description to Mint's prompt and, unless the
generation already has reference images, uploads its Commons picture (P18,
`Special:FilePath?width=1024`, fetched with our Wikimedia user agent) to Mint
as `imageUrl`. Best effort: Wikidata failing leaves the generation as it
was; Commons failing, or Mint refusing the picture (a classical nude is a
422 content-policy problem), leaves only the picture out.

- The item is the object's own `wikidataId`. The creation modal's "Link a
  known work" field (`WikidataMatchField`, actions in
  `src/features/object-models/actions.ts`) looks the typed title up as it is
  typed. The one exact work (the `findArtwork` rule below) is preselected,
  so leaving the field alone gives the same model as the automatic flow; an
  ambiguous title preselects nothing. A card shows the chosen item's
  picture, description and Wikidata link to check it; "Don't use Wikidata"
  turns it down (not preselected again for that title). Editing the title
  clears the choice. The chosen id is saved on the object, which also links
  its author and movement. A Wikidata outage is said as such, not as "no
  match".
- The automatic flow searches an object without one itself (`findArtwork`,
  `src/features/subjects/lib/wikidata-artwork.ts`): an item counts only if its label or alias
  (English or Italian) is exactly the object's name, its `instance of` is a
  work-of-art class, and it is the only such item. "Mona Lisa" or "Il Quarto
  Stato" match; "Madonna and Child", "Vaso" or "David" match none. Several
  such items are told apart by the object's `artist` (the item's creator,
  P170: "Las Meninas" by Velázquez, not Picasso's) and, if still tied, by the
  museums exhibiting it (collection or location, P195/P276: van Gogh's
  "Sunflowers" in the National Gallery); names match word by word, without
  accents, in any of a few languages. Still more than one, or none left:
  nothing is used (van Gogh's "The Starry Night" is a painting and a
  drawing). The creation modal's preselection keeps the plain rule: there
  the curator picks. A found item is never saved on the object: it only
  steers the model.

## Flat works (paintings)

Mint reads a painting's picture as a scene and models the figures in it
(The Night Watch came out as two standing men), so a flat work is never
sent to Mint: its model is built from its own Wikidata picture
(`src/features/object-models/lib/flat-artwork-model.ts`, `src/features/object-models/lib/flat-artwork.ts`). Flat means
an `instance of` in `FLAT_CLASSES` (`src/features/subjects/lib/wikidata-artwork.ts`) and none
of the solid classes: paintings, drawings, prints and altarpieces are
`framed` (the picture on a canvas in a gilded frame), frescoes, tapestries
and mosaics `bare` (the picture on a thin slab).

- The model is a hand-written binary glTF: a generated frame (a stock one
  stretched to fit would distort its moulding), a canvas box and the picture
  as a 2048 px JPEG texture, a few hundred KB. The frame is a classic gilded
  moulding (`FRAME_PROFILE`: a lip over the picture, a step, a cove, a
  rounded bead) swept round the picture with mitred corners. It costs no credits and is ready at once.
- Real size: Wikidata's height (P2048) or width (P2049) in metres, the
  picture's proportions for the other side (never stretched); 80 cm high
  when Wikidata has neither.
- It hangs on a wall: the `objectsModels` doc stores `mounting`
  (`wall-side`, width, height, depth) and `wikidataId`; `objectAsset()`
  gives Pascal `attachTo: 'wall-side'`, the dimensions and an offset of half
  the height (Pascal's own "Picture" convention: centred, back on z = 0,
  facing +Z). A placed standee is not upgraded to it (`upgradeDefaultModelNode`):
  a floor standee can't become a picture where it stands.
- Automatic flow: the `flat-artwork` step, before the credit check, builds
  it for the work found (`findArtwork`) or chosen. A Wikidata error fails
  the job rather than sending a painting to Mint.
- Interactive flow: a start command for an object whose chosen work is flat
  queues `flatArtworkModel` instead of a preview (`isFinalModelJob`: it ends
  with the saved model). The modal's card says the model is built from the
  picture, and the button reads "Create the model". Wikidata failing there
  leaves the work to Mint, whose preview the curator still reviews.
- Marked by its curator (`objects.flatWork`: `framed` or `bare`, and its
  height and width in cm, optional; set in the admin, or in the editor's
  creation modal, "What is it?"): a painting Wikidata doesn't know (a local
  painter, a generic or ambiguous title) is flat too. Its picture is its
  Wikidata work's when there is one, else the object's own photo (its
  thumbnail, which stays its thumbnail; `objectsModels.wikidataId` empty);
  the curator's height wins over Wikidata's, the photo giving the width. A
  thumbnail that is a generated model's render is no photo. A marked work
  is never sent to Mint, even when Wikidata fails, and the modal's button
  reads "Create the model" for it as well.
- No picture yet: a blank, primed canvas in the frame at the given size
  (3:4 when only one side is known), `objectsModels.placeholder`, so the
  curator can hang it now. Adding a photo or changing the size queues the
  automatic flow again (`queueAutomaticModelGeneration`), which replaces it
  with the photo's model.
- A replaced flat model re-saves the maps of the museums exhibiting the
  object (`refreshPlacedWork`): their save re-points every work hung on a
  wall at the object's current model, where it hangs
  (`upgradeDefaultModelNode`, like the floor standee).
- The creation modal asks "What is it?" (an object or sculpture, a
  painting/drawing/print, a fresco/tapestry/mosaic) unless the chosen
  Wikidata work already says it is flat. A flat kind shows the height and
  width, makes the description optional and turns the images into one
  optional photo, uploaded as the object's thumbnail; nothing goes to Mint.

## Regeneration

Those who manage the object (its owner or a super admin, the `objects`
update rule) can replace a generated model with the interactive flow:
"Regenerate model" in the modal and on its catalog tile in the editor, and
"Regenerate 3D model" (or "Generate 3D model" when it has none) on the object
page (`ObjectModelActions`, under "Manage"; it also mounts the notifier there). Those
entry points open straight on the form. While the new model is generated
and reviewed, the saved one stays in place (and on the map): the modal shows
it only as a small "Current model", without actions, beside the form or the
preview, and the approve button says "Approve and replace the model". The
endpoint refuses a start for an object that has a model to anyone else, and a
hand-uploaded model is never offered for regeneration.

## Flow

1. TanStack Query reads objects through the Payload SDK. `objectAsset()` adapts
   saved models to `AssetInput` with `source: 'library'`.
2. For a new object, the create command saves its title, description and the
   Wikidata item chosen in the modal while suppressing automatic model
   generation for that request. Image uploads use
   Mint's generated SDK and stable upload idempotency keys.
3. The generation command queues `interactiveObjectModel` and returns the job
   immediately. The browser starts Payload's built-in jobs runner and polls the
   job document with the ordinary Payload SDK.
4. The workflow loads the object, starts Mint in review mode, and waits until
   `preview_ready`. Its task output stores the operation and preview assets.
   A completed preview job means the preview can be reviewed.
5. The modal shows Mint's preview image. Revise queues another preview workflow
   with feedback. Approve queues `finalizeObjectModel`, referencing the completed
   preview job. The endpoint derives the Mint operation ID from that job.
6. Finalization approves Mint, waits for the final model and settled credits,
   then reuses `persistMintModelAssets` to save the GLB and link `Object.model`.
7. `ModelGenerationNotifier`, mounted once by the editor (and by the object
   page for its managers), polls the user's
   running model jobs (`startedModelJobsOptions`) and shows a Mantine
   notification when one moves on: "Preview ready" (the generation waits for
   the user's review: no final model until they approve), "Model ready", or a
   failure with Mint's message. Its button reopens the object's modal, which
   resumes at the job's current step. The modal itself shows no notification.
8. When the final job completes, the client invalidates the object and catalog
   queries. Position calls Pascal's `activateCatalogItem()` with the saved asset.
   Pascal owns cursor placement, commit, cancel, undo, and scene-node creation.
   The editor's existing save callback persists the museum map.

Mint running out of credits, however it says so (a 402 `billing-required`
problem, an operation paused in `billing_required`, our own start check),
fails the job with the one error `MINT_OUT_OF_CREDITS`
(`src/features/object-models/mint/out-of-credits.ts`), which the modal and the notifier show as
a translated "Mint has run out of credits…" (`modelErrorMessage`). A final
model paused for credits is resumed (`:resume`) by "Retry saving model" once
credits are added.

Both workflows use Payload's `interactive-models` queue and the same per-object
concurrency key. Mint polling uses asynchronous timers, bounded to thirty minutes.
The first job completes at preview; no job waits on a human decision.

## Default model (info standee)

Every object is placeable, even without a Mint model (generation failed, still
pending, or never started). `placeableObjectAsset()` in
`src/features/object-models/lib/object-assets.ts` returns the object's Mint asset when it has
one and otherwise the bundled default: a matte exhibition info standee
(`public/models/default-standee.glb`, ~10 KB, 0.35 × 1.09 × 0.26 m, origin at
the floor centre, +Y up, reading side facing +Z). Its catalog thumbnail is the
object's own thumbnail, or `public/models/default-standee.svg`. The asset keeps
the Payload object ID and the `museum-objects` category, so `museumObjectId()`,
`syncMuseumObjects` and the curator map guard treat it like any other object.
Objects on the default model also stay in the "Needs a model" list.

Placed nodes store the model URL, so a model generated later does not change
them immediately. On the next save of the museum map, `syncMuseumObjects`
replaces the standee's `src`, `thumbnail` and `dimensions` with the object's
Mint asset (`upgradeDefaultModelNode()`), keeping the node ID, position and
rotation. Until then, editors and visitors still see the standee.

Pascal renders item GLBs at native size, so the model is in real metres.
Regenerate it with `pnpm models:standee` (`scripts/generate-default-standee.mjs`,
three.js `GLTFExporter` in Node with a small `FileReader` polyfill). The script
reloads the file with `GLTFLoader` and prints its bounding box; if the size
changes, update `DEFAULT_MODEL_DIMENSIONS` in `object-assets.ts`.

## Existing APIs and contracts

- `src/features/object-models/lib/model-generation-client.ts` exposes TanStack query/mutation options.
  The UI uses `useQuery` and `useMutation` rather than a separate status store.
- Generated Hey API Zods validate Mint generation, revision, uploads, and returned
  operations on both sides. `payloadMintJSONField()` derives Payload JSON Schema
  from those Zods. Job types come from regenerated Payload input/output schemas.
- `POST /api/objects/create-for-model` saves a new object without the automatic
  generation hook. `POST /api/objects/:id/generate-model` validates start, revise,
  or approve commands and queues the corresponding workflow.
- There is no custom generation-status endpoint. Native `payload-jobs` reads are
  restricted to the requesting user's interactive jobs.
- The installed browser SDK has no `jobs.queue()` method. Its `request()` calls
  the command endpoint and built-in `GET /api/payload-jobs/run`. The latter runs
  queued work; it cannot create a job from arbitrary workflow input.
- The narrow `/api/mint/v1` bridge uses generated SDK calls with server-only
  credentials for reference uploads and fresh operation/model reads.
- Reference uploads (the curator's images through the bridge, the object's
  photo and the Wikidata picture in the workflows) go through `uploadMintReferenceImage`
  (`src/features/object-models/mint/reference-image.ts`): Mint answers an upload with an
  operation whose resource is the image, not with the image the generated
  types promise, so the URL is read from the image once the operation has
  succeeded. Reading `thumbnailUrl` off the answer silently dropped every
  reference picture (a non-owner's generation never got the object's photo).

## Credits

`startMintModelGeneration` checks Mint's `totalAvailable` credits (the monthly
allowance plus the top-up balance) against the estimate's `requiredToStart`,
and refuses estimates above a fixed cap. It used to take the minimum with
`monthlyRemaining`, which is 0 for an account with top-up credits and no
monthly plan, so every generation failed and objects kept the standee.

## Runtime and retry behavior

Payload's existing in-process autoRun checks the interactive queue every five
seconds as a backup to the browser's immediate runner request. The deployed
Next.js process must stay running. Closing the modal does not cancel server work;
reopening restores the latest job, and the notifier tells the user when to come
back. At preview, Mint waits for user approval.
After approval, finalization can finish while the editor is closed.

Stable command IDs deduplicate retries; Mint idempotency keys protect remote
submissions. Per-object concurrency coordinates executing interactive jobs.
These safeguards do not provide exactly-once persistence across arbitrary server
failures: the existing persistence task retains a crash window between media
creation and linking the object. Museum-specific authorization remains separate.

No Pascal patch or new dependency is needed for this feature. The asset adapter
converts Payload upload URLs to absolute URLs so Pascal does not send them to
its own CDN. Dimensions retain
Pascal's one-metre defaults because Payload has no physical-size fields. Catalog
reads currently use source-English titles; future localized reads should use the
project's existing localized endpoint contract.

## Verification

`automaticModelGeneration`, `automaticModelGenerationFlow` (real Payload and
MongoDB, Mint and Wikidata faked) and `modelReference` cover the automatic
rules, the credit check and the Wikidata matching; `object-model.e2e`
covers the object page's action with generation answered in the browser.

Focused integration tests mock Mint and cover preview waiting, revisions,
approval recovery, persistence, settled credits, duplicate submissions,
server-owned operation references, generated validation, and the asset adapter.
Storybook covers creation, approval, saved-model placement, resumed work, errors,
and the catalog. No test starts paid generation.

### Pending live checks

Paid checks the maintainer asked for, waiting on Mint credits (135 left on
2026-12-07, below one `fast` model's ~250). When the account has credits
again, run them and record the result here and in "What Mint is told":

- **The preamble without a reference image.** Generate the same object
  (e.g. the bust of Nefertiti) twice with `fast` and no `imageUrl`, once
  with `mintPrompt()` and once with the bare prompt, and compare the models:
  shape faithful to the object, nothing added around it (case, label,
  background, invented base). The live check so far had a reference image,
  which decided the result.
