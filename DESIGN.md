---
name: ArtAround
description: An approachable Mantine visitor interface with small playful discovery accents, over a separate neutral staff editor layer.
colors:
  navigation-blue: '#0077d1'
  navigation-blue-hover: '#0065bd'
  tour-purple: '#6d2ea3'
  tour-grape: '#632895'
  tour-orange-deep: '#b44200'
  tour-orange: '#e77f3e'
  content-teal: '#12b886'
  grape: '#be4bdb'
  easy-green: '#40c057'
  medium-yellow: '#fab005'
  hard-red: '#c92a2a'
  paid-orange: '#fd7e14'
  marker-red: '#fa5252'
  exit-red: '#ff8787'
  assistant-ember: '#FF8A2A'
  voice-aura: '#1FD5F9'
  feedback-correct: '#2f9e44'
  feedback-wrong: '#e03131'
  chart-highlight: '#ff922b'
  chart-muted: '#ced4da'
  accessibility-blue: '#228be6'
  brand-blue: '#1c7ed6'
  brand-violet: '#7048e8'
  start-action-tint: '#ddecfd'
  start-action-ink: '#0065bd'
  chip-border: '#ced4da'
  surface-light: '#ffffff'
  surface-subtle: '#f8f9fa'
  surface-dark: '#242424'
  control-dark: '#2e2e2e'
  border-dark: '#424242'
  text-dark-scheme: '#c9c9c9'
  editor-background: 'oklch(1 0 0)'
  editor-foreground: 'oklch(0.145 0 0)'
  editor-primary: 'oklch(0.205 0 0)'
  editor-border: 'oklch(0.922 0 0)'
typography:
  display:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'
    fontSize: 'clamp(2.25rem, 1.6rem + 2.8vw, 3.5rem)'
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: '-0.01em'
  headline:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'
    fontSize: '2.125rem'
    fontWeight: 700
    lineHeight: 1.3
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'
    fontSize: '1.375rem'
    fontWeight: 700
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'
    fontSize: '1rem'
    lineHeight: 1.55
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'
    fontSize: '0.875rem'
rounded:
  xs: '0.125rem'
  sm: '0.25rem'
  md: '0.5rem'
  lg: '1rem'
  xl: '2rem'
  editor-base: '0.625rem'
spacing:
  xs: '0.625rem'
  sm: '0.75rem'
  md: '1rem'
  lg: '1.25rem'
  xl: '2rem'
components:
  button-primary:
    backgroundColor: '{colors.navigation-blue}'
    textColor: '{colors.surface-light}'
    rounded: '{rounded.sm}'
    height: '2.25rem'
    padding: '0 1.125rem'
  button-primary-hover:
    backgroundColor: '{colors.navigation-blue-hover}'
  button-default:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.sm}'
    height: '2.25rem'
    padding: '0 1.125rem'
  card-result:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.md}'
    padding: '0.75rem'
  search:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.xl}'
    height: '3.125rem'
    padding: '0 1rem'
  start-block-filled:
    backgroundColor: '{colors.navigation-blue}'
    textColor: '{colors.surface-light}'
    rounded: '{rounded.lg}'
    padding: '12px 16px'
  start-block-filled-hover:
    backgroundColor: '{colors.navigation-blue-hover}'
  start-block-light:
    backgroundColor: '{colors.start-action-tint}'
    textColor: '{colors.start-action-ink}'
    rounded: '{rounded.lg}'
    padding: '12px 16px'
  join-code-field:
    backgroundColor: '{colors.surface-light}'
    rounded: '{rounded.md}'
    height: '2.625rem'
    padding: '0 12px 0 42px'
  button-unlock:
    backgroundColor: '{colors.paid-orange}'
    textColor: '{colors.surface-light}'
    rounded: '{rounded.sm}'
    height: '2.25rem'
    padding: '0 1.125rem'
  badge-locked:
    textColor: '{colors.paid-orange}'
    rounded: '{rounded.xl}'
  map-tool-icon:
    backgroundColor: '{colors.surface-light}'
    rounded: '{rounded.sm}'
    size: '44px'
  staff-row:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.md}'
    padding: '0.75rem'
  tab-active:
    textColor: '{colors.navigation-blue}'
  floating-toolbar:
    backgroundColor: '{colors.surface-light}'
    rounded: '{rounded.md}'
    padding: '0.375rem'
  directions-strip:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.md}'
  assistant-button:
    rounded: '{rounded.xl}'
    size: '52px'
  command-pill:
    textColor: '{colors.navigation-blue}'
    rounded: '{rounded.xl}'
    height: '1.625rem'
  gps-pad:
    backgroundColor: '{colors.surface-light}'
    rounded: '{rounded.md}'
    padding: '6px'
  reading-pill:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.xl}'
    height: '1.625rem'
  reading-pill-active:
    backgroundColor: '{colors.navigation-blue}'
    textColor: '{colors.surface-light}'
  language-badge:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.xl}'
    size: '36px'
  museum-picker:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.xl}'
    height: '36px'
    padding: '1px 10px 1px 8px'
  group-pill:
    textColor: '{colors.navigation-blue}'
    rounded: '{rounded.xl}'
    height: '1.625rem'
  room-code:
    textColor: '{colors.editor-foreground}'
    typography: 'monospace 40px/1 700, letter-spacing 0.12em'
  answer-option:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    rounded: '{rounded.md}'
    height: '3.5rem'
    padding: '0.75rem 1.625rem'
  answer-option-correct:
    textColor: '{colors.feedback-correct}'
    rounded: '{rounded.md}'
  answer-option-wrong:
    textColor: '{colors.feedback-wrong}'
    rounded: '{rounded.md}'
  footer-action:
    backgroundColor: '{colors.navigation-blue}'
    textColor: '{colors.surface-light}'
    rounded: '{rounded.sm}'
    height: '2.625rem'
    width: '100%'
  site-header:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    height: '56px'
    width: '100%'
  navigation-panel:
    backgroundColor: '{colors.surface-light}'
    textColor: '{colors.editor-foreground}'
    width: 'clamp(26.25rem, 34vw, 30rem)'
---

# Design System: ArtAround

