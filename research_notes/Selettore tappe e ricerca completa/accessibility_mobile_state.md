# Accessibility, mobile and state preservation for a combobox that also offers page actions

Read 2026-12-21. Labels: **[normative]** = W3C Recommendation text; **[advice]** = APG, vendor docs or UX research; **[code]** = read in this repository or its installed packages (Next 16.4.6, Mantine 9.6.3), not run in a browser.

## Where may "Browse all contents" and "Write a new content" live?

### Takeaway

Ordinary links beside or below the field are the safest place, and the editor already has them there. If a way out is also wanted in the dropdown, the workable form with Mantine is a real `Combobox.Option` that acts as one whole action. A link in `Combobox.Footer` works with a pointer but, as the picker is built today, cannot be reached by keyboard.

### Cited Findings

**Specification and patterns**

- [normative] The combobox popup MUST have role `listbox`, `tree`, `grid` or `dialog`; `aria-controls` MUST refer to it; a role other than listbox needs the matching `aria-haspopup` — [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/)
- [normative] `option` is "a selectable item in a listbox" and must be contained in, or owned by, a listbox (or a group within one) — [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/). So a non-option link does not belong inside the listbox element.
- [advice] Listbox "does not support interacting with elements inside of an option" and "does not provide an accessible way to present a list of interactive elements, such as links, buttons, or checkboxes"; APG points to the grid pattern. An option's name is one flat string read in a single burst, so long names hurt — [APG Listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)
- [advice] In the APG combobox, the popup and its descendants are excluded from the page Tab sequence; for listbox/grid/tree, focus stays in the input with `aria-activedescendant` — [APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [advice] With a dialog popup, DOM focus moves into the dialog; it follows the modal dialog keyboard pattern, and closing returns focus to the combobox — [APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [normative] Relevant WCAG 2.2 criteria — [WCAG 2.2](https://www.w3.org/TR/WCAG22/):
  - 2.1.1 Keyboard (A): the footer action must be operable by keyboard.
  - 2.4.3 Focus Order (A): order must preserve meaning and operability.
  - 2.4.11 Focus Not Obscured (AA): a focused control must not be entirely hidden by author content.
  - 2.5.8 Target Size (AA): at least 24 by 24 CSS px, with exceptions.
  - 3.2.2 On Input (A): changing a setting must not change context unless the user was told beforehand.
  - 4.1.2 Name, Role, Value (A).

**How libraries do it**

| Library            | Approach                                                                                                                                                                                                            | Source                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React Aria         | Documents an action option: `onAction` on a `ComboBoxItem` renders `Create "query"` in the list. List items may also take `href`; links in a ListBox are not selectable by default and only navigate                | [ComboBox](https://react-aria.adobe.com/ComboBox), [ListBox](https://react-aria.adobe.com/ListBox)                                                                 |
| Ariakit            | "Combobox with links": each whole `ComboboxItem` is rendered as an `<a>`, operable by keyboard and mouse                                                                                                            | [Example](https://ariakit.org/examples/combobox-links)                                                                                                             |
| MUI                | "Creatable" pattern: an extra generated option in the list                                                                                                                                                          | [Autocomplete](https://mui.com/material-ui/react-autocomplete/)                                                                                                    |
| Primer SelectPanel | Footer may hold a link or button, but the popup is a `role="dialog"` that takes focus; users Tab from the filter to the footer controls; footer controls need a visible focus style; must work at 320 by 256 CSS px | [Accessibility](https://primer.style/product/components/select-panel/accessibility), [Guidelines](https://primer.style/product/components/select-panel/guidelines) |
| Mantine            | Has Header/Footer slots around the options                                                                                                                                                                          | [Combobox](https://mantine.dev/core/combobox)                                                                                                                      |

**Mantine as installed [code]**

- `Combobox.Footer` is a plain `Box` that only prevents default on mousedown (so a click does not blur the input). It has no role and no keyboard handling — `node_modules/@mantine/core/esm/components/Combobox/ComboboxFooter/ComboboxFooter.mjs`; [docs](https://mantine.dev/core/combobox)
- Arrow keys only collect `[data-combobox-option]` inside the listbox id; the dropdown is `role="presentation"`, portalled by default; `aria-haspopup` is hard-coded to `listbox` — `use-combobox.mjs`, `ComboboxDropdown.mjs`, `use-combobox-target-props.mjs`; [docs](https://mantine.dev/core/combobox)
- Enter on the active option calls `.click()` on it, which fires `onOptionSubmit(value)` — same files.
- `StopPicker.tsx` closes the dropdown on the input's `onBlur` — `/home/user/ArtAround/src/features/editing/components/StopPicker.tsx`
- `TourStopsEditor.tsx` (about lines 287-303) already shows two link rows directly below the timeline: "Browse contents" and "Write a new content" — `/home/user/ArtAround/src/features/tours/components/TourStopsEditor.tsx`

### Inferences

- **Footer link in the current picker fails keyboard use.** Arrows skip it; Tab leaves the input, whose blur closes the dropdown, and the portal puts the footer late in DOM order. A screen reader user in the input would not hear of it either. It is acceptable only as a pointer shortcut duplicating a reachable control outside. Not tested in a browser.
- **Options compared:**
  - _Links below the field_: native link semantics (open in new tab, link announcement), always visible, no ARIA risk. Weakness: may be far from the field or behind the open dropdown.
  - _Action as last option_: reachable by arrows and Enter, announced as an option rather than a link, loses "open in new tab". It must be a single whole-row target, worded as an action ("Search all contents for “monet”"), set apart visually, and never auto-highlighted, so Enter after typing cannot leave the form by accident. The clear label also addresses 3.2.2.
  - _Dialog popup or drawer with search, list and footer_: correct if the panel needs several controls, but it is no longer Mantine's stock combobox semantics; use a Mantine Modal/Drawer containing the search instead.
- **Suggested default:** keep the links below; add one action option at the end, and also in the empty state (where today only "No contents available" appears). Put it inside `ComboboxOptions` but, if it must stay visible, outside the scrolled part (sticky at the bottom) while remaining a DOM descendant of the listbox.
- In `onOptionSubmit`, branch on a reserved value before `onPick`, then `router.push`. If "Browse" carries the typed query, users do not retype it. WCAG 3.3.7 Redundant Entry (A) covers information _required_ again in the same process, so this is mainly good practice rather than a clear conformance duty.
- At most one or two actions in the list; "Write a new content" is most useful with zero matches.

### Gaps

- No controlled screen reader test found of "action options" (NVDA, JAWS, VoiceOver, TalkBack). React Aria shipping the pattern is evidence of practice, not of a WCAG ruling.
- W3C text neither endorses nor forbids an `option` that navigates. "Selectable item" is a semantic stretch.
- No relevant Adrian Roselli article on this exact pattern was located.
- Downshift documentation read showed no footer or link guidance.

## What are the mobile constraints?

### Takeaway

The keyboard takes about half the phone screen and by default does not resize page layout, so a long inline dropdown is partly hidden. Keep the inline list short, avoid nested scrolling, and send exhaustive searching to a full-screen or full-page surface.

### Cited Findings

- [advice] The touch keyboard takes almost 50% of the screen during mobile autocomplete — [Baymard mobile autocomplete](https://baymard.com/mcommerce-usability/benchmark/mobile-page-types/search-autocomplete)
- [advice] In one example, 15 suggestions were shown, 4 visible and the rest behind the keyboard; too many suggestions caused choice paralysis, starting around 10 items on desktop and fewer on mobile — [Baymard autocomplete](https://baymard.com/blog/autocomplete-design)
- [advice] Baymard advises against scrollbars inside autocomplete: inline scroll areas cause accidental clicks, scroll hijacking and hidden content. The article classes this observation as desktop-specific, though possibly relevant on mobile — [Baymard autocomplete](https://baymard.com/blog/autocomplete-design)
- By default the keyboard resizes only the visual viewport and not page layout; `interactive-widget=resizes-content` makes layout adapt — [MDN viewport](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport)
- Chrome on Android adopted that default in version 108, matching Safari and Chrome on iOS — [Chrome for Developers](https://developer.chrome.com/blog/viewport-resize-behavior)
- Support for `interactive-widget`: Chrome for Android and Firefox for Android current versions; Safari on iOS only from 27.3 — [Can I use](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget). The WebKit implementation bug is RESOLVED FIXED — [WebKit 259770](https://bugs.webkit.org/show_bug.cgi?id=259770). A search summary based on older caniuse data said iOS had no support; the page fetched directly is newer.
- `window.visualViewport` reports the area actually visible when the on-screen keyboard shrinks it — [MDN VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)
- Mantine offers `floatingHeight="viewport"` plus the CSS variable `--combobox-floating-options-max-height` to bound the options; this disables flipping — [Mantine Combobox](https://mantine.dev/core/combobox)
- [normative] WCAG 1.4.10 Reflow (AA): no loss of content or function, without two-dimensional scrolling, at 320 CSS px width for vertical content — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [advice] Full-screen sheets and overlays look like pages, so users press Back to leave them; support Back to dismiss — [NN/g bottom sheets](https://www.nngroup.com/articles/bottom-sheet/)

### Inferences

- Show roughly 4 to 6 rows inline on phones and rank the best matches first. `StopPicker` today renders **all** candidates with no cap or max height [code]; an action at the end of that list would be very far down. Capping the list makes the "see all" action both necessary and reachable.
- State the count if capped ("Search all 84 contents"), so the cap is not mistaken for the full collection.
- Do not depend on `interactive-widget` alone, since older iOS ignores it. Setting it affects every page. Scrolling the field towards the top on focus plus a short list is simpler.
- `floatingHeight="viewport"` should not be assumed to account for the keyboard on iOS; test on a real phone.
- The link rows below the field may be covered by the dropdown or keyboard while typing. This is the strongest reason to repeat "Browse" as an option in the list.

### Gaps

- Baymard's detailed mobile guidelines are paywalled.
- The Apple HIG page did not yield readable text, and the Material page read contained no clear rule on full-screen search.

## Leaving the form for a page, or opening a modal, drawer or intercepting route?

### Takeaway

Leaving for a full page is legitimate for a complex search, but only if every way back, including browser Back, restores the draft. In the code, browser Back appears to lose the text draft, not just the cover. The most robust small fix is to restore the draft on any return and store the File in IndexedDB; keeping the form mounted under an overlay is smoother but costs more and does not survive reload.

### Cited Findings

**User evidence [advice]**

- Users expect Back to return to what they _perceived_ as the previous page; a view that looks sufficiently different is perceived as a new page even if it is not. 59% of benchmarked e-commerce sites broke at least one of four such expectations, and 37% failed for overlays (2020) — [Baymard Back button](https://baymard.com/blog/back-button-expectations)
- Common overlay problems: wrong dismissal method, lost work, and confusing stacked overlays. Accidental outside taps can discard selections. NN/g advises letting Back act as undo — [NN/g accidental dismissal](https://www.nngroup.com/articles/accidental-overlay-dismissal/)
- Modals interrupt, make people forget what they were doing, and hide content they may need — [NN/g modal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/)

**Current code [code]**

- `TourForm.tsx` saves `form.values` to sessionStorage and says the cover File is deliberately outside it — `/home/user/ArtAround/src/features/tours/components/TourForm.tsx`, line 144.
- It restores only when the URL has `?draft=1` (line 272); that parameter is added only by `backToTourHref()` — `/home/user/ArtAround/src/features/tours/lib/tour-picker.ts`. A separate effect (lines 295-301) writes the current form values to the same key on mount.
- The e2e spec covers returning via the page's Cancel, and its comment says the earlier `router.back()` version "lost these edits"; no test for browser Back from the picker was found there — `/home/user/ArtAround/tests/e2e/back-navigation.e2e.spec.ts`
- `cacheComponents` is not set in `next.config.ts`. The repository already uses `@modal` slots in museum navigation and a `useCloseOnBack` hook for the share dialog.

**Next.js**

- Intercepting plus parallel routes give a modal a shareable URL, close it on Back and reopen it on Forward. Refresh or direct opening renders the full page instead, with no interception — [Intercepting Routes](https://nextjs.org/docs/app/api-reference/file-conventions/intercepting-routes)
- On soft navigation the other slots keep their active subpage even if it does not match the URL. After a hard load Next cannot recover them and renders `default.js`, or 404 without it — [Parallel Routes](https://nextjs.org/docs/app/api-reference/file-conventions/parallel-routes)
- Layouts keep state on navigation — [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages)
- With `cacheComponents: true`, Next hides the previous route with React `<Activity>` rather than unmounting it, preserving React and DOM state. Up to 3 routes are kept; older ones are evicted — [Preserving UI state](https://nextjs.org/docs/app/guides/preserving-ui-state)
- Hidden Activity content keeps state and DOM, but its Effects are destroyed and later recreated — [React Activity](https://react.dev/reference/react/Activity)

**File in IndexedDB**

- `File` and `Blob` are structured-cloneable types — [MDN structured clone](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm); IndexedDB is meant for data "including files/blobs" — [MDN IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- Safari 17.x failed to store Blob/File in private browsing (seen on iOS 17.2.1 and 17.3); RESOLVED FIXED in February 2024, the reporter saw it fixed in the 17.4 beta — [WebKit 268037](https://bugs.webkit.org/show_bug.cgi?id=268037)
- Writes can fail with `QuotaExceededError`; since Safari 17 a browser origin's quota is up to 60% of disk — [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)
- Safari deletes script-writable storage, including IndexedDB and SessionStorage, after 7 days without interaction with the site — [WebKit tracking prevention](https://webkit.org/tracking-prevention/)

### Inferences

- **Likely existing bug:** on browser or phone Back from the picker, the editor remounts without `?draft=1`, skips the restore, then overwrites the stored draft with the initial values. This would lose all typed text. Reproduce with a regression spec before relying on it.
- **Would interception keep the chosen File?** Yes, in principle: if the picker renders in a parallel `@modal` slot while the editor stays in `children`, `TourForm` is not unmounted and its React state (including the File) survives. Conditions and limits:
  - The slot and interceptor must sit in a layout shared by the editor routes and matched by the search route. The search page and the editor are under different segments (`/search/contents`, `/tour/...`), so this needs new route files and a `default` for the slot.
  - Picking must hand the id back in place (context or callback, then `router.back()`), not push `?draft=1&add=`.
  - Reload, tab discard, opening in a new tab, or any full-page navigation loses the File; the hard-loaded search URL shows the full page. The sessionStorage path is still needed as fallback.
  - The interceptor may match every link to `/search/contents` made from below that layout, so check others.
- **Local state modal/drawer** (no route) also keeps the form mounted and is much simpler, with `useCloseOnBack` for Back. It has no URL of its own and duplicates or reuses the search UI inside an overlay. Full-screen on phones, large modal on desktop.
- **`cacheComponents`** would preserve the form almost for free on Back, but is an application-wide rendering change and evicts beyond 3 routes. A push to the editor with different query parameters should not be assumed to reuse the hidden instance. Not proportionate to this feature.
- **Alternatives ranked by effort and robustness:**

| Option                                         | Text                    | Cover File | Back                  | Reload                                    | Effort       |
| ---------------------------------------------- | ----------------------- | ---------- | --------------------- | ----------------------------------------- | ------------ |
| Current full page                              | only via in-page return | lost       | likely loses draft    | needs `?draft=1`                          | none         |
| Full page + always-restore + File in IndexedDB | kept                    | kept       | works                 | works                                     | small-medium |
| Drawer/modal in the form                       | kept                    | kept       | with `useCloseOnBack` | text recoverable, File lost unless stored | medium       |
| Intercepted route                              | kept                    | kept       | built in              | full page; File lost unless stored        | medium-high  |

- **Recommended for a small project:** keep the full search page, fix the return, and store the File in IndexedDB. Details:
  1. Before leaving, mark the history entry, e.g. `history.replaceState` to `?draft=1` (or a "left for picker" flag in sessionStorage), so Back also restores. Never let the save effect run before the restore decision.
  2. Store `{ file, savedAt }` under the same draft key. Write on selection, not at click time, since the write is asynchronous. Keep the "remove cover" choice as well as "new file".
  3. On return read it, rebuild the preview URL, clear on save or Cancel, and purge old entries.
  4. Catch failures: show "Cover not kept, choose it again" near the field instead of losing it silently.
  5. A `beforeunload` prompt is no substitute: it does not run for in-app client navigations.
- **Focus on return:** after picking, move focus to the new stop or the "Add a stop" field and announce "Added: title" in a polite live region; after cancelling, return to the control used. This is advice extending the dialog pattern's focus return, not a WCAG rule for page navigation. WCAG 2.4.3 governs order only.
- **Label the exit honestly:** links should say they leave and that the draft is kept, once that is true for every path.

### Gaps

- No study found that directly compares "leave for a picker page" with "picker in a modal" for forms.
- None of the code inferences (footer Tab behaviour, browser Back loss, File survival with interception) was run in a browser.
- No recent primary compatibility table was found for File in IndexedDB on iOS beyond the bugs cited. Old advice to store an ArrayBuffer instead appeared in a search summary only and could not be confirmed on the current web.dev page.
