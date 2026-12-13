# Entry / first-run state of an indoor (museum) navigation session: starting position, initial camera framing, marker declutter

Scope: what happens in the first seconds after a visitor opens a museum tour navigation. Current ArtAround problem (from the brief): the map frames the whole route from a guessed start to the destination, so the avatar is tiny and POI/artwork icons overlap it; the position-setting actions ("I'm at the main entrance", "Scan a work's QR code", "Find the work in front of you") sit in the bottom bar with copy that doesn't say what they are for; a translucent "ghost" avatar labelled "Are you here?" shows the guessed start.

Research budget note: about 20 tool calls. Several product flows (Bloomberg Connects, Louvre, Rijksmuseum, Prado, Situm, Navigine) returned no usable primary documentation; they are listed under Gaps rather than described from memory.

## 1. How indoor navigation products handle "where are you?" without GPS

### Takeaway

Commercial indoor wayfinding solves the missing GPS fix in one of three ways: (a) the entry point carries the position (a QR code or link that opens the map "already anchored" at a known spot: Mappedin "Start From Here", kiosk-to-phone handoff); (b) an editable "From" field / draggable dot (Mappedin Mobile Pass, Mappedin SDK sample); (c) sensor/vision localization with a visible uncertainty state (Google Live View "point your phone at buildings and signs", Apple Wi-Fi indoor positioning, Pointr beacons). None of the sources found uses a blocking modal for this; the position is either pre-set by the entry point or an editable field. For a museum web app with no IPS, (a) and (b) are the relevant patterns, and the QR/"Start From Here" model maps directly onto ArtAround's QR routes and entrances.

### Cited Findings

