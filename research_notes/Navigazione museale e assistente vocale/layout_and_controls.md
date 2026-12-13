# Layout and control hierarchy for full-screen map navigation screens (outdoor and indoor/museum), mobile and desktop web

Context: redesign of an indoor museum tour-navigation screen whose current chrome is a full-width top header (tour title, progress bar, stepper), a full-width bottom bar (current direction + voice-assistant button), a row of service pills under the header (restrooms, exits, cafe, wheelchair route) and scan QR / search / settings buttons at the bottom. Complaints: full-width bars with narrow centered content look bad on desktop; services should be a vertical column of colored icon buttons at bottom-left; all buttons look the same.

Research method note: m3.material.io and developer.apple.com HTML pages are JS-rendered and returned no text to the fetcher; Material guidance was taken from developer.android.com (Compose docs that mirror M3) and secondary coverage (9to5Google), Apple HIG from its JSON data endpoints. Many consumer-app layout details are not documented in text anywhere; where only secondary reporting exists this is said.

## 1. Mobile: how leading map/navigation apps arrange the instruction card, bottom sheet and floating map controls

### Takeaway

The converging pattern (Google Maps 2024-2025, Android Auto navigation template, Navigation SDK) is: a floating (not edge-to-edge) instruction/input card at the top, a non-fullscreen bottom sheet holding trip summary and mode/actions within thumb reach, and a small set of map-only tool buttons floating at the side edge that appear contextually (recenter only after panning, compass only when rotated). Primary content and actions go to the center/bottom; secondary actions along the edges; tertiary behind menus.

### Cited Findings

