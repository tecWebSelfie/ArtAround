# Product patterns: adding items to an ordered list (quick inline search + fuller browse surface)

Evidence labels used below: **[Doc]** official help/docs; **[Code]** read in the product's published source; **[Staff]** vendor staff on the vendor's forum; **[3rd]** third party or search extract only (page not opened). Research date: 2026-12-21. No product was tested live, so visual placement comes only from what the text or code states.

Summary table ("n.d." = not documented in the sources read):

| Product                       | Inline field                                               | Label and place of the fuller path            | Surface                                     | Multi-select                                                              | Already added                      | Query carried over             | Create new                                      |
| ----------------------------- | ---------------------------------------------------------- | --------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------- | ------------------------------ | ----------------------------------------------- |
| WordPress block inserter      | search popover at the insertion point, max 6 block results | "Browse all" button under the results         | side inserter panel (docs: "larger window") | no, one click = one insert; panel stays open on desktop, closes on mobile | n/a (repeats are normal)           | yes, plus insertion position   | n/a                                             |
| Shopify discounts             | search field                                               | "Browse" beside/with the field                | picker dialog                               | yes in resource picker (`multiple`)                                       | preselected through `selectionIds` | supported (`query`)            | n.d.                                            |
| Shopify collections (current) | none                                                       | "Add products"                                | dialog "Select products to include"         | yes, then "Add"                                                           | n.d.                               | n/a                            | n.d.                                            |
| Salesforce lookup             | typeahead on name                                          | "Show more results" (also "Show All Results") | Advanced Search window                      | n.d.                                                                      | n.d.                               | n.d.                           | "Create New" in advanced lookup                 |
| Payload relationship          | select **or** drawer, not both                             | clicking the field                            | list drawer                                 | no for relationship; yes for upload                                       | hidden from drawer (`id not_in`)   | n/a (no typing in drawer mode) | in the drawer; result is selected automatically |
| Contentful references         | none                                                       | "+ Add content" > "Add existing content"      | dialog/window                               | documented for cross-space references                                     | n.d.                               | n/a                            | "New content", same menu                        |
| Omeka S attachments           | none                                                       | "Add attachment"                              | right-hand drawer with filters              | opt-in "quick add" switch                                                 | same item can be re-added          | n/a                            | n.d.                                            |
| Spotify desktop               | "Find more" search                                         | "Find more" at the end of the playlist        | inline (inferred)                           | one at a time (inferred)                                                  | n.d.                               | n.d.                           | n/a                                             |
| Wanderlog                     | "Add a place" at the bottom of a place list                | separate Explore section/tab                  | separate section                            | n.d.                                                                      | n.d.                               | n.d.                           | n.d.                                            |
| Komoot                        | "+" waypoint / place search                                | map itself                                    | map                                         | one at a time                                                             | n.d.                               | n.d.                           | n.d.                                            |

## How do itinerary and playlist builders do it?

### Takeaway

The quick add sits at the end of the list and takes one item at a time; the fuller surface is a separate exploration space (map, Explore tab, global search) from which one adds to the list. No source showed an inline field that hands its query to a filtered results page.

### Cited Findings