- Mappedin "Start From Here" generates a shareable URL or QR code with a preset map state "including a specific starting location already set"; when a visitor scans the code or opens the link, "they're immediately oriented on the map". Each code can carry a Tracking ID for analytics; included in Mappedin Web — [Mappedin, March 2026 product updates](https://www.mappedin.com/resources/blog/march-2026-product-updates/) (via search summary); the same post describes the scanned link opening the map "already anchored to where they're standing" and a fixed kiosk view with a "You Are Here" Blue Dot — [same page, fetched](https://www.mappedin.com/resources/blog/march-2026-product-updates/)
- Mappedin's March 2026 "Unified Blue Dot" merges GPS, Apple and Android IPS and VPS into one positioning experience; the post does not document how a start position is chosen manually, nor any accuracy UI or camera behavior — [Mappedin, March 2026](https://www.mappedin.com/resources/blog/march-2026-product-updates/)
- Mappedin Mobile Pass (browser, no app): visitors "scan a QR code on the Digital Directory" to open the map on their phone; directions are "pre-populated to the selected location"; visitors can edit the "To" and "From" fields. The only copy documented is "To"/"From" — [Mappedin, Feature 101: Mobile Pass](https://www.mappedin.com/resources/blog/feature-101-mobile-pass/)
- Mappedin developer showcase: a kiosk displays a QR code that opens the Mappedin Viewer on the phone with the same directions (kiosk-to-phone handoff) — [Mappedin developer showcase, QR code to Mappedin Viewer](https://developer.mappedin.com/showcase/qr-code-to-mappedin-viewer)
- Mappedin Web SDK sample shows the Blue Dot at a default position and lets the user move it: it "will display a Blue Dot in a default position or if the map is clicked, moving the Blue Dot to that location" — [Mappedin Web SDK v5, Blue Dot](https://developer.mappedin.com/web-sdk/v5/blue-dot)
- A third-party help article (Offision) documents placing a printed QR "start point" in a lobby; it requires a map and route network on that floor — [Offision help, Put a QR start point in the lobby](https://offision.com/help/api/docs-ai/docx/article/en/map/put-a-qr-start-point-in-the-lobby)
- Google indoor Live View (launched March 2021 in malls in Chicago, Long Island, LA, Newark, SF, San Jose, Seattle; airports/stations in Tokyo and Zurich) uses AR arrows over the camera and "global localization", which uses AI over Street View imagery to determine position and orientation — [CNBC, 2021](https://www.cnbc.com/amp/2021/03/30/google-maps-launches-augmented-reality-directions-for-indoor-spaces.html); [Google blog, Redefining what a map can be](https://blog.google/products/maps/redefining-what-map-can-be-new-information-and-ai/)
- Google's Sydney Airport flow: search "Sydney Airport", use the airport's "Directory" button to pick a destination, then tap Live View; directions are available as soon as you arrive at the airport or airport train station — [Google Australia blog, Indoor Live View at Sydney Airport (2023)](https://blog.google/intl/en-au/products/explore-get-answers/indoor-live-view-sydney-airport/)
- Google Maps "Calibrate with Live View": tap the blue dot, choose the option, then point the camera "at buildings and street signs around you"; afterwards the direction beam gets narrower, "indicating that Maps has a better idea of where you are"; it only works where Street View exists. 2020 reporting said Android-only; later guides describe iOS; current iOS status unverified — [9to5Google, 2020](https://9to5google.com/2020/07/14/google-maps-live-view-calibrate/); [Tom's Guide](https://www.tomsguide.com/phones/how-to-calibrate-google-maps-on-android-and-ios); [Android Central](https://www.androidcentral.com/google-maps-can-now-determine-your-precise-location-using-live-view-ar)
- Apple indoor maps: positioning uses Wi-Fi access point radio patterns ("Apple does not use beacons"), the venue must be surveyed with Apple's Indoor Survey app; a level picker lets users switch floors; location returns a floor integer (0 ground, negative below) so apps can auto-show the right floor "so the user doesn't have to figure it out themselves". No user-facing "confirm your location" step is documented — [Apple Indoor Maps Program](https://register.apple.com/resources/indoor/program/indoor_maps); [Apple Indoor Maps Program FAQ](https://register.apple.com/resources/indoor/program/faq); [WWDC 2019 session 245](https://developer.apple.com/videos/play/wwdc2019/245/?time=1422)
- Pointr (beacon-based) states blue-dot accuracy of about 1–3 m depending on beacon density, computed on-device; no user-facing manual position setting found — [Pointr FAQ](https://www.pointr.tech/faq); [Pointr, Blue Dot overview](https://docs-dev.pointr.tech/docs/shared/Features/Bluedot/Overview)
- Smartify lists "object recognition via camera scan, wayfinding, personalised itineraries, multilingual content" as platform modules; scanning compares the photographed artwork to its database. Developer notes "we're not able to identify every artwork" and reviewers report recognition failures — [Smartify llms.txt](https://smartify.org/llms.txt); [Smartify About](https://smartify.org/about); [Wikipedia, Smartify](https://www.Wikipedia.org/wiki/Smartify); [App Store listing](https://apps.apple.com/us/app/smartify-arts-and-culture/id1102736524)
- Museum field study (CHI 2016, RWTH Aachen, 84 participants, Bluetooth beacon grid): the self-localizing guide did not draw a blue dot; once a region was detected five times in a row "the map automatically zooms and pans to display this region"; if the user pans manually, auto-panning is disabled "until the visitor moves physically into a new region". Visitors who used self-localization preferred it over manual pan/zoom; those who hadn't "assumed it to be confusing" (acceptance requires experiencing it). SUS: keypad M=92.4, map versions ~84–85. Recommended: self-localizing map "with corresponding numbers on exhibits and thumbnails as a fallback"; participants asked for numbers next to thumbnails when a thumbnail showed a detail they couldn't find — [Wacker, Kreutz, Heller, Borchers, "Maps and Location: Acceptance of Modern Interaction Techniques for Audio Guides", CHI 2016](https://almeida.informatik.rwth-aachen.de/publications/wacker2016a.pdf)
- Related academic work surfaced: MusA museum guide using marker recognition for indoor positioning, noting that in a museum "it is easy to get lost, especially if its floor plan is complex" (Rubino et al., Sensors 2013); Antunes & Delazari (2019) on choosing the most appropriate sites for QR codes; Mulloni et al. handheld AR navigation with sparse "info points" where users stop to re-localize — [Polito IRIS, MusA](https://iris.polito.it/retrieve/handle/11583/2522292/61522); [Redalyc, Antunes & Delazari](https://www.redalyc.org/journal/3939/393962310003/393962310003.pdf); [TU Graz, Schmalstieg et al.](https://arbook.icg.tugraz.at/schmalstieg/Schmalstieg_202.pdf)

### Inferences

- The strongest industry pattern for no-IPS venues is "the entry point sets the position": a QR code at the entrance or at an artwork that opens the tour already anchored. ArtAround already has QR routes; the entry state should treat "arrived via a QR at X" as a confirmed position (no "Are you here?" question at all) and reserve the confirmation prompt for sessions opened without a location-bearing link.
- Products present the start as an editable field ("From") or a draggable dot, not as a separate mode hidden in a bottom bar. A single, prominent "starting point" control near the avatar (or a card anchored to it) matches that model better than three peer buttons in a toolbar.
- Scan-by-image (Smartify-style "find the work in front of you") is fallible; the CHI 2016 study suggests a numeric/label fallback next to thumbnails. For "Find the work in front of you" a visual picker of nearby works with thumbnails plus their wall label/number is consistent with that evidence.
- The CHI 2016 finding that people "assumed [auto-localization] to be confusing" until they tried it argues for showing, not explaining: render the ghost avatar where it is guessed and let one tap confirm it, rather than an explanatory screen.

### Gaps

- No primary documentation found for start-position flows in Bloomberg Connects, Cuseum, Louvre, Rijksmuseum, Museo del Prado, Situm, Navigine, or Mapsted (search returned nothing specific; Mapsted's own pages don't mention a QR start point). Their copy and pattern (modal vs sheet vs card) remain unverified; app store screenshots would be needed.
- Google indoor Live View's exact on-screen localization copy (e.g. text of the "point your phone at…" prompt) was not retrieved from a primary Google source; only press summaries.
- The RWTH thesis on "Routi" (QR georeferencing, 2025) could not be read (PDF text not extractable via fetch).

## 2. Position confirmation and uncertainty: expert and research guidance

### Takeaway

Mainstream maps communicate uncertainty visually (accuracy circle, narrowing heading beam, greyed dot when stale) rather than with a question, and offer a recalibration action from the dot itself (tap the blue dot → calibrate). You-are-here research (Levine 1982 and successors) says the "you are here" symbol must be unambiguous, tied to salient landmarks visible in both terrain and map, and the map must be aligned with the viewer's forward direction (forward-up equivalence); misaligned maps disrupt orientation.

### Cited Findings

- Google Maps help: "The blue dot shows your location on the map." "When Google Maps isn't sure about your location, a light blue circle shows around the blue dot." "The smaller the circle, the more certain the app is about your location." "If the blue dot isn't visible or is gray, Maps can't find your current location" (Maps then shows the last location) — [Google Maps Help, Find & improve your location's accuracy](https://support.google.com/maps/answer/2839911)
- Calibration is reached by tapping the blue dot itself ("Calibrate with Live View"); success is shown by a narrower direction beam — [9to5Google, 2020](https://9to5google.com/2020/07/14/google-maps-live-view-calibrate/); [PhoneArena](https://www.phonearena.com/news/live-view-on-google-maps-can-calibrate-the-app_id125946)
- Mappedin Blue Dot states: when accuracy is lower "a semi-transparent circle will be drawn to indicate uncertainty in the displayed location"; "30 seconds after the latest position update, the BlueDot is displayed as greyed out" — [Mappedin Web SDK v5, Blue Dot](https://developer.mappedin.com/web-sdk/v5/blue-dot)
- Levine (1982, Environment and Behavior 14(2):221–237) proposed the forward-up equivalence: viewers of a fixed vertical map read the top of the map as the terrain ahead of them; misaligned maps (relative to the reader's forward/back, left/right) disrupt orientation; contra-alignment (180°) is the worst case. Recommendations include salient coordinate labels present both in the terrain and on the map and placing maps near an asymmetrical part of the terrain — [Klippel, Freksa, Winter, "You-are-here maps in emergencies" (review of Levine)](https://cindy.informatik.uni-bremen.de/www3/www.sfbtr8.spatial-cognition.de/aigaion/index.php/attachments/single/klippel-freksa-winter-YAH-final-h.pdf); [Psychonomic/Springer paper citing Levine 1982 and Shepard & Hurwitz 1984](https://link.springer.com/content/pdf/10.3758%2FBF03193613.pdf); [Scilit record of Levine 1982](https://scilit.com/publications/072f41550647c605cb51c4ec04faf76f)
- Later work extended and experimentally evaluated Levine's criteria, including the interaction of landmarks and alignment in you-are-here maps — [Klippel et al. review](https://cindy.informatik.uni-bremen.de/www3/www.sfbtr8.spatial-cognition.de/aigaion/index.php/attachments/single/klippel-freksa-winter-YAH-final-h.pdf); [Penn State, "The interaction of landmarks and map alignment in you-are-here maps"](https://pure.psu.edu/en/publications/the-interaction-of-landmarks-and-map-alignment-in-you-are-here-ma/)
- The CHI 2016 museum study deliberately did not show an exact dot ("since such precise tracking would require the use of more complex technology"), showing only the detected room/region by framing it — [Wacker et al., CHI 2016](https://almeida.informatik.rwth-aachen.de/publications/wacker2016a.pdf)

### Inferences

- The "ghost" avatar is a reasonable uncertainty encoding (comparable to an accuracy halo or grey dot) but is currently paired with a question label ("Are you here?") and the answer lives elsewhere (bottom bar). Following the Google pattern, the confirmation/correction action should be reachable from the avatar itself (tap the ghost → "Yes, start here" / "I'm somewhere else") and success should be visible as a state change (ghost becomes solid).
- Levine's "salient coordinate labels in both terrain and map" supports labelling the guessed start with something visible in the room ("Main entrance", the name of a nearby artwork or room), not just "Are you here?". The visitor confirms by matching a real landmark.
- Forward-up equivalence supports starting active navigation heading-up (map rotated to the visitor's facing direction) once the start is confirmed; at the confirmation step an orientation cue (the entrance doors, a named artwork) helps align. Inside a web 3D map without a compass this alignment depends on knowing the entry direction (e.g. the entrance's facing), which ArtAround can store per entrance/QR point.
- Region-level framing (CHI 2016) is an acceptable precision for museums: framing the room is more honest than a precise dot when the position is guessed.

### Gaps

- Levine's 1982 full text was not retrieved; findings come from secondary citations (consistent across sources).
- No HCI study found specifically on the UI of manual start-point selection (choosing an entrance vs scanning vs picking a nearby object) in indoor navigation; ACM DL search would be needed.
- No primary Apple documentation of an indoor "confirm your location" prompt was found; Apple appears to rely on automatic Wi-Fi positioning.

## 3. Onboarding patterns: coach marks vs contextual prompts; making the first required action obvious

### Takeaway

NN/g's guidance is that instructional overlays/coach marks are mostly skipped and often unnecessary; when used, show one tip at a time, at the moment of need, tied to one interaction, visually distinct from real controls. Practitioner case studies confirm that out-of-context coach marks on empty states are ignored, while contextual, in-place prompts tied to the task work better. For ArtAround the first required task (set start) should be a single contextual prompt anchored to the avatar, not a tutorial or a toolbar.

### Cited Findings

- NN/g (Aurora Harley, "Instructional Overlays and Coach Marks for Mobile Apps", Feb 2014): users "tend to dismiss them quickly and do not read thoroughly"; many hints at once overload short-term memory; chains of tips make apps "appear overly complicated and daunting to new users"; such screens are "often unnecessary" but can help to "get a nudge in the right direction" for a unique feature; present hints "one-by-one, at the right moment"; keep "clear distinction between hints and actual interactive elements" — [NN/g](https://www.nngroup.com/articles/mobile-instructional-overlay/)
- Livefront case study: coach marks shown out of context (on empty states) "were immediately skipped and completely overlooked by almost every user"; moving guidance to where the feature is used and offering an optional guided setup improved engagement — [Livefront, "Put me in coach (marks)"](https://medium.com/livefront/put-me-in-coach-marks-8146c61ca875)
- Coach marks "do not help solve the underlying problems of poorly composed interfaces" — [UI-Patterns, Coachmarks](https://ui-patterns.com/patterns/coachmarks); vendor guidance caps sequences at 3–4 items and recommends always allowing skip — [Chameleon, Coachmarks](https://chameleon.io/patterns/coachmarks)
- CHI 2016 museum study: acceptance of auto-localization rose only after experiencing it ("visitors need to experience this feature in order to like it") — [Wacker et al., CHI 2016](https://almeida.informatik.rwth-aachen.de/publications/wacker2016a.pdf)

### Inferences

- Replace "three peer buttons in a bottom bar" with one contextual card/sheet at entry whose title states the task and why ("Where are you starting from?" / "So we can guide you, confirm where you are"), a single primary action matching the best guess ("Start from the main entrance") and secondary actions for the alternatives (scan QR, pick the work in front of you). This is a contextual prompt, not a coach mark, so the NN/g critique doesn't apply.
- Anchor the prompt spatially to the ghost avatar (or the sheet visually points at it) so the action and the thing it changes are seen together; once confirmed, collapse the card and let the bottom bar return to navigation controls.
- Avoid an explanatory multi-step intro; at most one dismissible hint, and only if testing shows the card isn't enough.

### Gaps

- No NN/g article found specifically on "progressive disclosure of the first required task" in map apps; the progressive-disclosure framing above is inference.
- No 2020–2026 NN/g update to the 2014 overlay article was found.

## 4. Initial camera framing: route overview vs follow mode, recenter, avatar emphasis

### Takeaway

In Google's Navigation SDK, active navigation defaults to "Follow my location" (camera on the user, facing direction of travel, tilted or top-down), and the route overview is an explicit, on-demand state; a Re-center button returns from overview or a manually moved camera to follow. Mappedin's follow mode pans to the dot without zooming or rotating. The CHI 2016 museum guide framed the visitor's current region, and stopped auto-framing when the user panned until they physically moved. This supports framing the visitor and their immediate surroundings on entry, with the whole-route overview behind a button.

### Cited Findings

- Google Navigation SDK camera: "Follow my location" is the default navigation mode; "During navigation, the camera automatically faces the direction of travel"; perspectives: tilted (vehicle pointing up), top-down north-up, top-down heading-up. "Route overview" (`showRouteOverview`) "Displays an overview of the remaining route" and fits pan/zoom to it, showing only the untraveled part. A Re-center button appears in Pinned and Route overview modes and returns the camera to Follow my location. Navigation begins in Follow mode; overview applies only when called — [Google Navigation SDK for Android, Adjust the camera](https://developers.google.com/maps/documentation/navigation/android-sdk/camera)
- Mappedin follow mode: "The camera will animate to the Blue Dot position whenever it is updated, however, it doesn't zoom or rotate"; rotation is a separate mode — [Mappedin Web SDK v5, Blue Dot](https://developer.mappedin.com/web-sdk/v5/blue-dot)
- CHI 2016 museum guide: map auto-zooms/pans to the detected region; manual adjustment disables auto-framing until the visitor enters a new region — [Wacker et al., CHI 2016](https://almeida.informatik.rwth-aachen.de/publications/wacker2016a.pdf)
- Apple apps can use the floor number to auto-display the right floor plan "so the user doesn't have to figure it out themselves" — [Apple Indoor Maps Program](https://register.apple.com/resources/indoor/program/indoor_maps)

### Inferences

- Entry state should not fit the full route. Recommended sequence: (1) unconfirmed position: frame the guessed start (ghost avatar) and its room/landmark at a zoom where the avatar is clearly legible, with the destination indicated by an off-screen/edge indicator or route line leaving the frame; (2) after confirmation: switch to follow (optionally heading-up, tilted) on the avatar; (3) "Overview"/"See whole route" button fits the route; (4) "Recenter" appears whenever the camera is not following and returns to follow.
- Adopt the CHI 2016 rule for manual camera moves: once the visitor pans/zooms, suspend auto-framing until a new position event (QR scan, next stop reached), and show Recenter.
- Starting on the correct floor automatically (Apple's rationale) applies to multi-floor museums: on entry, show the floor of the start, not the destination.
- Minimum avatar size: no source found giving a numeric minimum for the puck; a practical approach is a screen-space-constant avatar (billboard/fixed pixel size) so camera zoom doesn't shrink it. This is an inference, not a sourced rule.

### Gaps

- No primary Google Maps app (consumer) documentation found describing the exact zoom/tilt transition when tapping "Start"; only the Navigation SDK docs. No Apple MapKit documentation retrieved on puck size or route preview framing.
- No source found on minimum touch/visual size for the user-location puck in navigation; would need Material/HIG map component specs.

## 5. Marker collision / declutter

### Takeaway

Map engines solve overlap with placement priority plus collision detection: symbols are placed in priority order, and lower-priority ones are hidden when they collide; specific symbols can be marked "always show" and/or "don't block others". MapKit exposes `displayPriority` (with `.required`) and `collisionMode`; Mapbox exposes `symbol-sort-key`, `icon-allow-overlap`, `icon-ignore-placement`, `icon-padding`, `icon-optional`, and `placement-group`. The user location should be "required" and render on top, and POIs colliding with it should yield.

### Cited Findings

- Mapbox symbol layer: `icon-allow-overlap` "If true, the icon will be visible even if it collides with other previously drawn symbols"; `icon-ignore-placement` "If true, other symbols can be visible even if they collide with the icon"; `text-allow-overlap` same for text; `symbol-sort-key`: features sorted ascending, and when overlap is disallowed "features with a lower sort key will have priority during placement"; `symbol-z-order` (auto/viewport-y/source), docs direct prioritization to `symbol-sort-key`; `icon-padding` "Size of the additional area around the icon bounding box used for detecting symbol collisions" (default 2 px); `icon-optional` lets text display without its icon "when the icon collides with other symbols and the text does not"; `text-variable-anchor` tries each anchor in order before giving up — [Mapbox Style Spec, Layers](https://docs.mapbox.com/style-spec/reference/layers/)
- Mapbox `placement-group` layer "Marks a placement priority group relative to other layers, going from lower to higher priority. Symbols from groups with higher priorities will be placed first" — [Mapbox Style Spec, Layers](https://docs.mapbox.com/style-spec/reference/layers/)
- MapKit: `MKAnnotationView.displayPriority` (`MKFeatureDisplayPriority` `.required`, `.defaultHigh`, `.defaultLow`) and `collisionMode` (`.rectangle`, `.circle`, `.none` from iOS 14); `MKMarkerAnnotationView` default priority is `defaultLow`; marker views can auto-hide when close to another view whose collisionMode isn't `.none`; developers report `.required` is necessary but not always sufficient (title visibility, clustering also hide views); `zPriority` (`.min`/`.max`) controls draw order separately from display priority — [Apple, MKAnnotationView](https://developer.apple.com/documentation/mapkit/mkannotationview.md); [Apple, MKMarkerAnnotationView](https://developer.apple.com/documentation/mapkit/mkmarkerannotationview.md); [Apple, collisionMode.rectangle](https://developer.apple.com/documentation/mapkit/mkannotationview/collisionmode-swift.enum/rectangle.md); [Apple, MKAnnotationViewZPriority.max](https://developer.apple.com/documentation/mapkit/mkannotationviewzpriority/max.md); [Apple Developer Forums thread 667682](https://developer.apple.com/forums/thread/667682); [Robert Ryan gist](https://gist.github.com/robertmryan/1a250ec09d4e868643fd5470f548d06a); [OpenRadar 46205149](https://openradar.appspot.com/46205149)
- MapKit JS annotations also expose `collisionMode` — [Apple, MapKit JS Annotation collisionMode](https://developer.apple.com/documentation/mapkitjs/annotation/collisionmode-data.property.md)

### Inferences

- Translate to the ArtAround 3D map (which has no built-in symbol placement): a small screen-space collision pass each frame/camera change: project markers to screen, sort by priority (user avatar = required, always drawn and never hidden; current destination / next stop = high; tour stops = medium; other artworks/POIs = low), keep a marker only if its padded screen rect doesn't intersect an already kept one. This replicates `displayPriority` + `collisionMode: rectangle` + `icon-padding`.
- Make the avatar "allow-overlap + not ignore-placement" in Mapbox terms: it always shows and it blocks others, so POIs near the puck hide or collapse to a dot (Mapbox `icon-optional` analog: drop the label, keep a small icon).
- Draw order (zPriority) is separate from visibility: also render the avatar above markers (depth test off / render order) so a partly overlapping marker never covers it.
- Scale-dependent display: at entry zoom (room level) show the artworks in that room; at overview zoom show only tour stops. Clustering of non-stop artworks is an option at overview zoom.

### Gaps

- No Google Maps SDK (Android/JS) collision-behavior doc was fetched (Google's `CollisionBehavior` for Advanced Markers exists but wasn't verified in this session).
- No source specifically recommending hiding POIs within a radius of the user puck; this is inferred from the priority/collision model.

## 6. UX copy for the position-setting buttons

### Takeaway

Button guidance converges: lead with a specific verb, add the object noun when the verb alone is ambiguous, describe the state the system will move into (the outcome), keep it 2–4 words, avoid generic "OK" and cutesy wording; a dialog/card header can carry context so buttons can be shorter. Applied here: a heading that states the purpose ("Where are you starting from?") plus outcome-labelled buttons ("Start from the main entrance", "Scan a QR code near a work", "Choose the work in front of me").

### Cited Findings

- NN/g (Anna Kaley, "UI Copy: UX Guidelines for Command Names and Keyboard Shortcuts", March 3, 2019): use "just enough text to accurately describe the command and include no more than 2–4 words"; "Commands should always reflect the state the system will move into, rather than the current state"; lead with a verb; "prefer a specific verb to one of these generic names"; use "a noun after the verb to disambiguate the context" (e.g. "Delete Folder"); labels "straightforward, descriptive, and accurate; not cutesy or faddish"; avoid OK in confirmations: "Explicitly state what users are doing by pushing that button" — [NN/g](https://www.nngroup.com/articles/ui-copy/)
- KDE HIG: "Begin button labels with an imperative verb. It is appropriate to use a single-word label if the context dictates that this is clear enough." — [KDE HIG, Labels](https://develop.kde.org/hig/style/writing/labels/)
- Splunk style guide: inside dialogs, omit the noun if the header/body already communicates it; for buttons lacking clear context (e.g. toolbars), include the noun — [Splunk Style Guide, Button labels](https://help.splunk.com/en/splunk-style-guide/ui-text-guidelines/button-labels)
- Siemens iX: drop the noun "Only ... in extremely space-constrained mobile views where the context is clear and immediate" — [Siemens iX, Button labels](https://ix.siemens.io/docs/guidelines/language/menu-functions-and-ui-labels/button-labels)
- Workday Canvas: labels describe the action, one or two words ideal, noun optional when it adds clarity — [Workday Canvas, Buttons and CTAs](https://canvas.workday.com/content/ui-text/buttons-ctas)
- Mappedin's only documented user-facing copy for start/end is plain "From"/"To" fields and a "You Are Here" dot on kiosks — [Mappedin Mobile Pass](https://www.mappedin.com/resources/blog/feature-101-mobile-pass/); [Mappedin March 2026](https://www.mappedin.com/resources/blog/march-2026-product-updates/)

### Inferences

- Current labels are statements of state ("I'm at the main entrance") in a toolbar without a header; NN/g says labels should reflect the next state and toolbar buttons need the noun. Candidate rewrites (English source; Italian alongside):
  - Header: "Where are you starting from?" / "Da dove parti?"; supporting line: "We'll guide you from there." / "Ti guidiamo da lì."
  - Primary (matches the ghost guess): "Start from the main entrance" / "Parti dall'ingresso principale"
  - Secondary: "Scan a QR code by a work" / "Scansiona il QR di un'opera"; "Pick the work in front of me" / "Scegli l'opera davanti a te"
  - On the ghost avatar: replace "Are you here?" with a landmark-bearing label: "Main entrance — start here?" or a tappable chip "Start here", to tie the question to Levine's "salient labels in terrain and map".
  - After confirmation: a short status toast ("Starting from the main entrance") instead of a dialog, and a persistent but quiet "Change starting point" entry (verb + noun) for corrections.
- Keep labels at 2–4 words where space is tight (mobile), relying on the card header for context (Splunk/Siemens guidance), and avoid "OK"/"Yes".

### Gaps

- No museum app's actual copy for its start/position prompt was retrieved (Smartify, Bloomberg Connects, Louvre, Rijksmuseum, Prado); would require app screenshots.
- Material Design 3 UX writing page could not be extracted (fetch returned only the title), so Material's specific button-label wording is not cited.