- Google Maps' 2024 directions redesign: the top search UI "no longer goes edge-to-edge" and becomes a floating panel just for entering addresses (less clutter); the travel-mode carousel moved to the bottom of the screen "where it's easier to reach"; the bottom panel is no longer fullscreen so more map stays visible; place sheets are not fullscreen and leave a sliver of map at the top to keep context, with close/share at top-right — [9to5Google, Feb 2024](https://9to5google.com/2024/02/07/google-maps-directions-search-redesign/)
- Google Maps iPhone (Mar 2025): a sheet-based redesign replaced most fullscreen UIs; listings close with an "x" in the sheet corner; the mode switcher moved to the bottom for reach — [9to5Google, Mar 2025](https://9to5google.com/2025/03/07/google-maps-iphone-sheet-redesign/)
- Google Maps Android (Apr 2025, v25.16): minimized sheets dock with the bottom bar and the map layer stays usable — [9to5Google, Apr 2025](https://9to5google.com/2025/04/24/google-maps-sheet-redesign-android/)
- Google Maps Android directions overview (Mar 2025, v25.13.06) adds a trip-details overview including arrival time — [9to5Google, Mar 2025](https://9to5google.com/2025/03/31/google-maps-directions-redesign/)
- Google Navigation SDK: the compass appears top-right only under certain conditions; tapping it toggles tilted vs overview camera. The recenter button appears only when the user scrolls the map and disappears when tapped to recenter — [Google Navigation SDK for iOS, controls](https://developers.google.com/maps/documentation/navigation/ios-sdk/controls?authuser=4)
- Navigation SDK for iOS exposes the turn card, ETA card and buttons as separate Google-provided components positioned by a layout delegate, i.e. the navigation chrome is a set of separate floating components, not one bar — [Customize the navigation layout](https://developers.google.com/maps/documentation/navigation/ios-sdk/customize-layout)
- Google Maps phone navigation help: "At the top right, tap Sound" (three states: mute, alerts only, unmuted); "On the right, tap Report" — [Google Maps Help, Use navigation](https://support.google.com/maps/answer/3273406?hl=en)
- Android Auto navigation template (Google's own design spec for driver apps): a routing card with travel estimate, an action strip at the top and a FAB at bottom right during active navigation; the map action strip should hold "only buttons related to map interactivity (for example, compass, recentering, or 3D mode)" — [Android for Cars, Navigation template](https://developers.google.com/cars/design/create-apps/apps-for-drivers/templates/navigation-template?authuser=0)
- Steven Hoober's observational research (1,300+ people, 2013): 49% one-handed grip, 36% cradled, 15% two-handed; 75% touch with only one thumb. Hoober heuristics: people look at and touch the center of the screen, so keep key content and actions centered; secondary actions along edges; tertiary behind menus; users preferred to move content to the center to tap it. Corners (bottom corners and top-right for right-handers) are least accurate — [Addy Osmani, Touch-friendly design (2020)](https://addyosmani.com/blog/touch-friendly-design/); [UXmatters, Hoober 2013](https://uxmatters.com/mt/archives/2013/11/design-for-fingers-and-thumbs-instead-of-touch.php); [Smashing Magazine, Thumb Zone (2016)](https://smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users). Older research (2013-2020), flagged as such; Osmani argues the classic "Thumb Zone" map is oversimplified because grips change with task.
- Apple HIG Maps: "Keep the map interactive. Noninteractive elements that obscure the map can interfere with people's expectations"; for a card pulled up from the bottom, place the Apple logo/legal link 10 pt above the card's lowest resting position (i.e. Apple assumes bottom cards with resting detents) — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)
- Apple HIG Maps: custom controls on maps need enough contrast with the map ("a thin stroke or light drop shadow", or blend modes on the map area) — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)
- Mappedin Web (indoor): the mobile UI uses a directions drawer (release-note fix: tapping the Blue Dot during wayfinding keeps "the directions drawer" open instead of switching to the current-location card); step-by-step directions with travel time and clickable steps that highlight the path segment — [Mappedin enterprise docs (llms.txt)](https://developer.mappedin.com/llms-enterprise-apps.txt); [Mappedin Web redesign blog](https://www.mappedin.com/resources/blog/product-101-mappedin-web-redesign/)

### Inferences

- For the museum screen on mobile: the current direction ("turn left after the Caravaggio room") is the glanceable instruction and belongs in a floating card at the top (Google turn card pattern); tour progress/next stop/ETA belongs in a bottom sheet with a peek state (the "ETA card" equivalent), with the primary action (e.g. "I'm here"/next stop, voice assistant) inside the sheet, within thumb reach.
- Map-tool buttons (recenter, floor picker, compass/north-up) should be small, uniform, floating at the right edge, and shown contextually (recenter only when the user has panned), matching the Navigation SDK behavior.
- Neither the top card nor the bottom sheet needs to be edge-to-edge: Google explicitly moved away from edge-to-edge top UI in 2024.

### Gaps

- No primary text source describing exact current positions in Waze, Citymapper, Apple Maps iOS navigation or Google Live View; these are known mainly from screenshots, which I could not inspect. (From general knowledge, unverified here: Apple Maps and Waze also put the maneuver banner at top and ETA/arrival + end-route action in a bottom card.)
- No Pointr/Mapsted UI documentation found in text form.

## 2. Desktop/large screens: floating panels vs edge-to-edge bars, side panels, max widths

### Takeaway

Guidance for expanded windows favors placing secondary/supporting content in a side pane (about 30% width on expanded, bottom sheet on compact) or in floating components bounded by their content, not in full-width bars. Material's docked (full-width) toolbar is reserved for global actions repeated across pages; contextual actions over content belong in a floating toolbar, which can go vertical on large screens. Apple shows full place cards as popovers on iPad/Mac and as sheets on iPhone.

### Cited Findings

- Material canonical "supporting pane": the primary area takes "typically about two thirds" of the window; on compact width "place the supporting content below the main content or inside a bottom sheet"; on medium width split equally; on expanded width "give 70% of the space to the main content, 30% to the supporting content". Supporting content is meaningful only in relation to the primary (e.g. tool palettes next to an editor) — [Android Developers, Canonical layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts)
- Material canonical "list-detail": expanded width shows list and detail side by side; medium/compact show one at a time — [Android Developers, Canonical layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts)
- M3 Expressive toolbars (May 2025): docked toolbar "spans the full width of the window. It's best used for global actions that remain the same across multiple pages" (replaces the deprecated bottom app bar); floating toolbar "floats above the body content. It's best used for contextual actions relevant to the body content or the specific page"; it can be paired with a FAB, can be placed vertically on larger screens, and shouldn't extend past the edge of the window or pane. Color: standard (low emphasis, keeps focus on content) vs vibrant (high emphasis, can signal a temporary mode). Don't pair a toolbar with a bottom navigation bar — [9to5Google, M3 Expressive toolbars](https://9to5google.com/2025/05/18/material-3-expressive-toolbars/) (secondary coverage of m3.material.io, which could not be fetched)
- Apple HIG Maps: full callout place cards appear "as a popover on iPadOS and macOS and as a sheet on iOS"; you can set a minimum width for full callouts; offset the card so the selected location stays visible — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)
- Apple HIG Toolbars (updated for Liquid Glass, Dec 2025): toolbar items in three groups (leading: navigation/sidebar toggle; center: common controls, collapsible into overflow; trailing: important items, inspector buttons, search, More menu, primary action); "aim for a maximum of three" groups; "Choose items deliberately to avoid overcrowding"; on visionOS "Try to prevent windows from resizing below the width of the toolbar"; "Consider temporarily hiding toolbars for a distraction-free experience... offer ways to reliably restore hidden interface elements" — [Apple HIG, Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)
- Apple HIG Toolbars, Liquid Glass: "Reduce the use of toolbar backgrounds and tinted controls"; prefer the default monochromatic toolbar appearance when content is colorful — [Apple HIG, Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)
- Google Maps web history: 2013 redesign put the search box floating over the left side of the map; 2014 rollout removed the old sidebar in favor of results on the map; 2023 test added a permanent left navigation rail (hamburger, Saved, Recents) — [Engadget 2014](https://www.engadget.com/2014/02/19/google-maps-redesign-public-rollout/); [9to5Google, Mar 2023](https://9to5google.com/2023/03/17/google-maps-sidebar/) (older items, flagged)
- Mappedin Web is "fully responsive" and step-by-step directions are "optimized for both mobile and desktop"; multi-destination directions live in a directions card with drag-and-drop reordering — [Mappedin Web redesign blog](https://www.mappedin.com/resources/blog/product-101-mappedin-web-redesign/); [Mappedin responsive web app v2](https://www.mappedin.com/resources/blog/product-launch-responsive-web-app-v2/)

### Inferences

- The complaint about full-width bars with narrow centered content matches the docked-vs-floating distinction: the tour header and direction bar are contextual to the map, so per M3 they should be floating components sized to their content (with a max width), not docked full-width bars.
- A sound desktop composition, consistent with the supporting-pane guidance and Google/Apple Maps web practice: a floating left panel/card (~30% or a fixed max width, e.g. 360-420 px) holding tour title, progress, stepper, current direction and next stop; map controls floating at the right edge (vertical floating toolbar is explicitly allowed on large screens); services column at bottom-left only if it does not collide with the left panel (otherwise attach it to the panel's right edge or move it to the bottom-left of the map area beside the panel).
- On compact width the same panel collapses into the top instruction card + bottom sheet (supporting pane -> bottom sheet rule).

### Gaps

- Could not retrieve the M3 toolbar spec text (dimensions, margins, max widths) or M3 "window size classes" breakpoints page text; from Android docs elsewhere the widely used breakpoints are compact <600dp, medium 600-839dp, expanded >=840dp (not fetched in this session; verify).
- No textual source found on Apple Maps for macOS/iPad sidebar layout or Google Maps web directions panel width.
- No explicit published rule "don't use full-width bars with narrow content"; the argument rests on M3's docked-vs-floating usage guidance.

## 3. Quick access to categories/services: chips vs floating action column vs FAB menu

### Takeaway

Map apps expose categories as a search + category filter (Apple HIG explicitly recommends this, with a mall example), indoor apps expose amenities (restrooms, entrances, elevators, accessible routes) as filters/POIs with standardized icons plus a single accessibility toggle for routing. M3's FAB menu (2-6 related actions behind a toggle FAB) is the modern replacement for speed dials when actions should be hidden until needed; a persistent column of icon buttons is closer to a vertical floating toolbar.

### Cited Findings

- Apple HIG Maps: offer "a search feature combined with a way to filter locations by category", e.g. a mall map filtering "clothing, housewares, electronics, jewelry, and toys"; selected elements get "distinct styling like an outline and color variation" — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)
- Apple HIG indoor maps: "Using color along with icons can help distinguish different types of areas"; progressively reveal detail by zoom ("An airport map might show only terminals and gates when zoomed out, but reveal individual stores and restrooms when zoomed in"); offer a floor picker, usually a list of floor numbers; keep part of the indoor map visible at all times — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)
- M3 FAB menu: "opens from a FAB to show two to six related actions floating on screen", replacing speed dials and stacked small FABs; keeps key actions accessible while concealing secondary ones; not used with extended FABs; primary/secondary/tertiary color sets; sample anchors it at bottom-end — [Android Developers, FAB menu](https://developer.android.com/develop/ui/compose/components/fab-menu)
- Critique of FAB menus: Google Drive's switch to a FAB menu made a tall single column; the six-action limit is described as not ideal for one-handed use — [9to5Google, Drive M3E redesign](https://9to5google.com/2025/08/27/google-drive-material-3-expressive-redesign/)
- Indoor apps: ezWayFinder uses "smart filters" by location type (restrooms, food, parking) and an accessibility option that avoids stairs — [ezWayFinder, App Store](https://apps.apple.com/us/app/id591266851); InMapz filters cover entrances, restrooms, information desk, stairs, elevators, escalators, handicap accesses — [InMapz, App Store](https://apps.apple.com/us/app/id1064844439); Atrius Wayfinder uses a single accessibility toggle to get an escalator-free route and makes food/restroom POIs easy to spot — [Atrius](https://atrius.com/accessible-indoor-navigation-wayfinder/); Mappedin marks accessible entrances, elevators, restrooms on the map — [Mappedin accessible navigation](https://www.mappedin.com/resources/blog/accessible-indoor-navigation-software/)
- Mappedin Web uses standardized amenity icons, a "Most Popular" category and venue-configured "Top Locations" — [Mappedin Web redesign blog](https://www.mappedin.com/resources/blog/product-101-mappedin-web-redesign/)

### Inferences

- With exactly four fixed services (restrooms, exits, cafe, wheelchair route), a permanent vertical column of colored icon buttons (a vertical floating toolbar) is defensible: below the FAB-menu threshold of concern, glanceable, one tap. A FAB menu would add a tap but free map space on small phones; a reasonable adaptive choice is column on medium/expanded and on tall phones, FAB menu ("Services") on short compact screens.
- "Wheelchair route" is a different kind of control (a routing mode toggle, cf. Atrius single toggle) than "show restrooms" (a POI filter / go-to-nearest action); it should look like a toggle with a selected state, not like the other three.
- Category color coding is supported by Apple HIG (color + icon for area types); keep the same color on the button and on the corresponding map pins so the button doubles as a legend.
- Bottom-left placement is in a less accurate corner for right-handed one-thumb use per Hoober; buttons there should be at least standard touch size and not hold the primary action.

### Gaps

- No primary source found for Google Maps' category chips spec (position under search box, horizontal scroll) in 2023-2026 text form.
- No Pointr/Mapsted documentation of amenity UI found.

## 4. Button hierarchy in map UIs

### Takeaway

Use one high-emphasis action per screen (filled / FAB / Apple `.prominent`), medium emphasis (tonal/outlined) for secondary actions, and low-emphasis icon buttons with uniform styling for map tools; toggles need a visible selected state. Color on the map should signal category, not emphasis, and Apple advises reducing tinted controls.

### Cited Findings

- M3 button types: Filled = high emphasis, primary actions; Filled tonal = primary or significant actions with less weight; Elevated = similar to tonal, separation from prominent background; Outlined = medium emphasis, important but not primary ("Cancel", "Back"); Text = low emphasis — [Android Developers, Buttons](https://developer.android.com/develop/ui/compose/components/button)
- M3 Expressive: the filled style "has the most visual impact after the floating action button (FAB)" and should be used for important final actions; "The filled style should be used sparingly, ideally for only one action on a page"; outlined buttons "should be placed on plain backgrounds, not visually prominent backgrounds such as images or videos"; sizes XS 32dp, S 40dp, M 56dp, L 96dp, XL 136dp; toggle buttons change shape (square to round) when selected — [Android Developers, Buttons](https://developer.android.com/develop/ui/compose/components/button)
- Apple HIG Toolbars: "Use the `.prominent` style for key actions such as Done or Submit... Only specify one primary action, and put it on the trailing side of the toolbar"; prefer simple recognizable symbols over text; prefer system symbols without borders — [Apple HIG, Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)
- Android Auto nav template separates a map action strip (map-interactivity only: compass, recenter, 3D) from the app's action strip and a FAB — [Android for Cars, Navigation template](https://developers.google.com/cars/design/create-apps/apps-for-drivers/templates/navigation-template?authuser=0)
- M3 Expressive floating toolbar color: standard (low emphasis) vs vibrant (high emphasis/temporary mode) — [9to5Google, M3 Expressive toolbars](https://9to5google.com/2025/05/18/material-3-expressive-toolbars/)
- Apple HIG Maps: default annotation is red tint with white glyph, tint can match app color scheme; muted map emphasis style suits information-rich overlays that must stand out — [Apple HIG, Maps](https://developer.apple.com/design/human-interface-guidelines/maps)

### Inferences

- Proposed tiers for the museum screen: (1) primary: one filled/prominent action (e.g. voice assistant FAB or "next stop"/"I'm here"), large (M 56dp-class); (2) secondary: tonal/outlined in the panel (e.g. stepper prev/next, end tour); (3) map tools: uniform neutral icon buttons (recenter, floor, zoom) in a standard-color vertical floating toolbar on the right; (4) services: colored icon buttons (category colors matching map pins) in a left column; (5) utilities (scan QR, search, settings) as low-emphasis icon buttons or grouped in a toolbar/overflow, not with the same weight as the primary.
- Since the map is a "visually prominent background", floating buttons need a filled/elevated container or a stroke/shadow (Apple HIG contrast advice, M3 outlined-on-images warning).

### Gaps

- Could not fetch the M3 FAB guidelines page itself (FAB vs extended FAB usage rules, sizes); only the FAB menu dev page.

## 5. Museum apps: map + tour progress + next stop layout

### Takeaway

Public text sources describe museum apps' maps only at feature level (interactive map, custom map for a self-guided route, step-by-step audio guide); none documents a screen layout for map + progress + next stop. User reviews point to resumability of tour position as a key need.

### Cited Findings

- Bloomberg Connects (1,500+ institutions): guides include an interactive map alongside wing guides (Museum of Science) and an interactive museum map plus audio and self-guided tours (MoMA); Stanley Museum provides a self-guided route with a custom map — [Museum of Science digital guide](https://mos.org/visit/digital-guide); [MoMA Bloomberg Connects](https://www.moma.org/support/bloomberg-connects); [Stanley Museum digital guide](https://stanleymuseum.uiowa.edu/visit/digital-guide)
- MTA Arts & Design guide on Bloomberg Connects: interactive map of 370+ artworks plus self-guided tours — [MTA](https://www.mta.info/agency/arts-design/bloomberg-connects)
- App Store reviewer of Bloomberg Connects asks that the app remember their place in a tour when switching apps — [Connects: Arts+Culture, App Store](https://apps.apple.com/us/app/connects-arts-culture/id1476456847)
- Louvre: no official 2025 redesign documentation found; third-party guides advertise room-to-room navigation and interactive maps, and one reviewer complained an app "only shows the location on the map" with no route — [Louvre audio guide, App Store](https://apps.apple.com/us/app/id1076660928) (unofficial apps; low reliability)

### Inferences

- Museum apps largely lack true turn-by-turn wayfinding; general indoor/outdoor navigation patterns (sections 1-4) are the better design reference, with museum-specific additions: tour progress (stop n of N), next-stop preview, and persistent/resumable tour state.

### Gaps

- No usable layout descriptions found for Smartify, MoMA Audio, Rijksmuseum, Cooper Hewitt, Met or British Museum maps; would need screenshots or hands-on review (not possible here). No Museums and the Web / MuseWeb paper on map-screen layout surfaced within the search budget.