<!-- Prototype-derived visual guidance confirmed with the user. This records the intended feel and the muscle memory of the incumbent code, not a claim that every detail is polished, accessible, or finished. Where the code is mid-refactor, the description is deliberately provisional.  2026-11-04 merge (requirements 18-33): src/components/mantine/{ContentAudioButton,DurationBadge,ObjectDetailsModal}.tsx, src/components/editing/{VisibilityInput,WikidataInput}.tsx, editing/forms/{ContentFields,ObjectMetadataForm,TourForm}.tsx, src/components/group/GroupRequests.tsx, GroupBadgePanel.tsx, content/[id]/ContentDetails.tsx (credits line, Private badge), tour/[id]/TourPage.tsx (Private badge), subject/[id]/page.tsx, expansion/{ContentExpansion,ContentVersion}.tsx; tokens unchanged; extract found no pattern used 3+ times and no hard-coded color, px value or inline style; verified through stories (no new rendered screenshots: visual tests need approval). 2026-11-05 merge (logistics, subject contents): museum/[id]/navigation/{LogisticNotes,TourNavigation}.tsx, tour/[id]/TourPage.tsx, editing/forms/{TourForm,ContentForm}.tsx, editing/ObjectPicker.tsx (NamePicker, SubjectPicker), subject/[id]/page.tsx; tokens unchanged; extract found nothing to move (the Signpost note appears in two different shapes: a tappable header row and a timeline line); rendered at Pixel 7 size through Playwright screenshots. 2026-11-10 merge (UI/UX overhaul, branch ccr-05ce6c3f): src/theme.ts (DEFAULT_PRIMARY, lightVariantText, cssVariablesResolver, TOUR_GRADIENT), globals.css badge floor, AppMantineProvider (dialog close labels), LabeledPagination, ContentGlance, TourNavigation header, StepModal cover, NavigationModal kinds, ObjectDetailsModal facts, MuseumPage info, opening hours (src/lib/opening-hours.ts), page titles and main landmarks; extract moved the dialog close label and the reading-time count into shared code (AppMantineProvider, readingMinutes) and found no other pattern used 3+ times with one intent. 2026-11-11 refresh (navigator home rework, branch db-populate): NavigatorPage/NavigatorSearch (display title with the brand pun, attached search shadow, StartAction button bars, group join as the secondary way), ArtAroundGlobalSearch (states, one violet edge), LanguageSwitcher/MuseumSwitch (round code badge and label-over-value museum pill, chosen in live mode), tabs top row wordmark, theme.ts (readable dimmed and placeholder in both schemes), globals.css (Lightning CSS light-dark variables), AppMantineProvider/MantineColorSchemeScript (auto scheme), duration.ts (localized units); frontmatter gained display, brand-blue/violet, start-card-action, language-badge, museum-picker; rendered at 375x812 and 1280x800 in light and dark. 2026-11-12 merge (navigator ways in, chosen in live mode, commit 9c254a3): NavigatorPage (StartBlock: two primary-hue blocks on one row replace the QR/disc cards, StartAction, StartVisual and the fit-screen size containment; the group form right under them in one `lg` stack), JoinGroupForm (open code-like field with the group icon inside, hint as the Mantine description under the field, Join light until the code fits and filled once it does, never disabled), NavigationStartPage/GroupRoomPage (each page sets the form's width, 24rem); frontmatter swapped start-card-action for start-block-filled/-light and join-code-field; rendered at 360x640, 375x667, 482x788 and 1280x720. 2026-11-13 merge (tour deck, chosen in live mode): ToursCarousel(.module.css) frameless deck, plum scrim cards with gradient foot, go button, See all pill, light pager; the deck's tour gradient is blended in OKLCH (oklch(0.45 0.18 305) to oklch(0.70 0.15 50)); then the app-wide tour gradient moved to shared --tour-* tokens (globals.css), TOUR_GRADIENT and bg-tour. 2026-11-12 merge (discover rails): DiscoverRail/DiscoverSections/RotatingRail/MuseumsRail (navigator home rails), CoverCard (shared by ContentsCarousel, ObjectsCarousel and the rails), tabs layout first-screen tokens (--tabs-top-row, --tabs-bottom, --tabs-first-screen), placeholder-image (encoded parentheses); tokens unchanged; rendered at 360x640, 375x667, 482x788 and 1280x720 in light and dark. -->

## Overview

**Creative North Star: "The Adaptable Museum Companion"**

ArtAround should feel familiar and approachable to casual museum visitors as well as staff. Mantine is the main design system: recognizable controls, clear labels, system typography, neutral surfaces, and straightforward task flows provide the foundation. The existing UI is the main suggestion for the product's feel, but remains a prototype rather than a finished specification.

The system is best described as **one product over four namespaces**. They coexist in the same runtime and dress very different jobs:

1. **Visitor Mantine UI** — the visitor-facing interface. `src/theme.ts` is an empty `createTheme({})`, so the palette is Mantine's stock tokens plus Tailwind utilities; this layer is the brand authority for the visitor experience.
2. **shadcn / editor token layer** — Tailwind v4 `@theme inline` plus `:root` / `.dark` OKLCH variables (background, foreground, primary, border). Neutral by design; it is not Mantine's palette and should not be mistaken for it.
3. **Pascal editor and viewer** — the staff map editor and museum viewer, styled largely by `@pascal-app/*` module CSS and Tailwind `dark:` variants. Task-dense, dark-neutral, functionally layered.
4. **Assistance layer** — the voice assistant's look. Its shipped identity is the **assistant button** (`AssistantButton`, `src/components/assistant/`): a round microphone button in the tour-navigation bar whose rings show the open mic. It replaced the ember crystal ball (2026-11-17): visitors could not tell its states apart. The older LiveKit `agents-ui` shader visualizers (cyan aura) remain in the code, but no screen renders them any more: only their session provider is still mounted in the frontend layout. Either way this namespace has exactly one sanctioned expression per screen (see Components → Assistant button), not a global motif.

Playfulness belongs in small key components. Existing examples include the tour deck (its gradient foot lines, page dot and the light under the stack), the animated search border (the navigator home's one moving accent), the brand name's gradient in the home title, and selected discovery accents. These establish permission for selective expression; they do not require every page or control to animate or become decorative. Future refinement can improve consistency, spacing, accessibility, and responsive behavior while keeping this approachable character.

**Key Characteristics:**

- Familiar and approachable Mantine controls as the visitor-facing foundation.
- Neutral light and dark surfaces with clear task hierarchy.
- Four coexisting style namespaces that must not be blended.
- Small playful exceptions in museum discovery, scoped and few.
- Functional depth for overlays and floating controls.
- Generated help that wears the museum's own voice: buttons and forms, never a chat.
- Prototype-informed direction with room for refinement.

**The Two-Namespace Rule.** Mantine color tokens and the editor's OKLCH tokens are distinct sources of truth in the incumbent code. Treat them as separate namespaces rather than one blended palette; do not "harmonize" one into the other as a side effect of a local change.

**The Scoped Playfulness Rule.** Decorative motion and gradient belong to named discovery components. If a playful treatment is being added to an ordinary form, list, or navigation element, it is out of scope by default. The Plan my visit interests field is one approved exception: its optional dictation affordance carries the assistant ember halo, scoped to that field alone.

## Colors

The palette is Mantine's stock control palette plus Tailwind gradient stops, with a separate neutral OKLCH layer for the editor. It is deliberately plain at rest: color carries identity on discovery cards, badges, and a few controls rather than across whole surfaces.

### Primary

- **Navigation blue** (`navigation-blue`, `DEFAULT_PRIMARY` shade 6 in `src/theme.ts`): the common-action color and the moving active-tab underline (`border-b-(--mantine-primary-color-filled)` on the `FloatingIndicator`). Its hover step is blue.7. Links use the darker blue.8 step with a hover underline. In code it is the theme color `museum` (`src/theme.ts`, the primary color): by default `DEFAULT_PRIMARY`, Mantine's blue (`#228be6`) run through the same `museumPalette` as a museum's color, so shade 6 is `#0077d1` at 4.6:1 on white (stock blue.6 was 3.6:1, below AA); the scale is frozen in code and a test checks it still matches `museumPalette('#228be6')`; the locked museum's palette in museum mode (The Museum Primary Rule). Write `museum`/`museum.8` or no color for this role; `blue` stays only where blue has its own meaning.
- **Navigation blue hover** (`navigation-blue-hover`, `DEFAULT_PRIMARY` shade 7): the pressed/hover partner of the above. It is not the only navigation color — the bottom navigator entry is green and marketplace entry is red.

### Secondary

- **Tour purple / tour orange** (`tour-purple`, `tour-orange`; strong pair `tour-grape`, `tour-orange-deep`): the tour identity, defined once as CSS tokens in `globals.css` and blended in OKLCH wherever our CSS draws it (`linear-gradient(in oklch …)`), so the middle passes through magenta instead of a muddy brown; Mantine's `variant="gradient"` draws `TOUR_GRADIENT` in sRGB, whose ends are close enough in lightness to stay clean. The map's "Start Tour" label uses `TOUR_TEXT_GRADIENT` (strong pair on light, a light pair on dark). The decorative pair `--tour-from` → `--tour-to` (`oklch(0.45 0.18 305)` → `oklch(0.70 0.15 50)`) carries no text: the tour deck's foot lines, active page dot and the light under the stack, and quiz progress bars (`bg-tour`). The strong pair `--tour-strong-from` → `--tour-strong-to` (`oklch(0.42 0.17 305)` → `oklch(0.53 0.16 42)`) sits behind white labels at 5.6:1 or more and is what `TOUR_GRADIENT` uses. Never as a large flat panel: the old purple-to-orange frame read as cheap.
- **Grape** (`grape`, Mantine grape.6): the tour de-emphasis/control accent. The tour deck no longer uses it (its cards carry a gradient foot line, its chevrons are neutral). It also marks the staff side: the profile's "Your museums" link is a grape `light` button, apart from the visitor-facing green Navigator and red Marketplace.
- **Paid orange** (`paid-orange`, Mantine orange.6): the color of acquisition and of locked content. It appears on the "Unlock for €…" button, the tour's "Edit/Customize tour" action, the `Lock` price badge on locked tour contents, and the orange `Alert` that replaces the body of a paid content the viewer isn't entitled to. It always comes with a `Lock`, `ShoppingBag` or `Pencil` icon and a label.
- **Content teal** (`content-teal`, Mantine teal.6): the content identity. Content outlines use Tailwind `border-teal-600` (`border-2`), and content headings use a Mantine `teal → cyan` gradient. Preserve the distinction when tracing styles; do not silently substitute one value for another.
- **Assistant ember** (`assistant-ember`): from the user-supplied ember reference, it now lives only on the Plan my visit interests field, whose ember halo and compact dictation pill are its optional voice affordance. Do not generalize it to other buttons, badges, or borders; the navigation assistant uses the primary color (see Assistant button).
- **Voice aura** (`voice-aura`): the default accent of the legacy `agents-ui` shader visualizer (`#1FD5F9`), which no screen renders any more. It is evidence of that older layer, not a palette commitment. New assistance UI follows the assistant button.

### Tertiary: museum markers

A small semantic set that comes from one source: `SERVICE_META` / `EXIT_ENTRANCE_META` in `src/lib/pascal/museum-plugin/markers.ts`. Each marker kind carries an icon, a Mantine color name for badges, avatars and action icons, and a matching hex for three.js materials. The visitor's service buttons, the museum page's service avatars, the staff services toolbar and panel, and the 3D map pins all read this table, so a service looks the same in 2D and in 3D.

- **Toilets / entrance:** blue (Mantine blue.6, `Toilet`, `LogIn`). Fixed: markers never follow the museum color (The Single Marker Table Rule).
- **Food:** easy green (`Utensils`).
- **Info point:** paid orange (`Info`). It shares the hue with acquisition, and only the icon tells them apart, which is why the icon is mandatory.
- **Shop:** marker red (`marker-red`, red.6, `ShoppingBag`).
- **Exit:** exit red (`exit-red`, red.4, `LogOut`). It is a lighter red than the shop, so the two stay distinguishable on the map.

**The Single Marker Table Rule.** Never pick a marker color locally. Add or change a marker kind in `markers.ts` so that the 2D chrome and the 3D material stay in sync.

### Feedback and data

- **Answer right / answer wrong** (`feedback-correct`, Mantine green.8; `feedback-wrong`, Mantine red.8): the quiz's verdict text and the `light` tint of a graded answer option. Always paired with a ✓ / ✗ icon and a word ("Right answer", "Your answer"), per The Triplet Rule. These are darker steps than the difficulty green/red so small labels keep contrast on their light tints.
- **Your bar / everyone else** (`chart-highlight`, Mantine orange.5; `chart-muted`, Mantine gray.4): the score-distribution chart on quiz results. Orange is the warm half of the tour identity, so "you" reads as part of the tour; every other band stays quiet gray. Per-question rates use a neutral `gray.6` `Progress`, not a hue.

- **Light surface / subtle surface** (`surface-light`, `surface-subtle`): white and Mantine gray.0. Objects use relatively plain image-led presentation so the museum image or object can lead. The tour-navigation bars, the GPS pad and the settings popover are plain white Mantine surfaces too, so the map stays the loudest thing on screen.
- **Dark surface / dark control / dark border / dark-scheme text**: the rendered Mantine dark theme uses the corresponding frontmatter values. Prefer Mantine's semantic variables over hardcoded light surfaces so scheme switching keeps working.
- **Editor neutral tokens** (`editor-background`, `editor-foreground`, `editor-primary`, `editor-border`): the OKLCH values recorded above drive the global `--background`, `--foreground`, `--primary`, and `--border` in light mode; `.dark` supplies their alternates. Editor primary is neutral and is not Mantine navigation blue.
- **Dimmed text**: supporting copy uses Mantine's `dimmed` token (e.g. catalog hints, input descriptions). In light it is gray.7, not Mantine's gray.6 (3.3:1 on white, below AA): `cssVariablesResolver` in `src/theme.ts`, passed to the app's and Storybook's MantineProvider; the navigator's "Or" divider label uses gray.7.
- **Placeholder text**: input hints that carry real information (the search's examples, the group code example), so `cssVariablesResolver` raises Mantine's placeholder (gray.5, 2.1:1 on a white field; dark.3, about 2.5:1 on a dark one) to a mix of gray.6/gray.7 in light and dark.2/dark.1 in dark, about 4.7:1 in both. It stays lighter than typed text.
- **Light-variant text** (`lightVariantText`, `src/theme.ts`): the text of every `variant="light"` control and badge (`--mantine-color-<color>-light-color`) is the first of shades 6–9 that reaches 4.5:1 on that palette's shade 1, else shade 9 darkened until it does. The `cssVariablesResolver` sets it for every palette, museum palettes included, so a light yellow or teal badge stays readable.

### Named Rules

**The Follow-the-System Rule.** The app is light or dark as the visitor's system says (`defaultColorScheme="auto"` in `AppMantineProvider` and `MantineColorSchemeScript`, set before the first paint). Tailwind's `dark:` follows the same `data-mantine-color-scheme` attribute (the `.dark` class stays for the Pascal editor). Text colored with a fixed dark shade (`c="green.8"`, `museum.8`, primary .8) is written `light-dark(<color>.8, <color>.4)` so it keeps AA on the dark page. A primary-colored foreground drawn with the filled step (the search dropdown's links, the museum switch's landmark, the group icon, the active-tab underline, the scanner frame, custom focus rings) is written `light-dark(<filled>, primary-4)`: the filled step is chosen for white labels on filled buttons and reads at 1.5:1 on the dark page (the default blue at ~3:1 on a dark card), while the .4 step stays above 5:1 on page and card alike. Every focus ring in dark takes primary-4: one `globals.css` rule (`[data-mantine-color-scheme='dark'] :focus-visible`, components layer, above Mantine's own ring) covers all Mantine controls; the custom rings in `.module.css` files keep their `light-dark()` (the module compiler lowers it scheme-aware), while the skip link — a plain rule in `globals.css`, whose build drops `light-dark()`'s dark branch — carries an explicit attribute override, like `--tour-text-*`. The base theme carries `autoContrast`, so a filled label is white only where white wins — light fills like the marketplace's red search button and the unlock orange take a dark label in every mode, matching what museum mode (`museumTheme`) already rendered. `light-dark()` works in Mantine props (inline styles) and in Tailwind classes alike: Lightning CSS lowers the Tailwind ones to `--lightningcss-light/dark` variables, which `globals.css` sets from Mantine's attribute. In dark the theme lifts `dimmed` and the placeholder to dark.2/dark.1 mixes (about 4.8:1 and 4.6:1 on a card). The 3D map scene keeps its own light stage.

**The Highlight-One Rule.** A chart colors exactly one series or bar: the visitor's own. Everything else is `chart-muted`. If nothing belongs to the viewer, the chart is single-hue.

**The Museum Primary Rule.** In museum mode (the museum switch, or a printed QR with `?museum=`) the navigation blue becomes the museum's color, and only it: buttons, links, active tab, selection, focus ring, the museum switch. Tour gradient, content teal, paid orange, difficulty, quiz feedback, markers, the destructive red and the accessibility blue (`accessibility-blue`, `ACCESSIBILITY_COLOR` in `src/theme.ts`: the museum's accessibility badge and feature checks, the tour's step-free badge, the map's wheelchair-route toggle) never change. The director picks one `brandColor`; `src/lib/museum-palette.ts` derives the 10 shades with Leonardo: a brand color with ≥ 4.5:1 on white is used as is for shade 6, a lighter one is darkened within its family until it reaches it; shade 9 stays ≥ 4.5:1 on shades 1–2. Saturated red and orange are refused (they already mean "delete" and "paid"); tour grape, content teal and Navigator green only warn. The scale is computed once per save and rendered on the server (`museumTheme` → `MantineProvider`), so there is no flash of blue. QR codes stay black on white.

**The Triplet Rule.** Difficulty and status are never carried by color alone. The incumbent renders label + icon + color together (`Leaf`/green, `Gauge`/yellow, `Flame`/red.9). Keep all three when restyling.

## Typography

**Headline and body font:** Mantine's system sans-serif stack, recorded in frontmatter. No distinct branded display font is established. The separate Tailwind heading alias resolves to the same `--font-sans`, so it does not establish another typeface.

**Character:** familiar, readable, and practical. Typography should support museum content and quick decisions without requiring visitors to learn an editorial hierarchy unique to the app.

### Hierarchy

- **Headline:** Mantine h1, 2.125rem, weight 700, line-height 1.3, on every page's subject.
- **Display headline:** the navigator home's h1 only: the brand pun "Everything's ArtAround" ("everything's around"), fluid `clamp(2.25rem, 1.6rem + 2.8vw, 3.5rem)`, weight 700 (the system sans, as everywhere), line-height 1.1, tracking -0.01em. Puns don't translate, so it sits over a dimmed one-line promise (who makes the tours, in your language and at your pace), hidden on screens under 700px tall so the ways in stay on the first screen. The home's bold move is this scale, not effects.
- **Section heading:** Mantine h2, 1.625rem.
- **Title:** Mantine h3, 1.375rem; observed in object details.
- **Compact heading:** Mantine h5, 1rem; used in the tour-navigation header.
- **Body:** 1rem with default line-height 1.55; supporting text commonly uses 0.875rem, and compact footer labels 0.75rem.
- **Label:** 0.875rem. Badge casing follows the component treatment rather than becoming a global uppercase rule.
- **Badge floor:** `xs` and `sm` badges render at 11px (`--badge-fz-xs/sm: 0.6875rem`, `globals.css`, in `@layer components` so a component's own size still wins); Mantine's 9–10px uppercase badge text was below a readable size on a phone held at arm's length.

These are inherited Mantine values, not a new custom scale. The prototype does not establish a universal reading-column width. Text blocks lean on Mantine's `textWrap="balance"` and `lineClamp` rather than a fixed measure, with two exceptions that matter from `md`, where a column can otherwise run the full width: a content's body keeps a `68ch` measure, and the museum's Info tab stops at `75ch`.

- **Counters and scores:** progress counters ("Question 3 of 5"), the result score and numbered review items use tabular numerals (`font-variant-numeric: tabular-nums`) so digits do not jitter as they change. The result score is the one oversized number (36px, weight 800, with a dimmed 20px "/total").

**The One-Outline Rule.** Every page has exactly one `h1` (the page's subject: the tour, the work, the museum, the person, the search kind), and its sections are `h2` (visually `h4`-sized where they are compact: `EditableSection` titles, carousel sections, "Tours that stop here"); cards inside a section are `h3`. A dialog's title is its own `h2` (`headingOrder` on `ObjectDetailsModal` and `ContentDetailsModalContent`: `1` when the same body is a page, `2` in a modal). Visual size is set with `size`, never by picking a lower level.

### Named Rules

**The tour gradient** is one set of tokens: the `--tour-*` custom properties in `globals.css`, `TOUR_GRADIENT` in `src/theme.ts` (the strong pair, for Mantine `variant="gradient"` tour marks) and the `bg-tour` utility (the decorative pair). Don't re-declare the colours inline.

**The Gradient-Span Rule.** A gradient is applied to a fragment of text (a single word or short label) with `inherit` sizing, never to a paragraph. The navigator hero colors exactly one word this way, the app's name. Its stops are theme tokens per scheme, `light-dark(blue.7, blue.4)` → `light-dark(violet.7, violet.4)`, each above the 3:1 large text needs.

## Layout

Stack and Group compose most visitor interfaces. Below `md` the app shell reserves a 64px footer and an auto-height header, and the tabbed area's footer holds a bottom navigation group with icon-plus-label entries; the language switcher and museum switch sit in a right-aligned row above the page. From `md` (62em) both give way to the sticky site header (see Desktop, below). Pages inside `AppShellMain` get the footer's room from the shell; the tab pages don't render there, so the tabs layout reserves it itself (the footer offset plus the safe-area inset and an `md` gap) and their last row is never under the bar.

Use the Mantine spacing vocabulary in frontmatter. Compact editor CSS also uses 0.375rem, 0.5rem, and 0.75rem gaps or padding; these are local layout measurements rather than additions to Mantine's named scale.

Content and object carousels show 60% slide width at base, 33.3333% at `sm`, and 25% at `md`, with `sm` slide gaps. The inherited breakpoints are `xs: 36em`, `sm: 48em`, `md: 62em`, `lg: 75em`, and `xl: 88em`.

Layouts are fluid, never tuned to one screen: no offsets measured on a phone (`100dvh - 565px`); flex and grid share the space, with fluid units, container queries and `clamp()` between design limits. Responsive styles are Tailwind utilities on Mantine's breakpoints and tokens, through the variants in `globals.css`: `from-sm` (48em), `from-md` and `below-md` (62em), and `fit-screen` (below `md`, portrait, at least `xs` tall). Tailwind's own `sm`/`md` (40rem/48rem) stay as they are because the Pascal editor uses them; app code doesn't. Mantine stays the API for components, static props and `hiddenFrom`/`visibleFrom`; a Mantine responsive prop is kept only where the Tailwind equivalent would fight the design system (`Text`'s `fz`, paired with Mantine's line height) or turn convoluted (a long arbitrary `calc()`).

**Navigator home on phones** puts the three ways in on the first screen: the search, the two start blocks and the group form sit above the tab bar at common phone sizes (measured at 360×640, 375×667 and 482×788). The tabs layout declares that screen as `--tabs-first-screen` (the viewport minus the top row's `--tabs-top-row`, 3rem, and the tab bar's room, `--tabs-bottom`); the home's first block is at least that tall, and the space above the title (`fit-screen`, a flexible spacer up to 10dvh) is the one thing that gives way on a short screen. Below it the discover rails (Components → Cards → Discover rails) make the page scroll, so they never size the first screen. Nothing is clipped or size-contained: a screen too short for all of it scrolls, and the blocks keep their text rather than shrink. The blocks and the form are one stack with an `lg` gap (20px): wider than the blocks' own `xs` gap, so the form reads as a tier of its own, closer than the "Or" rule, so the three read as one group. **From `md`** the home flows under the site header with 6dvh above the title, and blocks and form share the search's 45rem measure; at 1280×720 the form still sits on the first screen.

**Tour navigation** is a full-viewport composition under the shared shell: an `rounded-b-xl` header holds the title row (title, position line and the leave link, see Components → Navigation → Tour header) over the tour's measured timeline (Components → Tour progress); the main area is `100dvh` with `overflow-hidden` and holds the map; the footer is the **navigation dock** (Components → Navigation dock): the voice, the walk (the directions strip and the way forward) and find. Route states (finding a route, no route, tour complete, no position yet) are states of the directions strip, not separate footer messages. Controls that must float above the canvas live in one layer with `pointer-events: none` (`z-30`, above the map's DOM labels and below the shell's bars), and each interactive child opts back in with `pointer-events: auto` — a pattern worth preserving, since it keeps the map draggable underneath.

Inside that overlay, measured header and footer heights bound the available control space. The map's own tools stand top left, under the floating site logo, as a column: the 3D/2D switch, the route framing (only once the visitor has a position) and guidance settings. A shrinking, vertically scrollable column holds the nearby-work notices; the simulated-GPS joystick (developer builds) takes its own row on the start edge; the voice strip (see Assistant button) has a centred row of its own above the bottom row. The bottom row holds only the services column (bottom left); everything the visitor follows while walking is in the dock. Contextual desktop panels clear both measured bars, including a footer enlarged by text.

**The Navigation Reach Rule.** Navigation action targets are at least 44px; compact labels may keep their type scale while the hit area grows. Button labels wrap and their height grows with enlarged text. Bound secondary controls between the measured bars and let their column scroll; keep the essential command dock outside that scrolling column.

The museum map supports floating task controls. The staff creation toolbar is positioned at top 4.5rem and left 0.75rem, and the museum services toolbar mirrors it at top 4.5rem and right 0.75rem. Both are vertical, have bounded height (`calc(100% - 10rem)` on the services side) and scroll vertically. The object catalog and services panel keep a scrollable body (services rows cap at 60vh) and wrap their actions.

Below `md`, every tab page (navigator, marketplace) opens with one right-aligned row above its content holding the Artaround wordmark and the **language badge and museum picker** (see Components → Museum switch). From `md` that row is hidden and the switch sits at the trailing edge of the site header, on every browsing page rather than only the tabs. In museum mode the whole app is scoped to that museum, so the switch is the visible reminder of the lock.

**Plan my visit** is one centered column below the desktop breakpoint: BackToNavigator is a subtle return link, then the page heading and intro, the visitor's interests field as the visual hero, compact visit constraints, the existing "More about your visit" disclosure, and the full-width planning action, in that order. From the desktop breakpoint the same content spreads into two columns inside a 66rem container: the interests field keeps the wide left column to itself, and the visit's frame — time control, global-mode museum picker, step-free route checkbox, the disclosure and the planning action — follows in a right rail divided by a hairline, with the intro capped at a readable measure. The autosizing Interests textarea grows from five rows and keeps its character count and compact dictation pill inside the lower edge; example chips insert at the caret and never submit. The user-approved assistant-ember halo is visible around this field at rest and becomes more active on focus or recording; its optional dictation pill stays compact while recording, showing stop, voice bars and elapsed time rather than expanding across the field. The family group, missing-age recovery, API errors, planning wait, history/sessionStorage behavior, and tour preview remain unchanged.

Detail pages for museums, objects, contents and tours stack read-only sections. When the viewer may edit, owner actions appear inline as a compact row of `size="xs"` `light` link buttons (map, tour, new content), with `subtle` used for lower-priority staff management. Editing never moves to a separate admin chrome; it happens where the content is read. These measurements describe current layouts; they should be refined when content, touch use, or viewport constraints expose defects.

**Tour page** (`/[lng]/tour/[id]`) is a `Container size="sm"` column in `AppShellMain`: the `lg`-radius cover (`DetailCover`, see below; without a tour picture, the first stop's picture stands in before the gradient fallback), the `h1`-sized title with the share (and owner delete) icons at its trailing edge, a blue.8 `Landmark` link to the museum and a dimmed "By {author}", the dimmed description, then **at-a-glance badges** (`lg`, `light`, each icon + words: blue `Clock` "About 35 min", gray `MapPin` "N stops", gray `Footprints` distance, blue `Accessibility` "Step-free route", grape `ListChecks` "Ends with a quiz", yellow `Star` rating with its count). "The stops" (`h4`-sized) carries the total reading time on its trailing edge and the reading profile beneath it: one `light` difficulty badge per level present, "2 · Easy". The stops are a `Timeline` with numbered 28px bullets; each stop is one link row (56px `md`-radius picture: the content's image, else its object's thumbnail, else a light teal `BookOpen` tile) with the title over `xs` difficulty, duration and locked-price badges. A tour with a quiz ends on a `ListChecks` item. Unit figures go through `Intl.NumberFormat` (`unit: minute | meter`), and every figure comes from `summarizeTour` (`src/lib/tour-summary.ts`): a figure the data can't support is left out, never estimated. The actions sit right after the at-a-glance badges, before "Before you go" and the stops, so the purchase or start path never hides under logistics. Below `md` they live in the footer: an unowned paid tour offers its paid-orange "Unlock for €…" action, while a free or already-readable tour pairs the light-orange Edit/Customize action with the tour-gradient "Start tour". An editor may start their own tour even with locked stops; everyone else must be able to read all paid stops before Start is shown.

**Detail covers** (`DetailCover`, `src/components/mantine/DetailCover.tsx`) open the object, content, tour and museum pages (and the object modals): the picture full column width at `clamp(160px, 32dvh, 360px)`, `lg` radius, `cover` fit. Capped so that on a phone the title, the at-a-glance facts and the start of the text still land above the fold. Without a picture the shared placeholder stands in, decorative: `KIND_FALLBACK` (`src/components/mantine/kind-fallback.ts`, see Placeholder image), a neutral surface with the dimmed `ImageOff` mark (a content's own first image, else its object's thumbnail, comes first). The cover is also the way into the pictures and the model, see Media card under Components. The **content page** follows the tour page's Thumb-Reach footer: "Find it on the map" (blue.8, full width) or, while locked, the paid-orange unlock, so its main action never sits below a long text; the section's Edit opens one inline form for metadata and the rich-text body (TipTap, loaded on demand), with Delete after it in the section header.

**Detail pages cap their width.** From `md` the museum, object, content, tour and profile pages share a 1140px content width (a Mantine `Container` widened with `maw={{ md: 1140 }}`, or a centered `Stack` of `maw` 1204 with `xl` side padding) and split into two panes (see Desktop).

**Focused task pages** (the end-of-tour quiz and its results) leave the map layout entirely: a single `Container size="xs"` reading column (540px, `md` side padding) inside `AppShellMain`, so the shell reserves room for the fixed 64px `AppShellFooter`. The footer carries exactly one full-width forward action ("Next question", "See your results", "Back to the navigator"); secondary actions stay in the column. The quiz, its results and the host's group quiz board keep that footer at every width: they are step flows, and the forward action stays in the same place from question to question. The quiz adds a sticky in-column header (back icon, tour title, "Question n of N", progress bar) on the body background; it sticks at `var(--site-header-height, 0px)`, so from `md` it sits under the site header. Sections on the results page are separated by `xl` stack gaps and titled with compact `h4`-sized headings; review items are a divided list, not cards.

**Auth screens** (`/[lng]/login`, `/[lng]/signup`) reuse the Plan my visit column exactly (`Container size="xs"`, `py="xl"`, `Stack gap="lg"`): an `h1` with a dimmed one-line intro, the fields, one full-width primary action. They sit outside the tabs group, so there is no bottom navigation (below `md` `BackToNavigator` opens the column, as on Plan my visit), and no card or shadow around the form (The Functional-First Rule). Signed-in visitors never see them; they are redirected to their profile.

**Checkout landing pages** (`/[lng]/checkout/success`, `/cancel`) are focused task pages (below): the outcome as an `h1` with a dimmed explanation in the `xs` column, and the way back ("Back to the tour" / "Back to the navigator", or "Sign in" when signed out) full-width in the footer below `md`. From `md` the footer is hidden and the same full-width `md` action sits right under the message (`xl` above it).

The bottom navigation exists only below `md`. At 390px it holds three entries (Navigator, Marketplace, account); museum staff reach their museums from their profile, not from here. Each button uses `px={4}` and the group a 4px gap, so "Marketplace" fits whole; only a long account name truncates. The language switcher moved to the top row (a compact `xs` filled pill `Select` with a `Languages` icon and an `aria-label`, beside the museum switch; each option leads with its code as a light gray `sm` `Badge`, "EN", "FR", before the native name) because it squeezed the tab labels. Any new tab entry must still fit at 390px.

**Page titles and landmarks.** Every page names itself in the browser tab through `generateMetadata` (`%s · Artaround`, the template in the frontend layout; `APP_NAME` in `src/lib/app-name.ts`), from the same cached read the page uses (React `cache`), never a second query. The layout keeps `#main-content` a `div` (the skip link's target); each page renders its own main landmark, `AppShellMain` or its root `Container component="main"`, because `AppShellMain` is always a `<main>` and two would nest.

### Desktop (from `md`, 62em)

Desktop is an adaptation of the same world, not a second skin: no new color, type, radius or motion. Every desktop rule is gated at Mantine `md` through `visibleFrom`/`hiddenFrom`, the Tailwind `from-md:` variant (or the older inline `min-[62em]:`), `useMatches`, or a `min-width: 62em` query (`$mantine-breakpoint-md` in CSS), so the phone layout below it is untouched.

- **Site header** (`SiteHeader`, `src/components/navigation/`): one sticky 56px bar on every browsing page (tabs, museum, object, content, tour, search, profile, plan, auth, quiz, checkout, room). It renders nothing on immersive surfaces that own the viewport: tour and free map navigation (`/museum/[id]/navigation…`, except a tour's start page, which has no map), the QR scanner, and the map editor. While it is on the page, `globals.css` publishes `--site-header-height: 56px` through `:root:has(#site-header)` (0px otherwise). Two derived tokens sit beside it: `--site-pane-top` (header plus `md`, where a sticky pane sticks) and `--site-pane-height` (the viewport left under it, with an `md` margin below); sticky panes use those, in-page sticky headers `var(--site-header-height, 0px)`. Its contents are in Components → Navigation.
- **Navigator home:** the page is a centered column of at most 1120px with `xl` padding, the hero and search inside a 720px measure. The two primary ways in (scan a QR, plan a visit) are the same two start blocks as on phones, halves of one row in the search's 720px measure under the "Or" rule, and the group form follows them in the same measure, `lg` below. The discover rails take the full 1120px column, four cards per view, `xl` below the form.
- **Two-pane detail pages** (Mantine `Grid`, gap 48px or `xl`, stacking to full-width columns below `md`):
  - **Museum:** the `DetailCover` 5/12 beside identity and actions 7/12 (title, city, badges, "Explore the map", owner shortcuts, short description), so the tabs reach the first viewport. Below, the contents tab puts the tour deck (5/12) beside the objects row (7/12); the Info tab stops at `75ch`.
  - **Object:** the `DetailCover` (photo, lightbox, 3D toggle) alone in a sticky 5/12 pane (`top` `--site-pane-top`), its `height` `min(var(--site-pane-height), 640px)`, beside the details 7/12; the inline cover is hidden from `md` (`coverHiddenFrom`).
  - **Content:** the object page's layout in the same 1140px container: the `DetailCover` alone in a sticky 5/12 pane (`--site-pane-top`, `min(var(--site-pane-height), 640px)` tall), beside the text and then `ContentDetails` 7/12. The 7/12 column is about the text's 68ch measure, so the article fills it instead of leaving a third of a single 960px column empty, and the work stays in view while it is read about. One cover, not two: the page sets `--detail-cover-height` on the pane from `md`, which `DetailCover` prefers to its phone height. Each `ContentDetails` section heading leads with a dimmed 20px lucide icon of its kind (the global search's: `Images`, `Library`, `Amphora`, `UserRound`, `Route`, `BookOpen`), as the museum info blocks do, so the sections read apart while scrolling. The way forward sits under the text at most 22rem wide, and the footer is hidden.
  - **Tour:** a sticky 5/12 summary pane (`--site-pane-top`, at most `--site-pane-height` tall; `DetailCover`, title, author, description, at-a-glance badges, and the action pair inline; it scrolls on its own when taller than the viewport) beside "The stops" timeline 7/12.
  - **Profile:** the profile column 4/12 (identity with "Sign out" at its top-right, badges, bio; not sticky, so a long bio never outgrows the viewport) beside the tabs 8/12.
  - **Subject** (artist, movement, event; `SubjectLayout`, chosen among six variants): the object page's layout in 1140px: the picture alone in a sticky 5/12 pane (`--site-pane-top`, `min(var(--site-pane-height), 640px)` tall; `SubjectPicture`: the Commons image, else the kind's dimmed icon, `UserRound`/`Palette`/`CalendarDays`, on `default-hover`) with a dimmed `xs` "Picture: Wikimedia Commons" credit under it, beside 7/12: kind badge, h1 with Share at its trailing edge, description, Wikidata link (in view on landing, which a name at the foot of a tall portrait wouldn't be), then "Contents about it" and "Works in the collection". Below `md` the picture is a full-bleed cover (62svh, 320–560px) with Back and the language switcher as dark translucent pills (`bg-black/50`, blur) and the kind badge (`white`) and the name (h1, at most three lines, Share beside it) in white over a strong bottom scrim (`black/90` → transparent over the lower 3/5, plus a soft text shadow); the description, Wikidata link and credit follow under it after an `xl` gap, so a long description never covers the picture. Without a picture, no scrim and body-colored text. Both lists are compact rows (48px thumbnail, title, dimmed line, chevron), so nothing below competes with the picture: "Contents about it" lists the contents about the subject, then those about its works ("About {work}"), each with its first picture, else its work's photo, else the content-teal icon; empty, a teal `BookOpen` light `ThemeIcon` beside "No contents yet" and a dimmed line. Writing one is a `subtle` `compact-sm` link for signed-in visitors only, never a call to action for someone just visiting.
  - **Tour start:** the composition fills the viewport under the header and centers title, cover, actions and join form as one block (`gap` 40px).
- **Search pages** (tours, objects, contents) sit in `Container size="lg"` with the incumbent side padding below `md`. Their head (`SearchHeading`) reads top to bottom: the back button, the `h1` naming the kind, a dimmed live count ("12 results"), then each URL scope (`?at=` a museum, `?author=`, `?subject=`; `src/lib/search-scope.ts`) as a removable `light` `compact-sm` round chip with a leading kind icon and a trailing X ("At Brera ×"), each a link to the same search without that scope. Nothing matching under a filter or scope adds a `subtle` "Clear all filters".
- **QR scanner:** always its own page (`/[lng]/scan`, `?from=` the map to return to), never over the map: the camera beside the map's controls and directions was confusing. The full-screen scanner is framed from `md` as a centered 4:3 window (at most 960px wide and the viewport's height, `lg` radius, `shadow-sm`, `xl` margin); `contain: layout paint` makes the frame the containing block of the scanner's fixed layers.
- **Navigation bar** (`NavigationProgressBar`, `src/components/navigation/NavigationProgressBar.tsx`; timing in `src/lib/navigation-progress.ts`): the one indicator for a page change that waits on the server, a Mantine `NavigationProgress` 3px tall at the top edge of the viewport, the only place present on every surface (phones have no fixed header; the site header and the tab bar both leave immersive views). Primary colour, so the museum's in museum mode; on dark the `primary-4` shade. It appears only after 200ms (prefetched or cached pages never flash it), stays at least 350ms once shown, creeps without ever reaching 100% until the URL commits, then snaps and fades; a navigation nobody ends is taken away after 12s without a fake 100%. It is hidden from assistive tech (page changes are announced by the router and focus); under reduced motion it keeps only its fade. Research and flow map: `reports/Indicatore caricamento navigazione.md`.

- **Page skeletons** (`DetailPageSkeleton`, `ResultsPageSkeleton`, `src/components/mantine/PageSkeletons.tsx`): the `loading.tsx` of the slow dynamic pages (object, tour, content and museum details; the three searches and the marketplace). They let Next prefetch those routes up to the loading boundary, so a tap commits at once to the page's frame: the same container, back button slot, cover height (`COVER_HEIGHT` on phones, the desktop media pane from `md`) and results grid as the real page, with a title, two badge pills and a few lines, nothing more. `main` is `aria-busy` with a visually hidden "Loading page" status. The bar waits 200ms, so when the skeleton is there the bar is not: one indicator at a time. Tour and content pages sit in an `(overview)` route group and the museum page in `(details)`, so editors, the quiz and map navigation (which has `MapLoading`) never show a detail page's shape. Each detail folder with a skeleton also has a layout awaiting `readableOr404` (`src/lib/readable-or-404.ts`): a streamed loading state would otherwise turn a missing or private id's 404 into a 200.

**The Opt-in Bar Rule.** Only a user-initiated change of page lights the bar: links through `ProgressLink` (also as Mantine `component={ProgressLink}`, and inside `LinkButton`/`LinkAnchor`), code through `useProgressRouter()` (`push`/`replace` in a transition). URL-state changes whose page stays keep the plain `Link`/`useRouter`: tour steps, modals and `at`/`to` on the map, search filters and paging, group following, `router.refresh()` after a save, a museum switch or a translation. Those get local feedback (the button's `loading`, the stepper, the modal) or none. Never a second global indicator or a spinner beside the bar.

- **Map loading** (`MapLoading`, `src/components/pascal/MapLoading.tsx`): one state for the whole wait (viewer code, map data, the 3D scene until the camera frames it), in tour and free navigation and the map editor. lucide's `Landmark` drawn at 56px with a 1.5 stroke in the primary (`light-dark(filled, primary-4)`, so the museum's color in museum mode), over a dimmed `sm` "Loading map…" status line, centred on the page's body surface (never black, never a fixed white). The museum builds itself: columns rise left to right, the pediment settles, lifts off, the columns fade, 2.4s per cycle: two Tailwind animations (`animate-map-rise`, `animate-map-settle`, an `@theme inline` block in `globals.css`), each column staggered by its own `--i` set in the JSX, applied with `motion-safe:` so reduced motion keeps the icon whole and still. `MapViewer` keeps it under the hidden canvas, which fades in over it.
- **Map view:** a small `xs` `radius="xl"` `SegmentedControl` (3D | 2D) at the top left of the map overlay, above any notice, kept per device. 2D is Pascal's own read-only floor plan (`FloorplanPreview`, `MuseumFloorplan.tsx`) over the 3D map, which stays mounted (routes and directions come from it) but paused and hidden; the plan's own zoom buttons, compass and floor picker are off so nothing overlaps the dock. The plan draws what the 3D map shows, as Pascal `floorplan()` symbols (`plan-symbols.ts`, `plan-overlay.ts`): each work as a round photo in a primary-color ring, services, entrances and exits as discs in their marker color with their white icon, the visitor as a `PersonStanding` disc and the route as a 5px primary line ending in a `Flag` disc.
- **Map navigation** (`navigation-desktop.module.css`, shared by tour and free navigation): the map stays the loudest thing, and no bar spans the screen. The tour card (body background, `xl` radius, `md` shadow) is centred at most 48rem wide; the dock's groups float as cards centred at the bottom; from 75em the map's tools rise into the free corner beside the tour card, stopping just under the site logo. A contextual content, object or step modal docks as a full-height right-side panel (16px from the top and the bottom), and the tour card, the dock and the controls re-centre in the map it leaves free, so top and bottom keep one axis and the map's tools stay at the map's edge (see Components → Navigation).

### Named Rules

**The Below-md-Unchanged Rule.** A desktop adaptation is additive from `md` (62em). Gate it with `from-md:`, `hiddenFrom`/`visibleFrom` or an `md` media query; never change the phone layout for a desktop reason.

**The No-Tuning Rule.** A layout must hold at every size. Never calibrate a value to one device; when a page has to fit a screen, let flexbox share the height and let one element (a visual, not text) give way.

**The Thumb-Reach Rule.** Below `md`, on a focused task page, the next step lives full-width in the footer, inside reach of a standing visitor's thumb, and nowhere else. Content scrolls; the forward action does not. Build it with `ActionFooter` (`src/components/mantine/ActionFooter.tsx`): the 64px `AppShellFooter` with a `Container` matching the page column (`xs` for task pages, `sm` for the tour and content pages). From `md` there is no thumb to reach for: detail and outcome pages (tour, content, checkout) pass `inlineFrom="md"`: the footer steps aside and `ActionFooter` renders the same action inline where it is placed, right under what it acts on (`inlineProps` sizes and spaces it), so the action is written once. Step flows (the quiz, its results, the group quiz board) keep the footer at every width.

**The End-Space Rule.** A scrolling page ends with air under its last block: bottom padding `pb-(--page-end)` (globals.css, `clamp(var(--mantine-spacing-lg), 5svh, 3rem)`: about 28px on a 568px-tall phone, 32px at 640, 42-47px on tall phones, 40px on a laptop, `lg` on a landscape phone), whether the page ends at the screen's edge or above the 64px `ActionFooter`, which `AppShellMain` already clears. That clearance follows the footer (globals.css, `--app-shell-footer-offset` on the shell): its height plus the bottom safe area where a footer shows, none where it steps aside (from `md` with `inlineFrom`) or the page has none. The end gap is never smaller than the gaps between the page's own groups (proximity): a 16px end under a timeline whose stops sit ~36px apart made the last stop read as part of the footer. Tab pages keep the tabs layout's own reservation (`--tabs-bottom`). Measured at 320×568, 360×640, 375×667, 390×844, 430×932 and 1280×800.

**The Overlay Opt-In Rule.** Floating controls over a map or canvas sit in a transparent, non-interactive overlay container; each control re-enables pointer events on itself. Never give the container pointer events back.

## Elevation & Depth

Depth is functional: restrained shadows distinguish floating controls and overlays from their background. Mantine's shadow vocabulary does the work, and the tour card is the one place where depth is allowed to be decorative.

- **Toolbar** (`var(--mantine-shadow-xs)` plus a 1px `--mantine-color-default-border`): separates the editor creation and services toolbars from the canvas.
- **Menu** (`shadow="md"`): the guidance-settings `Popover` (`top-end`, with an arrow), which opens above its icon.
- **Small surface** (`var(--mantine-shadow-sm)`): the inherited step used by plain `Card shadow="sm"` surfaces such as search results and the QR paper, by the GPS simulator pad over the map, and by the scanner's desktop camera frame.
- **Hover lift** (`shadow-md` on hover): a card that is one whole link rises one step on hover: a linked search-result card, which also lifts while its link has `:focus-visible`, and the navigator's filled Scan block (`shadow-sm` at rest, `shadow-md` on hover, its fill one step deeper). The light Plan block has no shadow and answers hover with its tint alone; both blocks carry `mantine-focus-auto` for Mantine's focus ring.
- **Site header:** flat. The body color with a 1px `--mantine-color-default-border` hairline below and no shadow; `z-index: 150` keeps it above page content and carousels and below Mantine's overlays (modals, menus, notifications).
- **Notifications:** Mantine notifications at `top-center` carry everything transient during navigation: nearby suggestions, the assistant's reply as a caption, and assistant errors. Top-center keeps them clear of both the bottom controls and the navigation bar.
- **Tour card** (`var(--mantine-shadow-lg)`): supports the layered tour treatment.

The animated search is a deliberate exception rather than an elevation step: a `BorderAnimate` wrapper runs a four-second border cycle around the combobox (it wraps the whole `Combobox`, so the input itself stays the combobox target). Treat it as part of the discovery accent, not as a reusable depth token. The navigator's former `Reflection` wrapper was removed: it cloned the search into an invisible input that still took keyboard focus.

### Named Rules

**The Functional-First Rule.** Shadows appear because something floats or overlays. Marketing-style ambient shadow on ordinary content is not part of the incumbent vocabulary.

## Shapes

Mantine provides the main radius scale: `xs` through `xl` in frontmatter, with `sm` as its ordinary default. Rounded images and cards coexist with pill-like search and badge controls: the global search is `radius="xl"` (32px), the tour tag badge and difficulty chips are fully round, and the newest circular controls (`Scan` pill, service icons, the microphone buttons, the assistant button) use `rounded-full`, and the spotlight's command pills, the modals' reading and "Tell me more" pills, the museum switch, and the settings and wheelchair icons use `radius="xl"`.

The editor's `--radius` is separately 0.625rem, with derived multipliers in the global stylesheet. Do not mistake this for a replacement of Mantine's radius scale. Border-based grouping and image cropping remain useful even where shadows are present: content cards use a 2px teal outline, and content/object modals crop images to a `radius="md"` frame. Border style can carry state: a service card that still needs a map position has a dashed yellow.6 border, and it always comes with a "Not placed" badge.

### Named Rules

**The Inherit-Radius Rule.** Nested surfaces take their radius from the parent (`rounded-[inherit]`) rather than inventing a new value; this is what keeps the `BorderAnimate` wrapper flush with the input it decorates.

## Components

### Nearby-work notice

**The Arrival and Discovery Rule.** Proximity suggestions stay inside the map's
controls as a compact, scrollable, nonmodal surface. A next destination uses a
flag, an explicit next-stop label and a filled primary action; an optional
discovery uses a compass, a discovery label and a neutral action. Meaning must
not depend on color alone. It is sized like a list, not a card: one `xs`
heading line with a 32px dismiss (44px hit ring), then one row per work — a
40px thumbnail, the name (truncated) over its label (the next stop's in the
museum color, a discovery's dimmed) and a trailing chevron. The row itself
opens the work; a `compact-sm` `light` "I'm here" beside it confirms the
position (museum color for the next stop, gray otherwise). Text and actions
stay when the image is missing. The work already confirmed as the position is
never suggested. No new tokens: Paper, UnstyledButton, Button and ActionIcon.

Each component below leads with its character, then shape, color assignment, states, and any distinctive behavior. Everything here is observed prototype behavior.

### Buttons

- **Shape:** Mantine `sm` radius except deliberate full-round pills.
- **Primary:** filled navigation blue; the `Scan` action is a `size="compact-xl"` dark full-round pill with a trailing icon, so it reads as a tool rather than a form action.
- **Hover / Focus:** inherited Mantine states; the start-tour action additionally scales on hover.
- **Start blocks (`StartBlock`, navigator home):** the two primary ways in, halves of one row at every size, each one whole link: an `lg`-radius block, `sm` vertical and `md` horizontal padding, a head line with a 32px icon at the start and a 20px `ChevronRight` at the end, then the title (weight 700, line-height 1.25, balanced) and one `sm` line saying where it leads. One hue for both, because both start a tour: Scan is the filled primary (white text), Plan its light tint (light-variant ink), so the fill ranks them and museum mode recolors both. The tour gradient stays off them: on one block alone it read as a different kind of thing.
- **Supporting:** `variant="default"` for a calm second action ("Back to the tour route", Cancel in form rows), `variant="light"` for service icons and owner shortcuts, `variant="white"` for floating icons over the map, `subtle` for an inactive bottom-nav entry.
- **Into the map:** moving inside a museum is navigation blue (`blue.8`, leading `Compass`): "Explore the map" under a museum's title, "Find it on the map" under a content the visitor can read. A locked content offers acquisition instead (below). Starting a tour wears the tour gradient (`variant="gradient"`, `grape → orange`), as on the tour page's "Start tour". A museum must have a saved map, and the visitor must be able to read all paid stops (or edit the tour), before a tour-start action appears.
- **Acquisition:** paid orange, filled, `autoContrast`, with a trailing `ShoppingBag` ("Unlock for €…"). On a tour page it is the only forward action while the visitor has locked paid stops, except for the tour editor, who may also start. Once all stops are readable, the orange marks the _entry_ to buying only where applicable; inside the unlock modal the committing "Buy all for €…" is the ordinary filled primary (blue, leading `ShoppingBag`, `loading` while Stripe Checkout is created), above a `default` "Replace the paid contents". Signed-out visitors get "Sign in to buy" (`LogIn`) in its place. A locked content (its page and the map's content modals) shows the paid-orange "Unlock for €…" (`ContentUnlock`), or an orange "Sign in to buy" link, where a readable content shows "Find it on the map"; checkout returns to the content.
- **Destructive:** `subtle` red with a leading `Trash2`, behind a centered Mantine confirm modal whose confirm button is red. Row-level removal uses a red `subtle` `ActionIcon`.
- **Form rows (`FormActions`):** right-aligned `xs` group with a `default` Cancel followed by a filled Save that shows `loading` while saving. Feedback goes through Mantine notifications: green "Saved", or red with the server's message.
- **Server-rendered links:** `LinkButton` puts a Mantine Button on a Next `Link`, so server pages can render actions without passing functions across the client boundary.
- **Icon-only:** canvas and floating actions must carry both a tooltip (`title`) and an accessible label (`aria-label`). Toggle-style icons expose `aria-pressed`.

### Chips / Badges

- **Difficulty:** label + icon + semantic color (see The Triplet Rule). Compact contexts may hide the label (`withLabel={false}`) while keeping the icon, or keep the label with a compact duration chip beside it in a stepper description.
- **Duration:** a clock icon with a label in the visitor's language and short unit words (`15 sec`, `1 min 30 sec`, `12 min`; Italian `15 s`, `1 min 30 s`; `formatDuration` in `src/lib/duration.ts`). Timetable primes (`1'30"`) were dropped: first-time visitors read them as cryptic. Unlike the other chips the label is not upper-cased, since unit symbols change meaning with case. Contents carry their exact length in seconds; tours their visit length in minutes.
- **Private:** a gray `light` badge with `EyeOff` and "Private" among a private content's or tour's at-a-glance badges (only their author and group guests ever see them).
- **Category pills:** white surfaces with colored or gradient text — `Badge variant="white"` with a teal border on contents, `variant="gradient"` for section labels. Category appearance and difficulty meaning are separate concerns.
- **Locked price:** a `light` orange badge with a leading `Lock` and the formatted price, placed next to a locked content's title.
- **Status:** small `light` badges such as yellow `xs` "Not placed". Each one names its state in words.
- **Content at a glance** (`ContentGlance`, `ContentDetails.tsx`): a content's difficulty, duration, category (`variant="default"`, so it reads as a label, not a state), Private and locked-price badges as one wrapping row, shared by the content page under its `h1` and the content modals, so the two never list different facts.
- **Service avatars:** round Mantine `Avatar`s in the marker color with the marker icon. The museum page derives them from the services that are actually present in its map.
- **Accessible:** the blue filled `Accessibility` icon beside the service avatars appears only when the museum declares `accessibility.isAccessible`; the Info tab lists the confirmed facilities (step-free entrance, elevator, …) with light blue check icons. Unconfirmed facilities are not mentioned.

### Cards / Containers

- **Search-result card:** the recurring calm container — `Card shadow="sm" padding="sm" radius="md" withBorder` with a 160px cover image, a one-line title and a two-line dimmed description. It lives in `SearchResultCard` (`src/components/mantine/SearchResultCard.tsx`), and `SearchResultsGrid` owns the 1/2/3-column grid and the dimmed empty line. The tours, objects and contents result lists all render through it; `variant="content"` adds the teal content outline. With an optional `href` the card becomes one click target: the title is a stretched link over the card (one link, named by the title), any `children` actions sit above it on their own targets, and the shadow lifts on hover (see Elevation). Tour and content results link to their pages, except while picking a tour stop, where a stray click would break the round trip. Build new listings on it instead of re-declaring the card.
- **Marketplace results** (`/[lng]/marketplace`): a centered `Container size="lg"` keeps the title, search, results and cards on one bounded measure (side padding stays `md`/`xl`); the grid has one, two, or three columns at `base`/`sm`/`lg`. The search and red submit action share one row; its inline type/price panel uses a tonal surface without a second border. The h2 result count precedes removable light pills for active kind/price filters, then the cards. The placeholder names tours, contents, objects and people. `MarketplaceCard` (`src/components/mantine/MarketplaceCard.tsx`) is one whole link with a 168px cover or `KIND_FALLBACK`, a kind badge, a two-line title, an optional two-line description, a dimmed byline under the title (where it runs and who made it: `Landmark` "At {museum}" and `UserRound` "By {author}", only the parts the document carries, wrapping rather than crowding the facts), kind-specific facts and a bordered footer with price/Free or profile/object action, inset to the card's own padding. The whole link is named by kind, title and price (`aria-label`), not by its visible body, so a results list stays quick to scan; it lifts with `shadow-md` on hover and on keyboard focus. The image-first rhythm and identical fallback footprint remain the baseline; the footer carries the acquisition distinction. The page keeps `xl` room under its last row, below the pagination or the grid.
- **Placeholder image:** a tour, content or person without a picture (or whose picture fails to load) shows `KIND_FALLBACK` (`src/components/mantine/kind-fallback.ts`): the usual muted "image unavailable" placeholder, a neutral surface (`--image-placeholder`: white on light, dark.5 on dark, with a hairline edge) and lucide's `ImageOff` (a person: `UserRound`) in the dimmed colour. Marketplace cards, detail covers, the tour start page and the tour deck share it; the same surface sits under a loading picture. Elsewhere a missing thumbnail falls back to `PLACEHOLDER_IMAGE` (`src/lib/placeholder-image.ts`, an inline SVG with a faint picture-frame mark, no network request). Don't inline another URL.
- **Cover card (`CoverCard`, `src/components/mantine/CoverCard.tsx`):** the square card of every swipeable row (contents, objects, the home's discover rails): one carousel slide, one link, the photo (`PLACEHOLDER_IMAGE` without one) `rounded-xl` under a bottom black scrim with the white `h6` title (an `h3`) and the kind's figures, a 1.02 hover scale. The 2px outline names the kind: teal contents, grape tours, a museum's own shade-6 color; objects have none. Its picture URL is quoted in CSS (Mantine's `BackgroundImage` writes it bare, which a URL with parentheses breaks). Build new cover rows on it.
- **Discover rails (`DiscoverRail`, navigator home):** at most two titled rows under the ways in, so the home hints at what the app holds without turning into the marketplace. The context rail is the locked museum's tours ("Tours at {museum}") or, in global mode, "Museums", which becomes "Museums near you" with distances once the visitor shares a position (never asked on load: a subtle `compact-sm` "Use my location" button in the rail's header). The rotating rail shows one collection per visit (quick visits, step-free, with a final quiz, a featured category, new tours), named by its criterion, kept for the visit and never the same two visits in a row; a collection that only repeats the context rail stays out. Each rail: an `h2` at `h5` size, a trailing "See all" anchor (`sm`, weight 600) or the location button, then the row at the carousel slide widths, scrolled by hand, never auto-advancing. Below `md` the row runs to the screen's right edge so the next card visibly continues; from `md` previous/next arrows sit over its ends, hidden when they can't move. A rail with fewer than three cards is not shown; while the rotating pick is made, a skeleton of the same one-row footprint holds its place.
- **Content cards:** teal `border-2` outlines with square-ish image areas and `rounded-xl` framing (`CoverCard`).
- **Tour deck (`ToursCarousel`, museum and profile pages; chosen in live mode, 2026-11-13):** no frame or panel around it: a stacked box would flatten the deck's own depth. The section is an `h2` "Tours" (no count: the pager counts) with a "See all ›" hairline pill (`SeeAllLink`, the one "there is more" control of every list: the objects and contents rows, the home's discover rails, a subject's works past 50) to the tour search narrowed to that museum or author (neutral border, text colour, a soft fill on hover; its label is centred on the chevron with `text-box: trim-both cap alphabetic`). The deck (DepthSelect, 16:10) stands on a soft light in the tour colours just under it. Each card is the cover (without one, or when it fails to load, a quiet neutral surface, white on light and dark.5 on dark, with lucide's `ImageOff` mark in the dimmed colour: a deliberate placeholder, not a broken image; the surface also sits under a loading cover so the card never turns transparent) under a deep-plum scrim (`oklch(0.24 0.06 330)`, warmer than black) with an `h3` title at 1.25rem/700 and icon-led figures (pin + "N stops", clock + minutes), a 5px gradient foot line, a hairline light edge and a soft drop shadow. The front card is the way into its tour: one link laid over the deck (outside the listbox), with a small white 30px "go" button that only the front card shows. Under the deck, a pager of light chevrons (44px targets, icon-only look, hidden when they can't move) around page dots whose active one stretches into the gradient; with one tour there is no pager. Styles live in `ToursCarousel.module.css` (it reaches DepthSelect's own card states and `:has()` hover).
- **Object cards:** square photos, each one whole link to the object, with the name in white (and "artist · dating" in gray.3) over a bottom scrim; the row's heading carries the object count in dimmed type. No "see more" affordance without a page behind it.
- **Object detail images:** the object's photo is its `DetailCover` (see Media card); a content's further pictures are a `PictureGrid`, two columns (three from `sm`) of 160px `md`-radius card-size images, each opening the lightbox at that picture.
- **Subject works:** a subject page's works are a picture grid (`SimpleGrid`, two columns, three from `sm`, four from `md`): each a 4:5 `AspectRatio` `md`-radius picture (`PLACEHOLDER_IMAGE` without one) over the name and a dimmed dating, one link per work.
- **Object facts:** the work's record (inventory number, provenance, credit line, rights) is a `<dl>` of label/value rows, dimmed `sm` labels beside the values, on a bordered `md` card like a museum label, in `ObjectDetailsModal` on the object page and its modal; only the facts the work has are listed. "Where to see it" (the museum, page only), "Contents about it" and "Tours that stop here" follow as `h5`-sized sections of link rows.
- **Link rows (`LinkRow`, `TourLinkRow`, `ContentLinkRow`, `src/components/mantine/LinkRow.tsx`):** a related document as one link: a 56px `md`-radius picture (or the kind's light `ThemeIcon`: grape route for tours, teal book for contents, museum landmark), a `sm` 600 title, a dimmed `xs` subtitle or the content's difficulty and duration badges, a trailing chevron, a soft fill on hover. A tour without a thumbnail borrows its first stop's picture, as its page's cover does; a content without one shows its work's photo. The content page and the object page and its modal list tours and contents only through them.
- **Museum info** (Info tab, `MuseumInfo.tsx`): grouped by what the visitor is doing, not listed field by field. The description leads as prose (75ch, "Show more"). Then three `h3` groups at `h5` size: **Plan your visit** (7/12 from `md`), **Contacts** and **News** (5/12 beside it; one column on phones, same order). Each block of "Plan your visit" is a dimmed 18px lucide icon beside an `h4` label at `h6` size, its body aligned under the label: Opening hours (`Clock`), Tickets (`Ticket`: the note and a `light` "Tickets and prices" button), Address (`MapPin`: the address with a `light` "Directions" button, a Google Maps directions URL from the visitor's position, over the shared `MuseumLocationMap`), Accessibility (the `ACCESSIBILITY_COLOR` checks, two columns from `sm`). Contacts are icon rows (`Phone` → `tel:`, `Mail` → `mailto:`) and the social profiles as 44px round `default` `ActionIcon`s (`SocialLinks`: the brand mark from Phosphor, since lucide has none, recognized from the link's host, a globe otherwise; the typed platform name is the tooltip and accessible name). News: the latest three, dimmed date, `h6` title, text behind a "Show more". Each block, and a group left empty, shows only when the museum entered it.
- **Opening hours** (`OpeningHours`, `src/components/mantine/`): a status line first, the state in a bold word with its own icon in a 28px light `ThemeIcon` (green `DoorOpen` "Open now · closes at 7:00 PM", yellow `Clock` "Closes soon", gray `DoorClosed` "Closed · opens tomorrow at 9:00 AM"), in a polite live region; then the week as a borderless table, today in bold with a dimmed "· today", closed days dimmed "Closed", tabular times; then "Local time at the museum" and the museum's notes. Below `md` the week folds behind a `subtle` "Show the whole week" (chevron turns, `aria-expanded`), with "Today · 10:00–19:00" in its place. Times are the museum's wall clock, stored as `HH:mm` text (`src/fields/OpeningHours.ts`) and only formatted in the visitor's notation (`timeOfDayFormatter`: `Intl` in UTC on a fixed day). The status is computed in the browser, every minute, by the museum's clock (`museumClock` in the zone `museumTimeZone` derives from the coordinates, `openingStatus`), so a cached page never says "open" after closing; until then a skeleton holds its height. No zone, no status.
- **Staff and service rows:** `Paper`/`Card` with `withBorder`, `p="sm"` and `radius="md"`. The name sits in weight 500 above a dimmed `xs` secondary line (`@username`, status), and the actions are grouped at the trailing edge. Rows the viewer can't manage show their role as plain text instead of a disabled control.
- **Locked notice:** an orange `Alert` with a `Lock` icon takes the place of a paid content's body. It replaces the text instead of leaving an empty gap.
- Reuse these distinctions where helpful, without copying prototype inconsistencies as requirements.

### Inputs / Fields

- **Ordinary forms:** Mantine `TextInput` and `Textarea` with labels, descriptions, required indicators, errors, and disabled states as documented in Storybook.
- **Global search (the exception):** a large rounded input (`size="lg"`, `radius="xl"`) with a search icon, a 1px violet edge as theme tokens (`light-dark(violet.7, violet.4)`, about 5.5:1 on light and 4.6:1 on dark; it was CSS `purple`), set as the input's own `--input-bd` so there is one edge and focus still turns it to the primary color, and an animated `BorderAnimate` surround on a four-second cycle. Its incumbent hardcoded copy and exact decoration remain eligible for refinement. On the navigator it floats on an attached two-layer shadow (a close 0.06 one and a wide 0.3 one pushed down), the depth the former `Reflection` gave without its detached smudge.
- **Combobox results:** the home dropdown lists tours, contents and museums. Each row leads with a `ThemeIcon` naming its kind (tour: `grape → orange` gradient with `Route`, the tour identity; content: teal `BookOpen`; museum: blue `Landmark`), then the title over a dimmed subtitle/city, then `xs` badges: duration (light gray), difficulty (light), "{{count}} stops", and the locked price badge for a paid content. A paid content also carries the shared `PaidMark` right after its title (`src/components/mantine/PaidMark.tsx`: a small orange light `ThemeIcon` with the `Euro` icon of `PRICE_CURRENCY`, decorative because the price badge says the amount), so it reads as paid at a glance; the map Spotlight's paid results lead with the same component. Every visitor search field (home, marketplace, Spotlight, museum switch) ends with the shared `ClearSearchButton` (`src/components/mantine/ClearSearchButton.tsx`: a Mantine `CloseButton`, "Clear search") while it holds text; clearing a submitted marketplace query also drops `?q=`. All rows are plain options (the tour gradient icon already marks a tour; the former drawn-border animation per tour row was removed); options hold no nested buttons. With no result to show, the list says why: a loading line, "Nothing matches" with a hint and a "Browse all tours" option, or the failed request with a "Try again" option. The input keeps a visible focus treatment for keyboard users.
- **Group code (`JoinGroupForm`):** an open form, no container: the bold question "Joining a group?" is the field's label; the `md` field (16px text, 42px tall, `md` radius) carries the group's `UsersRound` icon in its left section in the primary color and sets what is typed like a code (capitals, 0.08em tracking, tabular figures, weight 600; the example placeholder stays as written). The hint "Whoever leads the group gives it to you." is the field's Mantine description, placed under it (`inputWrapperOrder`), `xs` and 4px below, so it reads as the field's note and is wired to `aria-describedby`. Join stays disabled (Mantine's gray) until the text fits the room-code pattern: next to the navigator's light "Plan a visit" block, a light Join read as an available action. The gray button is never left unexplained: the hint under the field says where the code comes from, and once something typed doesn't fit, it states the length rule instead. It fills its slot: each page sets its width (the navigator's 45rem measure; 24rem on the tour start and group-ended pages).
- **Rich text:** Mantine's TipTap `RichTextEditor` inside an `Input.Wrapper`, so it gets the same label, description and error as every other field. The toolbar is limited to formats that round-trip through Payload's Lexical storage: bold, italic, H2/H3, lists, quote, link, undo/redo. Every control has a translated label.
- **Dictation:** a field that accepts speech (the planner's Interests) carries a round `ActionIcon` in its `rightSection`: `subtle` `Mic` at rest, filled red `Square` while recording, a 14px `Loader` while transcribing. The words land in the field for the visitor to edit; nothing runs on its own. Its `aria-label` names the next action ("Dictate", "Stop dictating").
- **Domain inputs:** `PriceInput` is a euro `NumberInput` (`€ ` prefix, two fixed decimals, where empty means free). `ObjectPicker` is a searchable, clearable `Select` filtered on the server; `SubjectPicker` is the same field over subjects (artists, movements, events), both built on one `NamePicker`. Both carry a plain-language `description` that explains the rule behind the field.

### Navigation

- **Back (`BackButton`):** every deep page (tour, content, work, subject, profile, museum, search, tour start, editors) opens with a `subtle` "Back" with a leading arrow, at the start of the column. It is a real link to the page's parent (a content's work, a work's museum, an editor's tour, else the navigator); a plain click steps back through history instead when the previous entry is a page of the app. Quiz, checkout and group room keep their own "Back to …" actions. On detail pages (museum, tour, content, object and their skeleton) the first block (the cover, or the museum-mode offer above it) sits `BACK_ROW_GAP` (`md`, `src/theme.ts`) under the back row, so the cover starts at the same height on each; the tour and museum stories assert it.

- **ArtaroundTabs:** a moving 2px blue bottom indicator (`FloatingIndicator`) over `grow`-distributed tabs, optional icons, optional panels, and a `none` variant. Selected state is the underline, not a filled block. A full-width 1px hairline (`--mantine-color-default-border`, the site header's) runs under the whole bar, so the tabs read as the head of the section they control; the indicator covers it under the active tab, and no shadow is added (The Functional-First Rule: the bar is not sticky and does not float). Each panel sits `xl` below the tab bar (`sm` at the sides and bottom), so its first item starts a section of its own rather than sticking to the hairline. On the museum page the bar gets an extra `md` above it below `md` (the hero's `pb` gives the same from `md`), and the contents panel keeps `xl` between the tour deck and the objects row at every width.
- **Site header (from `md`):** the Artaround wordmark (`APP_NAME`, xl, weight 800, `BRAND_GRADIENT` from `src/theme.ts`, the same as the phone tabs' top row) linking to the navigator, then the tab entries as horizontal `Button` links with a 16px leading icon (`light` when active with `aria-current="page"`, `subtle` otherwise, the same green/red/grape as the bottom bar) inside a `nav` landmark. At the trailing edge sit the language switcher, the museum switch (at most 220px) and the account: a `subtle` button with a 24px avatar and the name truncated at `16ch`, linking straight to the profile as in the bottom bar, or a `default` "Sign in" with `LogIn`. Entries and session state come from `nav-shared.tsx` and `getSiteChrome` (`src/lib/site-chrome.ts`), shared with the bottom bar so the two never drift; the account entry is built by one `toNavAccount` (`nav-account.ts`) on the server and the client alike, and links to the profile through `useNavState`'s `profileHref`.
- **Bottom app navigation (below `md`):** `grow` entries with an icon above an `xs` label. Navigator is green, Marketplace red, and the account entry blue. Signed out, it is a `LogIn` icon over "Sign in", linking to `/login?next=` the current page. Signed in, it becomes a 20px `Avatar` (photo, or initials from the name) over the display name clamped to one line (`maw="10ch"`), linking straight to the visitor's profile; "Sign out" lives on that profile (`SignOutButton`), not in a menu. The visible name is the button's accessible name (the avatar is `aria-hidden`). Until the client session has loaded, the tabs layout's server session supplies the id, name and avatar, so the entry shows the real visitor from the first paint. The account entry is never "active": profiles live outside the tabs. Entries are `light` when active and `subtle` otherwise, the active one sets `aria-current="page"`, and the language switcher lives in the top row, not here.
- **Tour header** (`TourNavigation`): a three-column row, the tour title over a dimmed `xs` position line ("Stop 3 of 14 · Room 6 · 25 min of reading left", or "All 14 stops visited"; parts the data can't support are left out, the reading time from `readingMinutes` in `src/lib/tour-summary.ts`), and at the trailing edge a subtle `X` link back to the tour page ("Leave the tour").
- **Contextual modal titles** (`NavigationModal kind`): the dialog says what it holds: "Artwork", "Content" or "Next stop". The step modal opens with the stop's picture as a `DetailCover` (no lightbox, `clamp(120px, 26dvh, 280px)` tall), so the visitor recognizes the work before reading.
- **Dialog close buttons:** `AppMantineProvider` gives every `Modal` and `Drawer` close button the name "Close" (a dialog's own `closeButtonProps` still wins).
- **Pagination** (`LabeledPagination`, `src/components/mantine/`): Mantine's `Pagination` inside a `nav` named "Result pages", every page button and arrow named ("Page 3", "Next page"). The search pages use it; a new paged list should too.
- **Tour progress** (`TourProgress`): a measured timeline, one row that is both the progress bar and the stops (live Impeccable session, 2026-12). The stops are named in order, numbered from 1 ("Tappa 1 di 2" and the first stop's "1" agree), and joined by 4px segments as long as the stop they lead to takes to read (1 to 5 shares of the row), filled in the museum color up to the visitor: full once a stop is done, half on the leg being walked, empty beyond. The current stop is the only filled marker (+8px, a 4px ring in the museum color at 30%), in a tinted pill (`museum-light`, 1px `museum-outline` inset) with its name `sm` bold; done stops show a check on a light tint and dim to 65%; stops ahead stay neutral grey with an `xs` name; names truncate (14rem for the current, 9rem for the others) with the full name in the tooltip. Each stop's reading time is a dimmed line under its name. Two bookends keep the row one shape for the whole visit: "Start" (a check, the tour's start entrance named under it; selecting it returns to the plain tour route) and "Quiz" (selectable) or "End" (not selectable, current once every stop is done). Clicking a stop opens that content without moving the tour cursor; group guests get the row read-only. A long tour scrolls sideways in a `Scroller` (44px controls) and keeps the current stop in view.
- **Service routing buttons** (`NavigationServices`): a vertical `role="group"` "Services" column at the bottom-left of the map, one rounded `Paper` group (`md` shadow, 6px inset). Each service is a 40px disc in its marker color (`SERVICE_META`) with a white icon, in a 44px target: the same sign as its marker on the map, so the column doubles as the legend (separate icons read at once; a single "Services" menu didn't, live session 2026-12). Under the pointer or the keyboard the disc scales to 1.1 and a ring in its own color appears (3px of body color, then 2px of the service color); the same ring stays while it is the route's destination (`aria-pressed`), and tapping it again returns to the tour route. Toggles (the wheelchair route) sit after a divider. Labels live in the `aria-label` and, from `md`, a right-hand tooltip. The column waits for a start: hidden until the visitor has a position. On a map squeezed below 28rem of height (a container query on the overlay) the column hides and a Services `DockButton` opens the same actions in a popover (`NavigationServicesMenu`). Service and exit actions route to the closest instance of their type.
- **Map tools** (`MapToolButton`, `DockButton.tsx`): the map's own controls (framing: "See the whole route" / "Back to my position"; guidance settings) are 44px round `white` icons with `md` shadow and a tooltip, under the 3D/2D switch at the top left. **The One-Filled Rule:** the screen has at most one filled control, the way forward: "Open stop N" (or "I'm here") once the visitor has a position, the guessed entrance's pin ("Start from …") before that; every other control is white, light or subtle. The voice circle is light at rest and fills only while it listens or speaks.
- **Tour content modals:** open in contextual Mantine modals while the map stays mounted; closing returns to the current tour context. Below `md` they are centered modals over a dimmed map. From `md` the same dialog (same routes, close and guest rules) docks as a right-side panel, `clamp(26.25rem, 34vw, 30rem)` wide, between the navigation header (whose measured height `TourNavigation` publishes as `--navigation-header-height`) and the navigation bar: no dimming overlay, no scroll lock, a 200ms `slide-left` entrance, and the map stays visible and draggable beside it. The skipped-stop modal is not a contextual modal and stays centered at every width. Their reading options (`?level=`, `?seconds=`, `?audience=`) and "Tell me more" angle (`?more=`) are URL state too, so a shared link opens the same text. Shareable modal URLs and explicit visitor position are behavioral requirements in PRODUCT.md and `docs/tour-navigation.md`; visual refinements must preserve them.
- **Free navigation:** the same map chrome without tour progress: the header is the museum's name over a dimmed `xs` "Free visit", the directions strip starts at "Choose where to go from search", and "Back to the tour route" becomes "End route". The empty Spotlight leads with startable **Tours in this museum** as `compact-sm` gradient pills (`grape → orange`, leading `Route` icon); tour results carry the same grape `Route` icon. Tours with locked paid stops are omitted from Spotlight and voice commands. Starting an eligible tour keeps the visitor's position.
- **Group tours:** in a group, the host's URL is the group's URL. Guests follow the step, position, destination and open modal; their language, wheelchair route and reading options stay theirs (see `docs/group-tours.md`).
- **Spotlight:** the map's search affordance is a named compound Mantine Spotlight over the museum-scoped catalog and navigation commands, deliberately separate from the tour's ordered progress. Free-navigation tour and voice commands include only tours the visitor may start. It opens with mod+K or "/" (`aria-keyshortcuts` on the search icon); from `md` the icon's tooltip, on hover and focus, reads "Search" with an `xs` `Kbd` "/". Escape in the Spotlight closes only the Spotlight, not a docked panel beneath it. An empty query shows command pills instead of an empty list (see Command pills).

### Quiz answers and feedback

The quiz's one bespoke control: calm, large, and honest about the result.

- **Answer option:** a full-width `Button size="lg"` (`answer-option`): `default` variant, `md` radius, at least 56px tall, label left-aligned and wrapping (`white-space: normal`, line-height 1.35, weight 500). Four per question, stacked with `sm` gaps inside a labelled group.
- **States:** idle → the chosen option shows Mantine's inline loader while the others stop responding → graded. The right option turns `light` green with ✓ + "Right answer"; a wrong pick turns `light` red with ✗ + "Your answer"; the rest stay default with dimmed text. Graded options are `aria-disabled`, never grayed out, so the comparison stays readable.
- **Feedback panel:** a bordered `md`-radius `Paper` below the options: a bold verdict in `feedback-correct` / `feedback-wrong` ("Correct!" / "Not quite."), the explanation as body text, and subtle `compact-sm` "Read the content again" buttons with a book icon. The panel sits in a polite live region; a wrong answer also announces the right one to screen readers.
- **Quiz progress:** a `sm` `Progress` whose filled section carries the tour gradient (`from-purple-700 to-orange-400`), the only place the gradient appears in the quiz.
- **Intro:** a grape `ListChecks` `ThemeIcon`, the tour title as the `h2`-sized heading, one dimmed line for length ("Final quiz · 5 questions · about 3 min"), a short `List` of three facts (one answer per question, the explanation after each, a score and how others did), a yellow `Alert` with a warning icon when stops are still ahead, then stacked actions: primary start/resume, default "Start over", subtle "Back to the tour".
- **Read again:** contents open in a right-side `Drawer` (`size="lg"`), never by navigating away from the quiz or results.

### Quiz results

- **Score:** a 160px `RingProgress` (14px stroke, round caps) whose single section is the score percentage: green from 50%, orange below. The score in the ring's center is the ring's label, not decoration beside it. A one-line verdict follows.
- **Comparison:** a plain sentence states the takeaway ("You did better than 62% of visitors"); a 180px `@mantine/charts` `BarChart` below shows the shape: no y-axis, grid, tick lines or tooltip, value labels on bars, own band in `chart-highlight` and named "(you)" on the axis. Below the statistics threshold, a dimmed sentence replaces both.
- **Review:** numbered prompt (dimmed tabular number), ✓/✗ lines for your answer and the right answer, dimmed explanation, an `xs` gray `Progress` with "n% of visitors got this right", and a read-again or "Stop not visited yet: open it" action. Items are separated by `Divider`s.
- **Closing actions:** the plugin's star rating (`LfrsRating`), then Share and Retake as an evenly split pair of `default` buttons, and Back to the navigator in the footer.

**The Chart-Follows-Sentence Rule.** A chart never carries the takeaway alone. The sentence above it states the finding; the chart adds the distribution, and its container exposes a text summary for screen readers.

### Inline editing (`src/components/editing/`)

Editing for allowed viewers happens on the visitor's own pages instead of a separate admin skin. An `EditableSection` puts an `h4`-sized title on the left and, on the right, an `xs` `light` "Edit" button with a trailing `Pencil` (a word, not a bare icon, so it reads as an action). While editing it turns into a gray "Cancel" with an `X` and `aria-pressed`, and the section's read view is swapped in place for its form. Other owner actions on the same document (`actions`, e.g. a `subtle` red `xs` Delete with a trailing `Trash2`) follow Edit in that header, the destructive one in the corner, and hide while the form is open, so nothing destructive stands next to Save. The profile keeps the bare `subtle` pencil `ActionIcon` (`iconOnly`) on "About me": its "Sign out" already sits at the name's height. Wherever an object, a content or a tour is edited or created (copies included), the form also picks its cover: `CoverImageInput` (`src/components/editing/CoverImageInput.tsx`), a preview of the current picture beside a file picker, saved by `saveCover` into the kind's upload collection with an `alt`. Simple metadata is edited this way; larger structures (new contents, tours, staff) get dedicated pages built from the same Mantine fields. The server decides who sees the controls, so the UI doesn't show disabled affordances to viewers who can't use them. Where the section's own content opens with the page's `h1` (content and object pages), `hideTitleFrom="md"` hides a bare section title for visitors on desktop, where it would read as a label above the heading; with Edit or other `actions` the header stays, since it carries them.

The museum color is its own section on the museum's Info tab, director only (`MuseumAppearanceForm`): a `ColorInput` (hex, typed or pasted, ten suggested swatches that already read well and avoid red and orange) with the description "Leave empty for the default blue". Under it the form explains the result before saving: a yellow `Alert` when the color was darkened, the two swatches "Your color" and "Used for buttons and links", and a live preview (a filled and a light button, a link, a badge) drawn in the museum's palette through a scoped `MantineProvider`. A refused red or orange shows the reason as the field error plus a `subtle` "Use #… instead" with the closest allowed color; Save stays disabled. "Reset to default" sits at the start of the actions row. The read view is one swatch and the hex, or "Default blue".

**The Edit-In-Place Rule.** Editing reuses the visitor's typography, spacing and Mantine controls. Don't introduce the neutral shadcn/editor layer or a dashboard look to visitor-facing pages because a form appeared on them.

### Object creation: what the work is (map editor)

The editor's "Create a new object" form asks "What is it?" right after the Wikidata field, as a Mantine `Radio.Group` of three options, each a label over a dimmed description (radios, not a `SegmentedControl`: three long options in 24 languages don't fit one row): "An object or a sculpture" (the default, modelled by Mint), "A painting, drawing or print" (framed), "A fresco, tapestry or mosaic" (no frame). The question is left out when the chosen Wikidata work already says it is flat. A flat kind reveals a `Group grow` pair of `NumberInput`s, Height and Width with a " cm" suffix and no steppers, over a dimmed `sm` note on what empty means; the description turns optional and the reference-image dropzone becomes a single optional photo (its file name replaces the prompt once chosen), with a note that a blank canvas hangs until a photo is added. The button reads "Create the model". Spacing: the options sit `sm` apart, `xs` under the question; the size note 6px under its fields; everything else keeps the form's 1rem rhythm.

### Museum services toolbar and panel (staff map editor)

This is the right-hand mirror of the creation toolbar: a vertical `Paper` with a `role="group"` label holding 44px `ActionIcon`s in marker colors. Service icons are `default` and open the sidebar panel at that service's section (they don't filter it); a `Divider` separates them from the entrance/exit placement tools. The sidebar panel lists every service, one section per type (marker-colored icon, `sm` 600 title, count badge, `default` add action), the unplaced ones first in each. Each card has a round marker-colored action with the service's own icon, filled when the service still needs placing and light once placed, an opening-hours field, and a subtle red remove. The creation toolbar sits on the left, centered in the band below Pascal's level selector (which the host can't move) and above the compass.

**The One Scheme Rule.** The map editor follows Mantine's computed color scheme (the visitor's system scheme): the body gets Pascal's `.dark` class exactly when Mantine is dark, so Pascal's chrome and Mantine's panels, modals and notifications always share one scheme. Editor panels use `default`/`subtle` buttons, which read as part of Pascal's neutral chrome in both schemes; the primary fill is kept for the one main action of a modal. Pascal's Plugins side-menu entry is hidden (globals.css, `.map-editor`): staff can't install plugins.

### Navigation dock (`NavigationDock`)

What the visitor follows while walking, at the bottom of the map, in rounded groups of one height (live Impeccable session, 2026-12):

- **the voice:** the assistant's button as a circle exactly as tall as the groups (`DOCK_VOICE_SIZE`), continuing their rounded ends;
- **the walk:** the directions strip (with ‹ ›) and the way forward, "Open stop N" with a `BookOpenText` icon on its left (it opens something to read; a navigation arrow read as "reposition"), or "I'm here" (`MapPinCheck`) at a destination the visitor chose. The way forward appears only once the visitor has a position;
- **find:** "I'm by a work" (scan a work's QR to update the position) only where the device can scan (`useCanScanQr`: a touch-first pointer, `pointer: coarse`, and a camera); search always (any work, any place, with `/`); back to the tour route when the visitor chose somewhere else. On a desktop it is often the lone search circle, mirroring the voice's.

Every group has one inset on all sides (`--dock-inset: 7px`) and 44px controls, so a pill near a group's end sits as far from its edge as from its top and bottom; the groups' height follows (`--dock-cluster`, 60px). From `md` the groups float as cards (body background, `xl` radius, `md` shadow) centred in the map left free; below `md` the footer is the bar: the walk spans the first row (the way forward beside the step when there is room, a row of its own when not), the voice and find share the second. Until the visitor says where they start, the dock is only the question (`asking`): no voice, no find, no way forward.

**The One-Inset Rule.** Inside a dock group every control keeps the same distance from the group's edge on all sides; a group's height comes from that inset and its controls, never from a fixed number.

**The Start-First Rule.** Before the visitor has a position the screen asks one thing, where they start: the dock holds only the question, the services wait, and the way forward appears with the first position.

### Directions strip (`DirectionsBar`)

The route one sentence at a time, sized for a glance while walking. A dimmed `xs` meta line ("Step 2 of 4 · about 6 m") sits above the current direction in `sm` weight 600. At a strip width of 22rem or more, the sentence is clamped to two lines beside its controls. Below that font-relative container width, the instruction spans the full row without a line clamp, above the arrow row. Subtle gray chevron `ActionIcon`s on either side step through the route; at either end they are disabled, not hidden. Tapping the sentence opens a Mantine `Modal` titled "Directions to …" with the full route as a `Timeline` (22px bullets, 2px line): a `Footprints` bullet per step, `MapPinCheck` for the arrival, the active item in weight 700, and every item clickable to jump there. It lives in the dock's walk group (`dense`: one 44px control high, like the groups beside it), so ‹ › stay at hand when the app can't know the visitor moved on (a QR start). Chevron controls are 44px and the sentence button has at least the same hit height; outside the dock the strip has a 48px minimum height and grows with its text. Before the visitor has a position, the strip is one full-width tappable row in the museum's light-variant text color (`--mantine-color-museum-light-color`): "Where are you starting from?", which opens the position picker. On the 3D map the answer is on the map itself (see Map labels and work outlines → Entrance pins): the picker (`PositionPrompt`, `onMap`) shrinks to its title and "Tap your entrance on the map", with "Scan the QR code by a work" (only where the device can scan) and "Pick the work in front of you". On the 2D plan, on a map without placed entrances and for group guests, the picker offers the entrance the map guessed first and filled ("Start from …"), the other entrances light, then the same two ways; the ghost avatar on the map stands at the guessed entrance under the label "… : start here?". Without a route, the same slot shows an icon (`Navigation`, `MapPinOff`, `MapPinCheck`) with a bold status line and an optional dimmed hint, in a polite live region.

**The One Strip Rule.** Route status and the current direction share one slot in the navigation bar. A new route state becomes a state of the strip, never another banner in the footer.

**"Where are you?" (`PositionPrompt`)** is the strip's `no-position` state, opened: a `MapPinOff` icon in the museum's light color beside the `sm` 700 title, a subtle gray chevron "Hide" (44px hit ring) at the end, one dimmed `xs` line, then the ways to answer, most likely first: one filled `museum.8` round `sm` button per entrance (`DoorOpen`, named as staff named it; "I'm at …" when there is only one), then `default` round buttons for the QR code and search. The answers sit in as many equal full-width columns as fit (`repeat(auto-fit, minmax(min(100%, 10rem), 1fr))`), so short and long labels line up; every button wraps its label and keeps the compact navigation hit area, and the assistant button aligns with the title row. While it is opened the map's overlay leaves out the Scan shutter, the search tool and "Where to?" (each answer is offered once, and the map keeps more room); a tour's "Open next stop" stays. Folded, it is the familiar one-line call, whose tap opens it again. Never a modal: the map stays usable while the visitor decides.

### Logistic directions (`LogisticNotes`, tour page)

The tour author's own directions, which the course specification keeps apart from items: the visit's practical information (entrance, tickets, cloakroom) before the first stop, then, per stop, how to reach it from the previous one (`src/lib/tour-logistics.ts`). In navigation they sit in the tour header, under the stepper, as one `UnstyledButton` row: a 16px `Signpost` then the notes in `xs`, clamped to two lines; tapping opens a Mantine `Modal` "Directions from the tour" with each note as an `sm` paragraph that keeps the author's line breaks. They show only while the route leads to the tour's stop (a destination the visitor picked hides them), and group guests see them too. On the tour page the practical information is a "Before you go" section (`h4`-sized title, `sm` text) between the figures and the actions, and each stop of the timeline carries its note as a dimmed `xs` line led by a 14px `Signpost`.

**The Author-Notes Rule.** The author's notes are text, not a route state: they live in the header, never in the directions strip, so they stay readable while the strip asks for a position (exactly when the first stop's notes matter) and never replace the computed route.

### Assistant button (`AssistantButton`) and voice strip (`VoiceStrip`)

The voice assistant's control: a round Mantine `ActionIcon` with `md` shadow, the dock's voice circle (as tall as the dock's groups; 56px elsewhere). Its fill and icon say whether the microphone is open:

- **off:** `white` with `MicOff`. A tap opts in.
- **loading / thinking:** the button's own loader.
- **ready:** `light` in the primary color (`museum`) with `Mic` and a 1.5px `museum-outline` inset ring. The mic is closed; light, not filled, so the way forward stays the one filled control.
- **listening / speaking:** `filled` with a stop square: a tap stops.

The button never animates. What the assistant hears and says shows in the voice strip, a `Paper` card centred above the bottom row (`role="status"`, polite): a headline ("Listening…", "One moment…"), the visitor's words in quotes, then the reply, with a recorder-style scrolling waveform (`VoiceWave`, canvas, bars from the microphone's loudness or the reply's audio, still under reduced motion and paused in a hidden tab) and a "Stop" button while busy, a Close X after. So "it understood me" never exists only as audio. The button's `aria-label` and tooltip say what a tap does now, `aria-pressed` is true only while listening, and a visually hidden status announces each state.

**The One Wave Rule.** A moving waveform means "voice is flowing" (the visitor's or the assistant's) and lives in the voice strip alone: not a loading state, not a highlight for other controls.

**The Mic-Closed-Looks-Calm Rule.** Only `listening` may look like it is hearing. If a change makes `ready` and `listening` hard to tell apart, the change is wrong.

### Command pills (navigation Spotlight)

With an empty query the Spotlight shows grouped rows of pills, "Nearby" first and then "Quick actions", each under a dimmed `xs` weight-600 heading. A pill is a `compact-sm` `light` `Button` with `radius="xl"`; a locked paid content's pill carries the locked price badge (`xs`) as its right section. Every command the assistant can run is reachable here or in the overlay controls, so voice is never the only way in. Typing switches the Spotlight to ordinary searchable actions.

### Nearby suggestion (notification)

Entering a room that holds off-tour contents shows one Mantine notification at top-center for 12 seconds, titled "Nearby in {room}". The content title (`sm`, weight 600, two lines) comes with the locked price badge when the content is paid, above the object name in dimmed `xs`, then two `compact-sm` actions: a filled "Open" and a `default` "Go there". A newer suggestion replaces the old one instead of stacking.

### Guidance settings and GPS simulator

The settings sit behind a `white`, `radius="xl"`, `lg` `SlidersHorizontal` icon in the control row. It opens a 260px popover of three `Switch`es, each with a one-line plain-language description (voice assistant, speak directions, nearby suggestions), then "Move me on the map" with a dimmed `xs` line saying what it does ("As you walk, from the last work you confirmed") over a full-width `xs` `SegmentedControl` (off / GPS / simulated, the last only in builds with the simulator), with any GPS error in red `xs` text beneath. The simulated GPS is a joystick: a 72px translucent ring (body color at 40%, default border, `xs` shadow) with one solid 28px knob that travels 22px; it walks continuously at up to walking pace and is keyboard-operable (`role="application"`, arrows nudge or walk).

**The Pin-Moves-the-Camera Rule.** The avatar stands at the live position (the confirmed position moved by GPS) and walks there at walking pace; only a new confirmed position moves the camera, so GPS steps never fight the visitor's panning. The route line always leaves from the avatar.

### Map labels and work outlines

- **Map labels** (`MapLabel` in `src/components/pascal/RoomLabels.tsx`, the one way to draw one): DOM text over the 3D map, `sm` bold, never a box: the letters carry a 4-step halo in the body color, so they read over any wall or artwork while hiding only their own strokes. Room names float 2.2m above their floor in the text color (`tracking-wide`); the avatar's "You" floats above its head in the museum color (`museum-8` light, `museum-4` dark) so it never reads as a room. The destination's name ("Stop 2 · …") floats above its flag in the text color, truncated at 12rem (an unnamed exit or service reads "Exit" or "Service", never a sentence fragment). They take no pointer events and stay under the controls layer.
- **Guessed start** (no confirmed position, a route previewed from an entrance): the avatar is a ghost (40% opacity, its label "Are you here?") and the route line is dashed; on the 2D plan the visitor disc fades to the same 40% and the line dashes. A "you are here" that is only a guess must never look confirmed. A group guest, who can't answer, sees the ghost labelled "Entrance" instead.
- **Work outlines** (`WorkOutlines` in the navigation map): every work is outlined in the museum color through Pascal's own outline pass (its hover style, steady, no pulse; edges behind walls hidden), so artworks stand apart from walls and furniture without any custom shader. The work under the pointer and the one open in a panel take Pascal's selection outline (white; its colors are fixed by Pascal). Without WebGPU there is no outline.

**The Fewer-Names-When-Far Rule.** Zoomed out, labels never pile up: `MapLabelDeclutter` (`RoomLabels.tsx`) fades out a room name that would overlap the avatar's or the destination's label, a marker badge, or a room name already shown (first placed wins, a shown name keeps its place over a hidden one so nothing flickers). No clustering: badges and the fixed labels always stay.

- **Entrance pins** (`EntrancePins`, the landing): while the visitor hasn't said where they start (3D map, not a group guest), every placed entrance is a 44px pill button standing 2m above its door (drei `Html`, z 27–29: above every label, under the controls), white with the museum color's text and a `LogIn` icon; the guessed entrance's pin is filled ("Start from …") and the ghost avatar drops its label, which the pin says. When the entrances stand on more than one floor, only the floor in front of the visitor (the guessed entrance's, else the lowest) has pins; each entrance on another floor waits centred on the map's end edge as a **floor chip** (`FloorEntrances`): a Mantine `Button` of the same look (44px, radius xl, `variant="white"`, museum.8 text, shadow lg) with an `ArrowUp`/`ArrowDown` for which way it is and its floor in the label ("North entrance · Floor 1"); tapping it sets the start like a pin. Around them the map steps back under a radial scrim (`.landingScrim`, transparent at the centre, 38% black at the edges, z 15: over the map and its room names, under the pins; no pointer events; fades over 320ms, still under reduced motion). The pins are plain `<button>`s with Mantine's tokens: drei renders `Html` in a React root of its own, outside the MantineProvider, where Mantine components throw.

**The Halo-Not-Box Rule.** Anything written over the map is text with a halo, never a filled pill: a pill hides what stands behind it. The one exception is a control the visitor must press on the map itself (the entrance pins): a button, not a label, shown only while it is the question.

### Reading options and "Tell me more" (content modals)

Two rows of `compact-sm` `radius="xl"` pills bracket a content's body, each pill with a 14px leading icon:

- **Reading options**, above the body: "Simpler" (`Feather`), "More in depth" (`GraduationCap`), "Shorter" (`Clock`, half the length, asked for in seconds), "For children" (`Baby`). At rest they are `default`, chosen ones `filled`, each with `aria-pressed`, in a `role="group"` labelled "Reading options". A pill that cannot apply (already easiest, or too short to halve) is disabled rather than hidden. Caption requests keep a minimum of three seconds. Once one is on, a `subtle` gray "Original" (`RotateCcw`) appears to undo them all. The chosen version takes the body's place under the same title.
- **Tell me more**, after the body: "Tell me more" (`BookOpen`), "Curiosities" (`Lightbulb`), "Its story" (`History`). Once one is open, a `subtle` `compact-sm` "Tell me even more" (`ChevronsDown`) adds the next step under the previous ones (`?step=`), up to four; the steps stay stacked, never replaced. They are neutral `default` at rest and `filled` when chosen. Both rows use `museum.8` with automatic text contrast for the selected state; this does not change the Spotlight's `light` command pills. Object modals get this row too; locked paid contents get neither row.

The text itself is plain paragraphs in the body's own typography, `margin-bottom: sm` between them, with `**bold**` and links as the only marks. A link opens the linked object or content in the tour's modal and keeps the visitor's position; once the text is complete, the linked entities repeat below it as 48px `md`-radius thumbnails over a two-line `xs` weight-600 title (72px wide). Before the first paragraph arrives, three 10px `Skeleton` lines (the last at 70%) hold its place; a failure is one dimmed `sm` line that says to try again in a minute. The container is a polite live region with `aria-busy` while text arrives.

**Listen** (`ContentAudioButton`): a `light` `compact-sm` `radius="xl"` pill with `Volume2` beside the duration chip under every readable content's title ("Listen" → `Pause` "Pause" while playing). While the audio is prepared it shows Mantine's loader in place and stays the same width; when it can't be produced it turns disabled with "Audio not available". It reads the page's language with the same synthetic voice as the assistant and never says so.

**Credits line** at the end of a content page: dimmed `xs` "© holder year · licence", the licence a link to its Creative Commons deed (`src/lib/content-rights.ts`), "All rights reserved" as plain text; above "Last updated".

**The Same-Voice Rule.** Generated text wears the museum's own voice: no chat bubbles, avatars, typing cursor, word-by-word streaming, sparkle icon, "AI" wording or "generated" badge. It arrives one whole paragraph at a time, and only the metadata (`generation` groups in Payload) tells it apart from authored text.

### Rights and visibility fields (content and tour forms)

The content form adds, after the price, a `VisibilityInput`: a labelled `SegmentedControl` "Public / Private" whose description says who will read it. Then a `Group grow` pair of `Select`s, "Rights holder" ("You, the author" or a museum where the author is curator or director) and "License" (disabled with a description when the content is paid, since paid means all rights reserved). A new content ends with one `Checkbox`, the author's declaration that the text is theirs. The tour form takes the same `VisibilityInput` under its cover, then an autosizing "Practical information" `Textarea`, and each stop of its timeline gets an `xs` autosizing `Textarea` "How to get here from the entrance / previous stop" under its title and controls. A new content not written as a tour stop starts with "What is it about?", a `SegmentedControl` labelled like `VisibilityInput` ("A work" / "An artist, style or event"), which swaps `ObjectPicker` for `SubjectPicker`. The object form adds "Wikidata" (`WikidataInput`, an `Autocomplete` of Wikidata items labelled "name · description · Q-id", with a link to the chosen item as its description) and "Inventory number".

### Subject page and work subjects

`/[lng]/subject/[id]` is a `Container size="sm"` reading column: a `light` gray kind badge (Person, Movement or style, Event), the `h1` name, the description, an `sm` link "On Wikidata (Q…)", then "Contents about it" and "Works in the collection" as compact `h4`-sized sections with plain lists of links. Signed-in visitors get a `light` "Write a content about it" `LinkButton` with `FilePlus` at the end, the same as the object page's. In object details the author is a dimmed `sm` line of links ("Raphael · c. 1514–1516") under the name, and movements are `light` gray badges linking to their pages.

### Plan my visit (form and preview)

An ordinary Mantine form, never a prompt: the visitor's editable Interests textarea is the first and dominant field. It autosizes from five rows, caps at 500 characters, and holds the live counter and compact "Dictation" pill inside its lower edge. Example chips insert their text at the caret. The field has the user-approved assistant-ember halo, visible even at rest; focus and recording strengthen it. Recording changes only the compact pill's contents (stop mark, animated voice bars and elapsed time), never into a full-width panel. The recorded words remain editable in the same field. Web Speech interim text is a quiet visual preview when available; MediaRecorder plus /api/transcribe remains the fallback. The remaining constraints follow in a compact group: time, the global-mode museum picker, and step-free route. The existing family disclosure, validation recovery, planning states, and preview behavior are preserved.

The preview leads with the tour's `h1` title and dimmed description, time/stop badges and relevant route/family metadata, then the stops as a `Timeline` (22px bullets, 2px line, `Footprints` per stop, `MapPinCheck` for the last), each with a dimmed `sm` line “object · room · N min read”. A labeled `md` “Reading for” Select follows the stops when planned ages exist; Change / Start the visit share the next row, and the existing Start with a group form is reachable directly below. The local start action deepens the established tour gradient to `grape.9` → `orange.9` for its white label; `TOUR_GRADIENT` itself is unchanged.

Planner and reader descriptions use a relaxed line height (1.5) and pretty wrapping. Their local dimmed variable uses gray.7 in light and gray.5 in dark; planner validation uses red.8 in light and red.4 in dark. These are scoped refinements of Mantine forms, not a new global palette or body type scale. Group name form submission also uses `museum.8` with automatic text contrast.

**The Personal Reader Rule.** A family shares the works and host-led progress; each device chooses its own reader. The preview and group join reuse the labeled “Reading for” Select: Adult is the default, followed by the distinct planned child ages. Its description explains that language and detail change only on this device. Exact age remains in personal URL reading state across stops, versions and further explanations, never in shared group location state.

### Museum switch

The phone tabs' top row reads left to right: the **Artaround wordmark** (xl, weight 800, the brand gradient, linking to the navigator), then two settings with the same gray hairline (`--mantine-color-default-border`) on the page's surface but different shapes, so they tell apart at a glance and neither passes for a blue action. The **language badge** is a 36px circle whose content is the value, the language code in bold (13px, weight 700, tracking 0.04em); a 17px translate mark sits on its top-right corner (gray.1 disc, gray.8 icon, gray.5 ring; dark.5/dark.0/dark.3 in dark), cut out of the badge's edge by a 2px page-colored halo; it opens a searchable list (code tag + native name). Its accessible name is "Language: <name> (<code>)". The **museum picker** is a 36px-tall pill: the 16px `Landmark` in the primary color (the locked museum's own in museum mode), a dimmed 11px label "Museum" over the current scope in bold sm ("All museums" or the museum's name, truncated), and a dimmed chevron; hover tints the surface. Its accessible name is "Museum: <name>". Both keep a 44px touch target through a transparent `::after` 4px past their edge. The wordmark (20px) and the controls (36px) were sized toward each other in live mode, so the brand is no longer outweighed by its settings. Their shapes were chosen in live mode against stacked chips, a merged bar and label tiles; an earlier light-blue museum button read as one of the page's actions. It opens a "Change museum" modal: a search `TextInput` (`Search` icon, autofocused, the shared clear X while it holds text) over one always-visible list of Mantine `NavLink` rows in a 360px `ScrollArea.Autosize`: "All museums" first (gray light `ThemeIcon` with `Globe`, hidden while searching), then every museum (light `ThemeIcon` with `Landmark` in that museum's own color, blue when it has none, name over the city as `description`). The current choice is `active` with a trailing `Check`; the switching row shows a 16px `Loader`. Below a `Divider` labelled "or", the developer path: a `subtle` gray `compact-sm` "Import a config file" (`FileUp`). Problems show as one orange `Alert` under the list. In museum mode every list in the app is scoped (search, marketplace, profile carousels, "tours with this content", Plan my visit); the tabs remount on a switch so client-side searches fetch again.

### Sharing and QR codes (`ShareButton`, printable sheets)

Tours, objects, contents, museums, subjects and author profiles share one share dialog: a `default` `ActionIcon` with `Share2` (`lg` at the trailing edge of the title row on tour, museum and subject pages, top-aligned so a wrapping title keeps it beside its first line; on a profile at the trailing edge of the identity row, centred on it, under the owner's "Sign out"; `xs` among the section's owner actions on object and content pages, where only the museum's staff see it), opening a centered `Modal` titled "Share" with "Scan to open this …" ("this page" for a subject, "this profile" for an author), Back closing it rather than the page (`useCloseOnBack`), the code at `min(70vw, 280px)`, the item's title in dimmed `sm` under it, and a full-width `Share link` button (`Share2`). The button opens the system share sheet when the browser has one, the clipboard otherwise ("Link copied"); a dismissed sheet stays quiet and a failed share says so in red. The link and the on-screen code are the plain, language-free URL. For the museum's staff (curator or director) a dimmed `xs` note says the downloaded code opens the app in this museum, then three downloads: a `filled` `compact-sm` "Download printable PDF" (`FileText`) and two `light` ones, SVG and PNG (`Download`). They are links to `/api/qr-sheet`, which builds them on the server, adds `?museum=<id>` and checks the right. On a museum's own page the staff (curator or director) get the same downloads for the museum's code, an entrance poster whose PDF is titled with the museum alone; subjects and profiles belong to no museum and are never printed. The museum page also offers staff a `subtle` `xs` "Print the QR codes of all objects" (`QrCode`) beside Staff.

The PDF is quiet and printable, not branded: Noto Sans (every app language, Greek and Cyrillic included), the museum name in gray `11pt` above a 9 cm code, the title in bold `20pt`, one line "Scan with your phone camera…", "ArtAround" small at the foot (A5). The museum sheet is A4 labels in two columns, each a 4.4 cm code beside its object's name, framed by a dashed cut line.

**The Black-Code Rule.** QR codes are black on white with a 4-module quiet zone, error correction Q when printed, and never wear the museum color or a gradient: cameras read contrast, and a code must still scan in a dim room.

### Museum-mode offer (`MuseumModeOffer`)

When a visitor arrives from outside the app (a code on someone's screen, a shared link) on a tour, object or content of a museum the app isn't locked to, one quiet hairline row (`Paper withBorder`, `md` radius) leads the page: a dimmed `Landmark`, "Are you at {museum}?", a `light` `compact-sm` "Use the museum's app" that wraps under the question when the row is narrow, and a small X ("Not now"). It is an offer, never a switch: only printed codes switch by themselves. It never shows while browsing inside the app, and "Not now" hides it for that museum for 30 days (`localStorage`).

### Group tours (waiting room, group pill, locked modal, quiz board)

Same Operate restraint as the planner: one centered `Container size="xs"` column, Mantine defaults, no new color.

- **Join and start:** "Start with a group" is a `default` button with `UsersRound` beside "Start Tour" only when the visitor may start the tour. The server checks the host's paid-stop access before creating a room; an existing waiting room rechecks access before showing the host's start control, and offers "Review tour access" when it is no longer available. The join page asks one thing, "Your name" (`@mantine/form` with the API's zod schema), remembered on the device. "Joining a group?" is the group code field (see Inputs / Fields → Group code), on the navigator home, the tour's start page and the group-ended page. The "Start with a group" modal opens with one dimmed `sm` line on what leading means, then the name field and the `Checkbox` "See everyone's quiz results" (with a description; off by default), then a full-width "Open the group". The join page shows the tour heading, "{host} invited you to visit this tour together.", a dimmed `sm` notice "{host} will see your score…" only when the host chose to see results, an orange light `Alert` when the visitor is already in another group, then the name form with "Join the group".
- **Waiting room:** the tour's 64px `md`-radius thumbnail beside its `h2`-sized title; then "Group code" (dimmed `sm`) over the code in **monospace 40px weight 700, 0.12em tracking**, the one monospace use, because the code is read aloud and copied letter by letter. The host gets a `Group grow` pair of `default` buttons ("Share link", "Show QR code" opening a centered QR modal), the member list between dividers, and the `md` filled "Start the tour" (`Play`) only while currently entitled; otherwise the host sees the purchase-review link. The `subtle` red "End the group tour" remains available. Guests see a dots `Loader` with "Waiting for {host} to start the tour" (or "{host} is not connected right now") and a `subtle` gray "Leave the group". Before connecting, an `xs` `Loader` and "Connecting to the group" stand in for the member list. Once started, the host's button reads "Back to the tour".
- **Group ended:** an unknown, mistyped or ended code gets a centered `h2`-sized "This group has ended", a dimmed line ("Ask for a new code, or visit the tour on your own."), the group code field to type the new code, and a `subtle` "Back to the navigator". Every device in an ended group gets a Mantine notification "The group tour has ended".
- **Requests (host only):** in the group panel, under the member list, a weight-500 `sm` "Requests" over one block per guest who asked something: the name with a `light` `sm` circle count, then one dimmed `xs` line per stop ("Stop 3: Easy wording, Shorter"). Guests see one dimmed `xs` line instead: "{host} sees what you ask for…".
- **Member list:** `sm` `Avatar` with initials (`color="initials"`), the name, a dimmed "(you)" on one's own row, and a `light` `sm` "Host" badge pushed right; a weight-500 `sm` count line above ("2 in the group"). A polite live region.
- **Group pill:** beside the tour title in the navigation header, a `light` `compact-sm` `radius="xl"` button with `UsersRound` and the head count; orange while the host is not connected (guests only), a 12px loader while connecting. It opens the "Your group" modal: members, the host's share pair, and End or Leave.
- **Locked guest modal:** the host's content modal without close button, Escape or outside close; a divider and a footer row with the dimmed `sm` status "{host} will continue when ready" and a `subtle` gray `compact-sm` "Leave the group". Reading options and "Tell me more" stay usable.
- **Host's quiz board:** `h2`-sized "Your group is taking the quiz" (then "Quiz results", or "The quiz is over" when scores are private) over the dimmed tour title, a weight-500 tabular "N of M finished" over the quiz's gradient `Progress`, then one row per guest: avatar, name, and at the end a dimmed tabular "1 of 2 answered", a green `Check` "Finished", or the bold score "1 of 2" with an "Answers" link to that guest's result page. Scores show only when the host ticked "See everyone's quiz results" (a `Checkbox` under the name in "Start with a group"); otherwise the dimmed line "Scores stay private: each person sees only their own." sits under the title and rows end at "Finished". The fixed footer holds one full-width `md` action: filled "End the quiz" (confirmed), then `light` red "End the group tour".

**The Follow-the-Host Rule.** In a group, guests never get a control that would move them away from the host (steps, destinations, "go to" commands, scanner, position); they keep every control that only changes how they read or move (language, reading options, Tell me more, wheelchair route). Hide such controls; don't disable them. This covers the stepper (read-only progress), the step modal's "Go to next step", the object actions, the directions strip's "Take the quiz", and the quiz's "Back to the map".

### Sign-in and sign-up (`src/components/auth/`)

Plain forms in the planner column (see Layout → Auth screens), nothing bespoke.

- **Fields:** Mantine `TextInput`/`PasswordInput` with required asterisks and the right `autoComplete`. Sign in asks one identifier, "Email or username". Sign up asks first and last name (side by side from `xs`, stacked on phones), username (with the hint "This is how other explorers will see you."), email, password (hint "At least 8 characters.") and confirm password. Validation is per field, inline under the input, on submit.
- **Server errors:** Payload's own message ("The email or password provided is incorrect.") in one orange `Alert` right above the submit, as in the planner.
- **Cross-link:** a centered `sm` row under the submit ("New to ArtAround? Create one" / "Already have an account? Sign in") that carries `?next=` along.
- **Profile sign out:** a `light` red `xs` button with a trailing `LogOut` (pointing out, after the word) at the top-right of the profile header, level with the name (identity left, account action right); red reads as "leave" at a glance. It shows `loading` and returns to the navigator. The profile stacks its identity block (avatar, name, @handle, badges) tight and separates it, the bio and the tabs with `xl` gaps.
- **Your museums** (`/[lng]/my-museums`, private): reached only from the owner's profile, where a grape `light` "Your museums" button (leading `Landmark`, trailing `ChevronRight`) sits under the badges when they hold any museum role. A `Container size="md"` column: the `h1`-sized title with the museum count beside it (dimmed, tabular; in words for screen readers) and a dimmed one-line explanation, then a list, not cards or covers: a curator may hold many museums, so every row keeps one anatomy in one place. One column at every width (two would zig-zag the role order across columns). More than six museums add a search field by name or city (`MuseumSearch`): its query lives in the URL (`?q=`, replaced), so a trip to a museum's map and back keeps it; a dimmed "n of N" under the field is a polite live region always mounted; no match shows "No museum matches" with a `subtle` "Clear the search". The museum the app is locked to (museum mode) comes first, with a `light` `sm` "You are here" badge (`MapPin`) before the role line. Each row, divided by the default border, is a two-column grid: the museum's tile, then the `h2` sized `h4` name link, which ends in a dimmed `ChevronRight` so it reads as tappable on a phone, over a dimmed "role · city" line (and, for a director whose museum has no color yet, a "Give the museum its color" link to the museum page's Info tab, `?tab=info`); the tools take a line of their own under both on phones and under the name from `md`. The tile is the one place the museum's color lives: a 64px `lg`-radius `Avatar` with its photo, else its initials `filled` in its shade 6 (at least 4.5:1 with white by the palette's rule) or, without a color, `light` in Mantine's per-name `initials` color limited to `NEUTRAL_INITIALS_COLORS` (`src/theme.ts`: indigo, violet, pink, gray, hues that mean nothing else in the app: never Navigator green, content teal, tour grape, paid orange, red or blue). The role icon (`MUSEUM_ROLE_ICON`: `Landmark` director, `Palette` curator, `BadgeCheck` verified creator) sits on its corner in a bordered `default` 24px `ThemeIcon`, as the profile avatar's status does; the tile repeats the name's link, so it is out of the tab order and hidden from assistive tech. The tools follow one rule and stay neutral on every row, so a long list is one system rather than a rainbow: the role's main work is the one filled `light` gray `sm` (36px) button (a fill, since an outline reads at 1.5:1 on the page) (Edit map for staff, New tour for a verified creator), the others gray `subtle` `sm` buttons (Staff, and "QR labels" with a trailing `Download` and "(PDF download)" for screen readers; New content, opened on that museum), `xs` apart; the row wraps where a language's labels need it, nothing is tuned to one screen width. They form a `role="group"` named by the museum's heading, not a landmark per row. Directors first, then curators, then verified creators, by name within a role. Without any role, a dashed slot explains who adds you to a museum's staff, with nothing to click. Profile badges name each staff museum with its role's icon and "Director at …" / "Curator at …" in the tooltip.

### Checkout (Stripe sandbox)

- **Landing pages:** see Layout → Checkout landing pages. Success never trusts the redirect: it states what the purchases collection says. "Payment received" when the bought tour or content is owned, "Payment not confirmed yet" (it unlocks when Stripe confirms) otherwise, "Sign in to see your purchase" for a signed-out visitor. A Stripe reference, when present, is a dimmed `xs` line.
- **Checkout errors** stay where the action was taken: red `sm` text with `role="alert"` under the button that failed (the modal's "Buy all", `BuyButton`), never a page change.
- **Sandbox shop (`/[lng]/stripe-test`)** is a developer harness, not a product pattern.

### Media card (`DetailCover`, `PictureLightbox`, `ModelViewer`)

The one way a document's pictures and 3D model are shown at the top of its detail page; calm, the picture leads and the controls stay small.

- **Picture:** the first picture at the cover size, fetched with high priority (it is the page's largest paint); tapping it (`cursor: zoom-in`, "Open photos") opens every picture in `PictureLightbox` (`@mantine/lightbox`: swipe, zoom, thumbnails and arrows only with several pictures, all labels translated). Closed, the lightbox renders nothing; its code (`PictureLightboxDialog`) loads on the first open. It draws the original file; everything else draws a generated size, related-content rows included.
- **Controls:** bottom-right inside the card, `compact-sm` `white` buttons in dark text with a trailing icon: "Photos · N" (`Images`, tabular count) with more than one picture, and, when the object has a model, a "3D" toggle (`Box` cube icon) that becomes "Photo" (`Image` icon) with `aria-pressed`. They follow The Overlay Opt-In Rule, so the canvas below stays draggable.
- **3D view:** `ModelViewer` replaces the picture in the same card and height. React Three Fiber with drei, loaded only on the first press of "3D" (`React.lazy`, not `next/dynamic`). The model sits on a neutral **stage**: a radial gradient behind the transparent canvas (gray.0 to gray.3, dark.5 to dark.8 in dark), a soft contact shadow under it, plain hemisphere and two directional lights, no HDR environment. `CameraControls` orbit with one finger or the mouse and zoom with a pinch or the wheel, damped, distance-capped and stopped above the floor; the model is centred standing on the floor and fitted to the card, refitted when the card resizes. A Mantine `Loader` waits over the canvas while it loads; no WebGL or a broken file shows a dimmed sentence instead.
- **In modals:** `lightbox={false}`: the picture is not a button and "Photos" is hidden, because a full-screen viewer over a modal stacks two layers; the 3D toggle stays.

**The Generated Size Rule.** Upload collections generate a `card` (480px) and a `cover` (1280px) size, never enlarged (`src/fields/imageUpload.ts`). Read pictures with `PICTURE_SELECT` and draw them with `pictureSrc(picture, 'card' | 'cover')` (`src/lib/picture.ts`), which falls back to the original. Only the lightbox draws the original.

### Motion and small playful exceptions

- **Global search:** a four-second `BorderAnimate` cycle around the field, the navigator home's one moving accent.
- **Tour deck:** stacked selection with a 500ms transition. Hover (fine pointers only), keyboard focus or a press on the front card moves its "go" button 4px right (280ms, `cubic-bezier(0.22, 1, 0.36, 1)`, quicker back) and lets the picture lean in by 4% over 700ms; a press also squeezes the button to 94%. The active page dot stretches in 220ms. Reduced motion keeps everything still.
- **Navigator hero:** still. The title carries the page by size, not motion; the former `TypeWriterText` tagline (cycling colored words, a blinking cursor) was removed as a second competing effect.
- **Tabs:** the active indicator moves rather than jumping.
- **Added paragraphs:** each "Tell me more" or version paragraph settles in once, 420ms `cubic-bezier(0.16, 1, 0.3, 1)`, from 0 opacity and 4px lower; off under reduced motion. One entrance per paragraph, never per word.
- **Assistant button:** the only continuously animated element during navigation, and only while the mic is open (the rings) or a voice plays (the halo). Its motion encodes state (see Assistant button) and stands still under reduced motion.

These are observed prototype choices, not blanket motion requirements. Prefer `prefers-reduced-motion`-safe behavior and Mantine `motion-*` variants where available; refine them for clarity and performance before treating them as polished patterns.

Two files in `src/components/ui` (`shine-border.tsx`, `orbiting-circles.tsx`) exist but are imported nowhere. They are unadopted candidates, not part of the system; adopt or delete them deliberately rather than treating their presence as endorsement.

**The Museum Address Rule.** Use one Mantine address autocomplete with the provider's full postal label. Derive structured city from the selection; expose City only in the manual-location disclosure. Reuse MuseumLocationMap for public information and the editor draft, with a bounded one-pin map, readable address and recovery link. Save address and geographic point together. This extension adds no global tokens; existing Mantine fields and shared FormActions remain the design-system primitives.

## Do's and Don'ts

### Do:

- **Do** use Mantine as the main visual foundation for visitor and staff task controls.
- **Do** preserve an approachable feel for casual museum visitors.
- **Do** keep the four namespaces distinct, and use semantic Mantine variables (`--mantine-color-*`) rather than hardcoding light surfaces.
- **Do** confine playfulness to small named components where it helps discovery or feedback (see The Scoped Playfulness Rule).
- **Do** keep content meaning available through labels and icons as well as color (see The Triplet Rule).
- **Do** use the `museum` color (or no color) for the common action, so museum mode re-skins it; use `ACCESSIBILITY_COLOR` for anything that says "accessible", and plain `blue` only for markers (see The Museum Primary Rule).
- **Do** keep QR codes black on white and build printed ones only through `/api/qr-sheet` (see The Black-Code Rule).
- **Do** preserve explicit position confirmation, shareable modal URLs, and the Overlay Opt-In pattern when touching navigation.
- **Do** source every museum-marker color and icon from `markers.ts` (see The Single Marker Table Rule).
- **Do** pair paid orange with a `Lock`/`ShoppingBag` icon and a price or label, and keep navigation available beside any unlock action.
- **Do** give every assistant capability a non-voice path: a command pill, an overlay control, or the directions modal.
- **Do** show route states inside the directions strip, and transient guidance as top-center notifications.
- **Do** offer generated help as named buttons, form fields and voice commands, and keep its state in the URL.
- **Do** improve prototype inconsistencies, accessibility, and responsive behavior while preserving the intended feel.
- **Do** put a focused task's single forward action full-width in the 64px footer below `md`, with the content inside `AppShellMain`; from `md` put outcome and summary actions inline, and keep the footer only for step flows (see The Thumb-Reach Rule).
- **Do** gate every desktop change at `md` and leave the phone layout as it is (see The Below-md-Unchanged Rule).
- **Do** keep the navigator's three ways in (search, the two start blocks, the group form) on a phone's first screen; let the space above the title give way first, and scroll rather than shrink their text.
- **Do** stick panes at `var(--site-pane-top)` and bound them with `var(--site-pane-height)`, and offset in-page sticky headers by `var(--site-header-height, 0px)`, so they sit under the site header on desktop and at the top on phones. Don't rewrite the calc inline: a bare `2 *` in a Mantine style prop becomes rem and breaks it.
- **Do** build desktop detail pages as two Mantine `Grid` panes in the 1140px width, with the media or summary pane sticky where the other one scrolls; a page whose text is the point (content) keeps its reading column instead.
- **Do** grade answers with color + icon + word, and keep graded options readable rather than disabled-gray.
- **Do** state a chart's finding in a sentence first, and color only the viewer's own series (see The Highlight-One Rule).
- **Do** build sign-in, sign-up and checkout outcomes from the existing planner column and focused-task patterns rather than new chrome.
- **Do** show a checkout failure as text under the control that started it, and return the buyer to where the purchase began.
- **Do** open a detail page with its `DetailCover`, and let it carry the pictures (lightbox) and the 3D model; draw pictures at a generated size (see The Generated Size Rule).

- **Do** keep the navigator home to at most two discover rails, each named by what it holds; browsing every collection is the marketplace's job.

### Don't:

- **Don't** treat every prototype measurement, gradient, or animation in this file as an immutable brand requirement.
- **Don't** turn ordinary forms and navigation into continuously animated showcases.
- **Don't** confuse Mantine tokens with the separate Pascal/editor CSS-token layer.
- **Don't** promote the assistant's rings, the planner's ember or the voice aura into a global motif, background, accent color, or loading treatment.
- **Don't** draw the GPS estimate like the confirmed position, or add a compass: the map is always north-up.
- **Don't** give group guests a disabled step or destination control; hide it (see The Follow-the-Host Rule).
- **Don't** label generated text or tours as AI, add sparkles, chat bubbles or a typing effect, or open a free prompt box (see The Same-Voice Rule).
- **Don't** present planned product capabilities or unverified accessibility compliance as implemented design evidence.
- **Don't** treat the unused `shine-border`/`orbiting-circles` primitives, or the hardcoded search copy, as settled design.
- **Don't** show disabled edit or delete controls to viewers who lack permission; omit them (see The Edit-In-Place Rule).
- **Don't** wrap quiz review items or result sections in cards; use spacing, compact headings and dividers.
- **Don't** add axes, grids or tooltips to small visitor-facing charts unless the reader needs to look up exact values.
- **Don't** treat the `stripe-test` sandbox shop as a product pattern, or say a purchase is unlocked before the purchases collection confirms it.
- **Don't** add another bottom-navigation entry until the 390px row stops truncating its labels.
- **Don't** open the picture lightbox from inside a modal, or build a separate gallery beside the cover.
- **Don't** show the site header on immersive surfaces (map navigation, scanner, map editor), or a second copy of the tabs' top row or bottom bar from `md`.
- **Don't** dim or scroll-lock the map behind a contextual panel on desktop; dock it beside the map.

<!-- Extraction sources: src/theme.ts (empty createTheme); src/app/[lng]/(frontend)/globals.css and layout.tsx; src/app/[lng]/(frontend)/(tabs)/{layout.tsx,NavBar.tsx,navigator/NavigatorPage.tsx}; tour/[id]/navigation/[stepId]/{TourNavigation.tsx,TourProgress.tsx}; src/components/mantine/{ArtaroundTabs,DifficultyBadge,DurationBadge,ArtAroundGlobalSearch,ToursCarousel,ContentsCarousel,ObjectsCarousel,TypeWriterText}.tsx; src/components/pascal/{museum-creation-toolbar,object-catalog}.module.css; src/components/agents-ui/agent-audio-visualizer-aura.tsx; src/components/ui/{shine-border,orbiting-circles}.tsx; Storybook docs for ArtaroundTabs, DifficultyBadge, ToursCarousel, ArtAroundGlobalSearch; package.json (Mantine 9.6.3, Tailwind v4, shadcn). Rendered navigator, tour carousel, and dark tabs were inspected in the prior pass; this refresh verified claims against source. 2026-10-19 merge: added src/components/editing/*, src/components/pascal/{MuseumServicesToolbar,MuseumServicesPanel}.tsx and their module CSS, src/lib/pascal/museum-plugin/markers.ts, (tabs)/NavBar.tsx (account + My museums), TourPage paid/locked treatment, ContentDetailsModal locked notice, MuseumPage owner actions and service avatars, TourProgress entrance step. 2026-10-19 extract: SearchResultCard/SearchResultsGrid and PLACEHOLDER_IMAGE consolidated from the three *SearchResults lists and five inline placeholder URLs. Tokens in theme.ts/globals.css were unchanged (only the @mantine/tiptap stylesheet import was added). 2026-10-19 merge (guidance, d8d9584): src/components/assistant/{AssistantOrb,NavigationAssistant,CrystalizedBall}.tsx; tour/[id]/navigation/[stepId]/{TourNavigation,DirectionsBar,NavigationSpotlight,GuidanceSettings,GpsSimulator,MuseumMap}.tsx and use-nearby-suggestions.tsx; src/components/mantine/LockedPriceBadge.tsx. 2026-10-20 merge (expansions, planned tours, museum mode): src/components/expansion/{ContentExpansion,ContentVersion,ExpansionText}.tsx and ContentExpansion.module.css; tour/plan/PlanVisitPage.tsx; src/components/mantine/MuseumSwitch.tsx; (tabs)/{layout.tsx,navigator/NavigatorPage.tsx}; rendered at 390px and 1280px through tests/e2e/content-expansion.e2e.spec.ts screenshots. 2026-10-20 merge (group tours): src/components/group/*, room/[code]/GroupRoomPage.tsx, tour/[id]/quiz/GroupQuizBoard.tsx, navigation/[stepId]/NavigationModal.tsx; rendered at 390px through tests/e2e/group-tour.e2e.spec.ts screenshots. 2026-10-20 merge (quiz, PR #1): tour/[id]/quiz/{TourQuiz,QuizContentDrawer}.tsx, quiz/result/[token]/QuizResult.tsx (+ stories), navigation/[stepId]/{TourProgress,TourNavigation,DirectionsBar}.tsx; @mantine/charts 9.6.3. 2026-10-20 merge (login branch): src/app/[lng]/(frontend)/(auth)/{layout,login/page,signup/page}.tsx, src/components/auth/{LoginForm,SignupForm,SignOutButton}.tsx, (tabs)/NavBar.tsx (avatar account menu), tour/[id]/TourPage.tsx (PurchaseModal checkout), checkout/{success,cancel}/page.tsx, stripe-test/page.tsx, src/components/payments/BuyButton.tsx; rendered at 390px and 1280px with a seeded local database. 2026-10-20 free navigation: museum/[id]/navigation, TourNavigation free scope, NavigationSpotlight tour pills, MuseumPage/content page CTAs, TourPage gradient start; rendered at 390px and 1280px. 2026-10-20 search and paid contents: ArtAroundGlobalSearch ResultRow, src/components/payments/{ContentUnlock,UnlockContentButton}.tsx, content page and navigation modals, tour/[id]/TourQrButton.tsx (QR button beside the title, opening the tour URL as a QR modal). Then conformed to this file: auth screens moved to the planner column (no card), checkout pages to focused task pages, account entry named by its visible name. 2026-10-29 merge (media): src/components/mantine/{DetailCover,PictureLightbox,PictureGrid,ModelViewer}.tsx (+ DetailCover stories), src/components/editing/CoverImageInput.tsx, src/fields/imageUpload.ts, src/lib/picture.ts; MuseumGallery removed; extract folded the lightbox open state into PictureLightbox's `index | null`; rendered at 390px on the object, museum and tour pages. 2026-10-30 simplify: PictureLightbox owns its lazy load (PictureLightboxDialog.tsx), the cover image is high priority, related-content rows draw through pictureSrc. 2026-10-29 desktop adaptation (brief .impeccable/surfaces/src-app-lng-frontend-layout-tsx.md): src/components/navigation/{SiteHeader.tsx,SiteHeader.module.css,nav-shared.tsx}, src/lib/site-chrome.ts, globals.css (--site-header-height), the two-pane detail pages, search pages, scan.module.css, checkout/CheckoutOutcome.tsx, museum/[id]/navigation/{TourNavigation,NavigationModal,NavigationSpotlight,TourProgress}.tsx and navigation-desktop.module.css, EditableSection hideTitleFrom, SearchResultCard href; rendered at 390px and 1280px. 2026-11-02 merge of db-populate: desktop rules re-applied over DetailCover (museum, object, tour), ActionFooter, the profile-link account entry and the museum-scoped navigation URLs. 2026-11-02 simplify + extract: --site-pane-top/--site-pane-height (globals.css), nav-account.ts (toNavAccount), TourNavigation SIDE_SPAN (responsive GridCol span instead of a CSS override), navigation-desktop.module.css without doubled-class overrides (Mantine and Tailwind are layered), ActionFooter inlineFrom/inlineProps replacing the per-page inline copy (tour, content, checkout); verified at 390px and 1280px. 2026-11-02 museum theme + QR (shape brief): src/theme.ts (`museum` primary color, ACCESSIBILITY_COLOR), src/lib/{museum-color,museum-palette,museum-theme,museum-cookie,qr-museum}.ts, src/lib/qr-sheet.tsx, src/app/api/qr-sheet/route.ts, src/proxy.ts, src/collections/Museums.ts (brandColor, palette), src/components/{QrCodeButton,MuseumModeOffer}.tsx, src/components/editing/forms/MuseumAppearanceForm.tsx, MuseumSwitch row colors; rendered at 390px and 1280px with a yellow (#fab005 → #aa6400) and a navy (#1b2a4a) museum, the color form, the QR dialog, the offer and the PDFs. 2026-11-03 one-screen navigator home: (tabs)/{layout.tsx,navigator/NavigatorPage.tsx} (StartVisual, CARD_BODY_CLASS, fit-screen spacer), globals.css variants from-sm/from-md/below-md/fit-screen; the Mantine-first, Tailwind-for-responsive rule; extract found no pattern used 3+ times (StartVisual and the start card appear twice, both on the home); rendered at 412×580, 412×625, 412×839, 768×1024, 800×400 and 1280×800.  2026-11-04 merge (requirements 18-33): src/components/mantine/{ContentAudioButton,DurationBadge,ObjectDetailsModal}.tsx, src/components/editing/{VisibilityInput,WikidataInput}.tsx, editing/forms/{ContentFields,ObjectMetadataForm,TourForm}.tsx, src/components/group/GroupRequests.tsx, GroupBadgePanel.tsx, content/[id]/ContentDetails.tsx (credits line, Private badge), tour/[id]/TourPage.tsx (Private badge), subject/[id]/page.tsx, expansion/{ContentExpansion,ContentVersion}.tsx; tokens unchanged; verified through stories (no new rendered screenshots: visual tests need approval). 2026-11-05 merge (logistics, subject contents): museum/[id]/navigation/{LogisticNotes,TourNavigation}.tsx, tour/[id]/TourPage.tsx, editing/forms/{TourForm,ContentForm}.tsx, editing/ObjectPicker.tsx (NamePicker, SubjectPicker), subject/[id]/page.tsx; tokens unchanged; extract found nothing to move (the Signpost note appears in two different shapes: a tappable header row and a timeline line); rendered at Pixel 7 size through Playwright screenshots. -->