- **[Doc] Wanderlog**: "You can add a place by tapping 'Add a place' at the bottom of a place list and just typing the list of places." Browsing is in a separate "Explore section or tab at the top of the page". Places can be ticked with checkboxes and moved together with "Move to". — [Wanderlog FAQ](https://wanderlog.com/blog/faq)
- **[Staff] Spotify**, 2025-05-09, answering a complaint that adding from within a playlist takes "way too many steps (5 vs. 2)": desktop, "go to the end of your playlist and select 'Find more'"; mobile, three dots > "Add to this playlist". — [Spotify Community](https://community.spotify.com/t5/Closed-Ideas/Adding-songs-within-a-playlist-should-be-much-easier/idi-p/6952681)
- **[Doc] Spotify**: on mobile, open the playlist and tap "Add"; recommended songs appear at the bottom of one's own playlists, based on its title and songs; items can also be added from anywhere via "Add to Playlist". — [Spotify Support](https://support.spotify.com/us/article/create-playlists/)
- **[Doc] Komoot**: searching or picking on the map offers "Include on route", which adds the waypoint and sorts it "at the best possible spot on your route"; "+" adds a waypoint manually; waypoints are reordered by dragging in the left planning menu. — [Komoot route planner help](https://www.komoot.com/help/routeplanner)
- **[3rd] Google Maps**: help extracts give More > "Add stop" or "Edit stops", up to 9 stops including the destination, drag to reorder, and a tip on searching for places along the route. Labels vary by version; page seen only as a search extract. — [Google Maps Help](https://support.google.com/maps/answer/144339?hl=en&co=GENIE.Platform%3DAndroid)
- **[Doc] YouTube**: the general playlist help describes adding from the video side (More > Save > choose playlist), not from within the playlist. — [YouTube Help](https://support.google.com/youtube/answer/57792?hl=en)
- **[3rd] YouTube Studio**: third-party guides mention an "Add videos" picker with search, URL and own-library options, but disagree on details. — [air.io guide](https://air.io/en/youtube-hacks/how-to-make-a-playlist-on-youtube-channel-best-practice-and-recommendations)
- **[3rd] Tripadvisor**: extracts say travelers save places first, then organise saves by day; details may be dated. — [Tripadvisor saves FAQ](https://www.tripadvisor.fr/pages/savesfaq.html)

### Inferences

- "Last row = add" (Wanderlog, Spotify desktop) directly supports keeping the add control as the last item of the timeline.
- The Spotify complaint is a single user's post, but it illustrates the cost of leaving the list to add several items.
- Komoot's "best spot" ordering suits geography; it is not evidence for reordering authored narrative tours automatically.

### Gaps

- Google My Maps: not researched. Tripadvisor and YouTube Studio: no current official description of adding from inside the list.
- Spotify's official help does not mention "Find more"; duplicates handling was not found.

## How do CMS and commerce admin pickers do it?

### Takeaway

This is the closest match. WordPress and Shopify (and Salesforce, for lookups) pair a small inline search with an explicit path to a fuller picker that overlays or sits beside the editor. WordPress is the best model: "Browse all" is placed under the quick results and passes on the typed text and the insertion position.

### Cited Findings

- **[Doc] WordPress**: the quick inserter lists the most used blocks with a search; users pick "or click on the 'Browse all' button", which opens "a larger window" with all blocks. Page updated 2026-12-16. — [WordPress documentation](https://wordpress.org/documentation/article/adding-a-new-block/)
- **[Code] WordPress** (block-editor 20.3.1): the quick inserter shows at most 6 block types; `onBrowseAll` opens the main inserter with `filterValue`, `insertionIndex`, `rootClientId` and `onSelect`. The button's accessible name is "Browse all. This will open the main inserter panel in the editor toolbar." — [quick-inserter.tsx](https://unpkg.com/@wordpress/block-editor@20.3.1/src/components/inserter/quick-inserter.tsx)
- **[Code] WordPress**: the main inserter initialises its search from the received filter value; after an insertion it closes only on small viewports (`maybeCloseInserter = isMobileViewport ? onClose : NOOP`). — [menu.tsx](https://unpkg.com/@wordpress/block-editor/src/components/inserter/menu.tsx)
- **[Doc] Shopify discounts**, desktop: "Use the search field or click Browse to add products or collections to the promotion." On mobile the documented control is a single "Add", followed by selection. — [Shopify Buy X get Y](https://help.shopify.com/en/manual/discounts/discount-types/buy-x-get-y)
- **[Doc] Shopify collections**, desktop: "Add products" > dialog "Select products to include" > select > "Add" > "Save". On mobile: "Choose products", select, then "Save or ✓" at each level. — [Shopify collections](https://help.shopify.com/en/manual/products/collections/manual-shopify-collection)
- **[Doc] Shopify resource picker API**: `multiple` (default false; a number sets a maximum); `selectionIds` preselects current items so they can be seen and changed; `query` prefills the visible, editable search bar; `filter.query` restricts results invisibly; `action: 'add' | 'select'` changes the title and primary button verb; cancel returns `undefined`, distinct from an empty selection. — [Shopify resource picker](https://shopify.dev/docs/api/app-home/apis/resource-picker)
- Conflict: an older (2025-04) API page reportedly says `query` is not shown in the search bar (search extract only). — [Shopify 2025-04](https://shopify.dev/docs/api/admin-extensions/2025-04/api/resource-picker)
- **[Doc] Salesforce**: suggestions update while typing and match the name field; after two or more characters, "Show more results" opens the Advanced Search window, which searches all searchable fields and can be sorted. — [Salesforce Lookup Searches](https://help.salesforce.com/s/articleView?id=sf.search_lookup_config_lex.htm&language=en_US&type=5)
- **[3rd: search extract of official page] Salesforce**: the cheat sheet uses the label "Show All Results" and says "Create New" is available in advanced lookup. — [Lookup Search Cheat Sheet](https://help.salesforce.com/s/articleView?language=en_US&id=sf.search_lookups_glossary.htm&type=5)
- **[Doc] Payload**: `admin.appearance` is `select` (default) or `drawer`; `allowCreate: false` hides creation; `isSortable` enables drag sorting with `hasMany`. — [Payload relationship docs](https://payloadcms.com/docs/fields/relationship)
- **[Code] Payload 3.89.0**: in drawer mode the field is not searchable and opens the list drawer; already selected ids are excluded with `not_in`; one pick appends the item and closes the drawer; the drawer is rendered with `enableRowSelections={false}`, so no multi-select. — [Relationship/Input.tsx](https://raw.githubusercontent.com/payloadcms/payload/v3.89.0/packages/ui/src/fields/Relationship/Input.tsx)
- **[Code] Payload 3.89.0**: creating from the list drawer selects the new document and closes both drawers; bulk select exists and is wired in the Upload field. Read in the installed package `@payloadcms/ui` (`elements/ListDrawer/DrawerContent.js`, `fields/Upload/Input.js`). — [Payload UI package](https://unpkg.com/browse/@payloadcms/ui@3.89.0/dist/)
- **[Doc] Contentful**: "+ Add content" offers "Add existing content" (dialog with a list) or "New content". — [Contentful references](https://www.contentful.com/help/references/)
- **[3rd: extract of official page] Contentful**, cross-space references: "Select the entry or entries you want to add, and click Insert entries." — [Contentful cross-space](https://www.contentful.com/help/reference-existing-content/)
- **[3rd: extract of official page] Sanity**: references have a "Create new" button and open the referenced document in a pane beside the current one; the input is an autocomplete. — [Sanity blog](https://www.sanity.io/blog/obvious-features-aren-t-obviously-made)
- **[Doc] Notion**: clicking a relation cell opens a searchable menu; linked pages show in the cell; "–" on hover removes one. No fuller surface is described. — [Notion relations](https://www.notion.com/help/relations-and-rollups)
- **[Doc] Airtable**: "+" in the cell opens the linked record picker; the "Allow linking to multiple records" setting controls how many a cell can hold. — [Airtable linked records](https://support.airtable.com/articles/3370222027-linking-records-in-airtable)

### Inferences

- Label choice: "Browse" / "Browse all" implies exploring without a query; "Show more results" implies expanding the current query. A dynamic label ("Browse all" when empty, "See all results for X" when typing) combines both. This is a synthesis; no single product read here does it.
- Best-supported placement is the footer of the quick results (WordPress; Salesforce's link also belongs to the suggestion flow) or directly with the field (Shopify). A detached row further away was not found in these products.
- Shopify shows current items as preselected, Payload hides them. For a tour author, showing them with an "already in the tour" mark explains why an item is unavailable; hiding it can look like missing content.
- Shopify's hidden vs visible query suggests a rule: contextual limits (e.g. this museum) should be stated in the UI as a removable or locked filter, while the typed text goes in the search field.

### Gaps

- No documentation found on Salesforce carrying the typed text into Advanced Search, nor on its filters or multi-select. A filter-related admin blog post returned 403.
- Whether the Shopify admin's own "Browse" keeps the typed text is not documented; the picker API merely supports it.
- Notion and Airtable help do not describe creating a new record inside the picker or marking linked items.

## How do museum tour and storytelling tools add stops or items?

### Takeaway

Museum tools mostly keep the author in the editor, with a side panel or drawer (Omeka S, Google Arts & Culture) or a plain dropdown of existing objects (Cuseum). Omeka S is the richest example: search, filters and an optional multi-select mode in one drawer.

### Cited Findings

- **[Doc] Omeka S**: "Add attachment" opens a drawer listing items, most recent first, with search and a collapsible "Filter search" (class, item set, item ID). Clicking an item shows its details, caption and media choice, then "Apply changes"; "Select item" goes back to the list. A "quick add" slider turns on checkboxes and "Add selected". The same item can be added again with other media. — [Omeka S site pages](https://omeka.org/s/docs/user-manual/sites/site_pages/)
- **[Doc] Google Arts & Culture** story editor: the right "Add content" panel opens "Your collection", favourites and third-party content; authors search and drag the asset into a component. — [Google Arts & Culture partners help](https://support.google.com/culturalinstitute/partners/answer/10460872)
- **[Doc] Cuseum**: in "Tour Stops" on the left, "Add stop"; a dropdown lists objects already created, pick one and click create. A second stop type has its own description and several attached objects. — [Cuseum tour stops](https://support.cuseum.com/en/articles/8549999-tour-stop-how-to-create-edit-and-add-objects-to-it)
- **[Doc] Guide ID**: "Add Stop", enter a title, choose a type, "Next"; stops are reordered with a drag handle. This is create-first, not pick-first. — [Guide ID](https://help.guide-id.com/adding-content-to-a-tour)
- **[3rd: extract of official page] izi.TRAVEL**: attractions are created by clicking on the map and naming them, then adding stories. — [izi.TRAVEL creating an attraction](https://izi.travel/help/production/creating-an-attraction)
- **[3rd: extract of official page] Bloomberg Connects**: items can be added to Exhibitions or Tours, and tours unfold one item at a time. — [Bloomberg Connects glossary](https://support.bloombergconnects.org/article/278-glossary)

### Inferences

- Two families: reuse of a catalogue (Omeka, Google, Cuseum) and create in place (Guide ID, izi.TRAVEL). An editor over an existing content catalogue belongs to the first, with "create new" as a secondary route.

### Gaps

- izi.TRAVEL help returned 503 and the Bloomberg glossary 404 on opening; whether izi.TRAVEL can reuse an existing attraction is unconfirmed, as are Bloomberg's picker steps.
- Smartify: not researched; no claim made.

## Do they use multi-select, and how do they return to the list and preserve unsaved work?

### Takeaway

Both models exist: batch pickers with a confirm button (Shopify, Omeka S "quick add", Contentful cross-space) and one-click add with a surface that can stay open (WordPress desktop). Pickers overlay or sit beside the editor, so there is no page change; explicit guidance on protecting unsaved work was not found.

### Cited Findings

- Shopify documents "Add" in the dialog and "Save" on the collection as two separate steps. — [Shopify collections](https://help.shopify.com/en/manual/products/collections/manual-shopify-collection)
- Shopify's API distinguishes cancel (`undefined`) from an empty selection. — [Shopify resource picker](https://shopify.dev/docs/api/app-home/apis/resource-picker)
- Omeka S makes multi-select an opt-in mode, keeping single select with details as the default. — [Omeka S site pages](https://omeka.org/s/docs/user-manual/sites/site_pages/)
- WordPress keeps the panel open on desktop for repeated inserts and closes it on small screens. — [menu.tsx](https://unpkg.com/@wordpress/block-editor/src/components/inserter/menu.tsx)
- Payload's relationship drawer closes after each pick. — [Relationship/Input.tsx](https://raw.githubusercontent.com/payloadcms/payload/v3.89.0/packages/ui/src/fields/Relationship/Input.tsx)

### Inferences

- A drawer or modal keeps the edited list mounted, so unsaved edits survive without extra work. A separate page must save a draft first and restore position, query and focus on return. This is an architectural inference.
- Suggested synthesis for a tour editor: keep the combobox as the last timeline item; put the fuller path in its dropdown footer, reachable when the field is empty too; open a wide drawer on desktop and a full-screen sheet on phones; carry over the text and the insertion position; mark items already present; let the author add several (one-click "Add" that turns into "Added", or checkboxes with "Add N stops"); keep "create new" in the no-results state and as a secondary action.
- If a full page is kept (for shareable URLs and space for filters), it should at least receive the typed query, state which tour is being edited, allow several additions and offer a clear "Back to the tour".
- On order: batch selections should be appended in the order picked, then remain draggable. No source documented the order used for batches.

### Gaps

- No source quantified (usability test, metrics) single versus multi-select, or drawer versus page.
- No product read documents a full-page picker with one pick and return; absence in this small sample does not prove it is unused.
