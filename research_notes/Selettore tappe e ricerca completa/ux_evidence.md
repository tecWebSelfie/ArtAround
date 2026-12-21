# Inline searchable picker plus a call to action to a fuller search: UX evidence

Evidence labels: **[Measured]** = user study or meta-analysis with numbers; **[Observed]** = usability-testing finding, little or no quantification published; **[Guideline]** = design-system or expert advice, no evidence shown; **[Product practice]** = what a shipped component does. Accessed December 2026.

## When does a dropdown/combobox suffice, and when is a dialog/page with filters needed?

### Takeaway

SAP is the only source found with explicit numbers for the switch: a combobox suits 13-200 options, more than 200 calls for an input plus a fuller selection dialog. That is a guideline, not measured. Attributes matter as well as count: SAP reserves its Select Dialog for a "comprehensive list that contains multiple attributes". At 26 items a searchable combobox is sufficient by itself; at "a few hundred" the fuller surface becomes the recommended route.

### Cited Findings

- **[Guideline]** SAP combo box, "When to use": "You need to select only one item in a long list of options (between 13 and 200) or your custom user input." "When not to use": "You need to select between up to 12 options. Use a select control instead"; "You need to select between more than 200 options. Use a input control with value help instead." ("Value help" = SAP's selection dialog.) It also says "On phone devices the combo box option list opens a dialog." — [OpenUI5 ComboBox source docs](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/ComboBox.js)
- **[Guideline]** SAP Select Dialog, "When to use": "You need to select one or more entries from a comprehensive list that contains multiple attributes or values." "When not to use": "You need to pick one item from a predefined set of options. Use select or combobox instead." "On phones, the select dialog takes up the whole screen." — [OpenUI5 SelectDialog source docs](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/SelectDialog.js)
- **[Guideline]** PatternFly: "Typeahead is recommended for lists with more than 10 options." A "View more" link at the bottom of the menu is for when "a select list contains more than 20 items, and the processing load may be too high to load all options at once"; it loads more options in place, so it is a performance device, not a route to a search page. — [PatternFly select guidelines](http://www.patternfly.org/components/menus/select/design-guidelines)
- **[Guideline]** NN/g: for more than 15 options, "Use a listbox and make all or most of the options initially visible", but "Don't use a listbox if it forces users to scroll excessively." Dropdowns are "subject to overstuffing and can be cumbersome to scroll through when they contain too many options." The article does not cover searchable comboboxes. — [NN/g, Listboxes vs. Dropdown Lists](https://www.nngroup.com/articles/listbox-dropdown/)
- **[Guideline]** Carbon gives no number: "Use a combo box when the user needs to select one option, but the list of options may be very long or not predefined." On the dropdown: "Do not nest dropdowns or use them to display overly complex information." — [Carbon dropdown usage](https://carbondesignsystem.com/components/dropdown/usage/)
- **[Guideline]** Polaris (v9 docs, now superseded): Autocomplete lets merchants "quickly search through and select from large collections of options" and should "Limit the number of options displayed at once" and "Not be used within a popover". — [Polaris Autocomplete README](https://unpkg.com/@shopify/polaris@9.14.0/src/components/Autocomplete/README.md)
- **[Product practice]** Shopify uses a separate modal picker for choosing products/collections ("Help users find and select products from the store catalog"), with a configurable verb: "Add" prompts merchants that they are appending to an existing list. `selectionIds` preselects items to "show what products are already in a bundle". — [Shopify Resource Picker API](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/resource-picker-api)
- **[Observed]** GOV.UK on the native select (not a combobox): "should only be used as a last resort in public-facing services because research shows that some users find selects very difficult to use". Users have "tried to type into the select", "tried to pinch zoom select options on smaller devices", "not understood that they can scroll down to see more items". — [GOV.UK Select source](https://raw.githubusercontent.com/alphagov/govuk-design-system/main/src/components/select/index.md)
- **[Guideline]** NN/g on modals: they "should be used for short, direct dialogs with the user"; not for decisions needing "complex research or consult additional sources of information (potentially blocked by the modal)". They can "cover important content and remove context". — [NN/g, Modal & Nonmodal Dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/)

### Inferences

- By the numeric guidance, the 26-item fixture sits well inside combobox territory, so the escape hatch is not needed for volume there. It becomes justified (a) near or above roughly 200 items, or (b) at any size if authors choose by attributes (difficulty, duration, artwork) that the inline text filter cannot query.
- Four attributes per row (thumbnail, artwork, duration, difficulty) match SAP's "multiple attributes" condition for a fuller surface more than its "predefined set of options" condition.
- Page versus dialog: full-screen on phones is well supported (SAP). On desktop, filters plus paging plus comparison strain NN/g's "short, direct" modal advice, but a dialog preserves the timeline context. The sources do not settle this. A page must restore editor state, insertion point and scroll position on return.

### Gaps

- SAP's own guideline site returned HTTP 403, so SAP wording comes from its official OpenUI5 source docs. Search-result summaries of the SAP site agreed on the 200 figure and mentioned a value help dialog for more than 1000 items, not verified.
- No controlled study found that tests an item-count threshold. All thresholds are conventions, and they conflict in where search starts (PatternFly above 10, SAP from 13).
- No pertinent Material, Atlassian or Salesforce (SLDS) numeric threshold was located; Material and Atlassian were not examined in depth.

## "View all results" / "Advanced search" links in autocomplete dropdowns: placement, wording, query carry-over

### Takeaway

The pattern is well established in enterprise products (SAP, Microsoft, Salesforce ecosystem) and in Shopify's storefront guidance. The convention is an action at the end or footer of the suggestions list, worded around the outcome ("Show All Items", "View all results", "Search for [query]"), carrying the typed text into the fuller surface. I found no A/B test of placement or wording.

### Cited Findings

- **[Guideline]** Shopify: "Display a link in the list of product suggestions to indicate that there might be more results on the search results page. For example, the link could include the text 'Search for [your query]' ... or 'View all results.'" Also: "The searched query should be also repeated on the search results page." — [Shopify predictive search UX guidelines](https://shopify.dev/docs/storefronts/themes/navigation-search/search/predictive-search-ux)
- **[Product practice]** SAP's Input with tabular suggestions shows, by default, a button "at the end of the suggestion table" that triggers the value help; the code places it in the popup footer. — [OpenUI5 Input source](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/Input.js). Its label is "Show All Items". — [OpenUI5 message bundle](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/messagebundle.properties)
- **[Product practice]** SAP deliberately preserves the typed text when that button is pressed: "we need to keep it in this case as the fireValueHelpRequest will need to pass this information." — [OpenUI5 Input source](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/Input.js)
- **[Product practice]** Fluent UI v8 pickers have a "search for more" button with text "indicating to the user that they can search for more results", shown only when `moreSuggestionsAvailable` is set. A footer renderer applies when the list "has more items than resultsMaximumNumber" and another when it has fewer. — [Fluent Suggestions types](https://cdn.jsdelivr.net/npm/@fluentui/react@8.125.5/src/components/pickers/Suggestions/Suggestions.types.ts). The callback receives the current filter text: `onGetMoreResults?: (filter: string, selectedItems?: T[])`. — [Fluent BasePicker types](https://cdn.jsdelivr.net/npm/@fluentui/react@8.125.5/src/components/pickers/BasePicker.types.ts)
- **[Product practice]** Certinia, a Salesforce add-on, opens its advanced lookup "with the searched string populated in the Search field". The fuller view adds predefined columns and typically up to 50 records, against five in the regular lookup. — [Certinia Advanced Lookup](https://help.certinia.com/main/2024.1/Content/PSA/Features/GettingStarted/UsingAdvancedLookup.htm)
- **[Product practice]** Shopify's current details-page template puts "Browse templates" as a secondary button in the section header, next to the section rather than inside a dropdown; the section also has a "Search templates" field, which sits in the table's filters slot. — [Shopify details template](https://shopify.dev/docs/api/app-home/latest/patterns/templates/details.md). So a permanently visible "Browse ..." button beside a section is also current practice.
- **[Product practice]** Shopify's picker accepts a visible initial `query`, but the docs say that "for most use cases" to use `filter.query`, "which doesn't show the query in the UI". — [Shopify Resource Picker API](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/resource-picker-api)
- **[Observed]** Baymard: suggestions become a problem past "around 10 items on desktop (and fewer on mobile — around 8)"; "a target of 4–8 will work for most mobile users"; "Scrollbars in autocomplete should be avoided". This is e-commerce site search (query suggestions), August 2022, not form pickers. — [Baymard autocomplete](https://baymard.com/research-articles/autocomplete-design)
- **[Guideline, normative]** Accessibility: in ARIA 1.2 a `listbox` contains children "whose role is option or elements whose role is group which in turn contains children whose role is option". — [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/). A combobox popup may be a listbox, grid, tree or dialog; in a dialog popup "DOM focus moves into the dialog". — [APG combobox pattern source](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/combobox/combobox-pattern.html)

### Inferences

- **Placement**: fixed footer of the open list (outside the scrolling options), visible with an empty query, with results and with no results. The no-results state is where it earns most, provided the fuller search can return more (looser matching, more fields, wider scope); otherwise it sends people to a second empty page.
- **Labelling**: "Advanced search" describes a tool; the attested labels name the outcome. Suitable pattern: "Browse all contents" (Italian: "Sfoglia tutti i contenuti") when empty, and "Search '[query]' in all contents" / "See all N results for '[query]'" once text is typed. If the inline list already shows everything, "View all results" is misleading, and a label naming the added value is more honest ("Browse with filters", "Sfoglia con filtri").
- **Carry over** the typed query into the fuller search field, visible and editable. Three independent products do this or pass the text along.
- **Accessibility**: a footer button or link should not be a child of the `listbox` unless it is an `option`. With DOM focus kept in the input, a footer outside the option list is skipped by arrow keys, so it must be reachable by Tab without the popup closing first, or be modelled as a last option. This needs a keyboard and screen-reader test.
- Hiding the only route inside a closed dropdown lowers its discoverability. The two attested placements are popup footer and persistent secondary button by the section.

### Gaps

- No measured comparison of placement (footer, top, outside) or wording was found.
- Salesforce's native "Show more results" / advanced-search behaviour could not be confirmed from official docs; a 2017 Salesforce admin post surfaced in search said Lightning had no "Show all results" view, and may be outdated.
- Baymard's detailed guidance is mostly paywalled; its free article says nothing about "view all" links.

## Redundancy, choice overload, recognition versus recall, known-item versus exploratory search

### Takeaway

There is good evidence that people want different tools for looking up one known thing and for browsing by attributes, which supports two surfaces only if they do different jobs. Two visible entrances to nearly the same list is the case NN/g warns about. Choice-overload research does not support a fixed item limit.

### Cited Findings

**Known-item versus browsing**

- **[Measured]** Closest study to this context: 32 art history students, about 35,000 museum images, faceted interface versus keyword search (within-subject). For a simple single-facet lookup ("Find images of roses") preference was split: 15 keyword, 16 faceted. For attribute-based tasks it was not: 30 to 2 ("all works from a certain time period") and 29 to 1 ("pictures by 2 artists in the same media"). Overall preference 29 to 2; "more likely to result in dead-ends" 28 keyword to 3 faceted. — [Yee et al., CHI 2003](https://flamenco.berkeley.edu/papers/flamenco-chi03.pdf)
- **[Measured]** Same study: the faceted interface was not faster (12 min 6 s vs 9 min 30 s on one task, partly because the prototype was slow); participants were more confident they had found all relevant images. More than half remarked on the opening page, saying it was "well-organized" and gave them "ideas about what to search for"; result counts per category drew unsolicited praise from 9 users. — [Yee et al., CHI 2003](https://flamenco.berkeley.edu/papers/flamenco-chi03.pdf)
- **[Measured, small]** NN/g: rich suggestions (images, products) in e-commerce search were used "only 7 times out of 60 instances where they were encountered", for both specific and open-ended tasks (August 2022). — [NN/g enriched suggestions](https://www.nngroup.com/articles/enriched-site-search-suggestions/)
- **[Observed]** NN/g: "it was rare for participants in our study to select a specific item from the rich suggestions. Instead, most users preferred to see the full list of results, so they could browse and compare." It concedes such links "can be a good shortcut for those who know what they were looking for". On small devices it advises "just offer simple text search suggestions". — [NN/g site search suggestions](https://www.nngroup.com/articles/site-search-suggestions/)

**Recognition versus recall**

- **[Guideline]** "Search does require users to generate query terms from scratch"; after that, users can rely on recognition in the results. "A menu system is the most classic example of a recognition-based user interface". — [NN/g recognition and recall](https://www.nngroup.com/articles/recognition-and-recall/)

**Redundancy**

- **[Observed]** NN/g's answer on duplicate links on one page is "generally no": "Each additional link increases the interaction cost"; users may click both and find they lead to the same place. Exceptions include different user groups expecting links in different places (keep copies far apart), and mobile. Qualitative, no sample sizes; about identical links on web pages. — [NN/g duplicate links](https://www.nngroup.com/articles/duplicate-links/)

**Choice overload**

- **[Measured]** Meta-analysis of 63 conditions from 50 experiments (N = 5,036): mean effect "virtually zero but considerable variance between studies". — [Scheibehenne et al. 2010](https://abcwest.cogs.indiana.edu/pmwiki/pdf/scheibehenne.options.2010.pdf); disputed by a later meta-analysis (99 observations, N = 7,202) finding a significant effect once four moderators are included: choice set complexity, decision task difficulty, preference uncertainty, decision goal — [Chernev et al. 2015](https://www.kellogg.northwestern.edu/faculty/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual)
- **[Measured]** With prior preferences or expertise and no time pressure, the mean effect was D = 0.04 (N = 56). — [Scheibehenne et al. reply 2011](https://abcwest.cogs.indiana.edu/pmwiki/pdf/scheibehenne.reply.2011.pdf) (choice-overload figures were taken from abstracts/search extracts, not full-text reading)
- **[Observed]** Baymard reports that too many autocomplete suggestions "was observed to cause choice paralysis in users", without numbers. — [Baymard autocomplete](https://baymard.com/research-articles/autocomplete-design)

### Inferences

- **Keep a fuller surface, but as one route.** The combobox serves "I know the content I want"; the fuller surface serves "what do I have that is easy and under 5 minutes?". A separate "Browse contents" row directly next to the combobox reads as a second "add" entry point; moving it into the picker as a subordinate action gives one entry with escalation. The cost is lower discoverability while the list is closed.
- **What the fuller surface must add to not feel redundant** (synthesis, not a quoted checklist):
  1. filtering by attributes the inline search lacks (difficulty, length, artwork, author/type), ideally with result counts per option;
  2. larger thumbnails and more text for comparing;
  3. marking contents already in the tour (compare Shopify's `selectionIds`);
  4. adding several stops in one visit, the clearest functional gain over a one-at-a-time combobox and the clearest gap in a flow that returns after a single pick;
  5. the typed query carried over, and return to the same insertion point with the new stop evident.
     With only title search and one pick per visit over 26 items, it would be largely redundant.
- Authors who know their museum's contents are closer to the "expertise" condition, where overload is weakest. The better argument for limiting the inline list is scanning and scrolling effort, especially on phones, not choice overload.
- The NN/g and Baymard search findings are from shoppers; transfer to a repeat-use authoring tool is plausible, not proven.
- Do not over-transfer Yee et al.: 35,000 images is orders of magnitude larger than 26-300 items, the study is from 2003 and its users were researching images. It supports the split by task type, not the need at small scale.

### Gaps

- No study found of a combobox with versus without a "browse all" action, nor of redundancy between an inline picker and a full picker in an authoring tool.
- No evidence found at collection sizes of 25-300 items specifically. A cheap local check: ask a few authors to do one known-item task and one attribute task, and see which route they take.

## Overall decision support (synthesis)

### Takeaway

Yes to the call to action, as a secondary footer action of the picker replacing the separate row, provided the destination does more than the inline list. Confidence: high that the pattern is established and that query text should carry over; moderate on footer placement; low on exact wording and on any benefit at about 26 items.

### Cited Findings

- See the sections above; no additional sources.

### Inferences

- Counter-argument: at 26 items the simplest design is the combobox alone. The action pays off through attribute filtering and multi-add, or as collections approach SAP's 200 figure.
- Alternative: put compact filters (difficulty, length) in the picker itself, removing the need for a second surface at small sizes; the risk is an overloaded popup on phones (Carbon warns against "overly complex information" in dropdowns).

### Gaps

- Which attributes authors really select by is unknown and determines whether the fuller surface is worth it.
