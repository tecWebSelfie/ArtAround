# Visual, motion and accessibility patterns for payment outcome pages (success and cancel)

Context for the report writer: this is for a small, focused outcome page in a museum app (ticket/booking purchase), built with Mantine 9 + lucide icons, light and dark schemes, WCAG AA, reduced motion, mobile-first, inside a 540px reading column. Mode is "Operate", not "Persuade": restrained, dense, usable.

## Iconography

### Takeaway

The strongest convention is a single, simple status mark (check for success, neutral/left-arrow or info for cancel, clock for pending) placed next to the headline, not a big illustration. Custom illustration is defensible only when it is rare, brand-defining and decorative; on a repeatable checkout outcome it usually adds weight without meaning.

### Cited Findings

- Visa's payment brand rules say the confirmation icon (a checkmark, or a third-party checkmark, or an icon/message such as "Approved") must immediately follow the brand animation and "conclude" it; if the Visa checkmark is used it should be centered on the brand mark. Graphical elements need at least 3:1 contrast against their background. — [Visa Digital Brand Requirements](<https://spponeimages.azureedge.net/prod/9470d134-2ea4-4efd-bf80-2c6fe9ef2fdbvisa_digital_brand_requirements(revised)_april_2024.pdf>)
- SEB's confirmation pattern: "The icon is always placed to the left." The confirmation group is placed at the top of the content area and always contains the confirmation icon plus a header; it can add body text, a step title/number, etc. Copy should be short and clear. — [SEB Design Library, Confirmation](https://designlibrary.sebgroup.com/components/pattern-confirmation)
- A Figma order-confirmation anatomy lists a "Status icon" (success checkmark or animated confirm; "avoid confetti that blocks content"), then headline, subline, prominent order number and timestamp. It also notes: for pending payments, swap icon and copy to "Order received—complete payment" with a pay-now CTA, and "do not show false success". — [justfigma, Order Confirmation UI](https://justfigma.com/designing-order-confirmation-and-thank-you-page-ui-in-figma/)
- Stripe's guidance: a success page should lead with a heading that "leaves zero doubt" ("Payment successful.", "Thanks for your order.", "You're all set."), supported by a visual cue such as a checkmark icon or success animation; visual cues signal finality and reliability. — [Stripe, payment successful page design](https://stripe.com/resources/more/payment-successful-pages)
- Wise distinguishes two types: "Celebration" for key brand moments (sending money, ordering a card) and "Confirmation" for general administrative tasks; celebration always has a green background, confirmation can be white or green. — [Wise Design, Success screen](https://wise.design/patterns/success-screen)
- Material 3 ships `error` roles but no `success`, `info` or `warning` role; teams must define those tokens themselves. — [ColorScheme in Material 3](https://brahimoubbad.com/posts/colorscheme-material3-semantic-colors-compose); [Material 3 color roles](https://www.getbook.com/en/book/material-design-3/styles/color/roles)
- Platform notes: iOS uses SF Symbols for consistent weight/scale; Android follows Material. A "visual confirmation" icon that "dominates the visual hierarchy", status text, transaction details and a way out are listed as the four non-negotiable success-screen elements. — [Payment Successful, mobile success screens](https://www.paymentsuccessful.com/2025/12/Mobile-Payment-Success-Screens.html)
- Adjacent empty-state guidance (transferable, not payment-specific): a small illustration or icon makes a blank screen read as intentional rather than broken; original spot illustration can set tone and differentiate; but over-illustrating frequent states feels heavy, and a 400px illustration above a filtered table is noise. High-fidelity illustration is best for first-use states seen rarely. Never let the illustration carry meaning alone. — [UI/UX Atlas, Empty states](https://uiuxatlas.com/lessons/ui-patterns/empty-states-and-zero-data-screens); [Davis Company, empty state best practices](https://www.davis-company.com/empty-state-design-best-practices-9-examples); [Beyond Delight, empty state UX](https://soroush.uk/writing/empty-state-ux-design-context-aware)
- For search/filter states a small icon or plain text is often better than illustration because the user is mid-task; illustrations usually get empty alt text / `aria-hidden` because the headline carries meaning. — [Liniqo, empty state illustrations](https://liniqo.com/blog/empty-state-illustrations)

### Inferences

- For a museum ticket outcome, use one lucide mark in a Mantine `ThemeIcon` (or a plain icon), roughly 40–56px, directly above or left of the `<h1>`. Success: `CircleCheck`/`Check` (a filled or soft-tinted circle reads more "settled" than a bare stroke). Cancel: `Info` or `ArrowLeft` (not a red X, since nothing failed). Pending: `Clock`.
- A museum-specific mark (ticket, building/columns, frame) can replace the generic check on the _summary card_ (identifying what was bought) while the status mark stays generic. That keeps the status instantly legible and lets the museum voice live in the receipt, not in the status.
- Left-aligned icon + text (SEB) is more "Operate" and better for a 540px column than a large centered hero illustration; a centered stack works too, but the icon should stay modest.
- Avoid confetti and full-bleed illustration on a page users may hit repeatedly (see Motion).

### Gaps

- No source found specifically comparing custom illustration vs simple icon _on payment outcome pages_; the evidence above is from empty states and brand guidelines. Mark any strong claim here as inference.
- No shipped museum digital-ticketing outcome page was found to cite; museum-specific iconography is a gap (I found no reliable source).

## Color semantics

### Takeaway

Green is a convention for "completed money movement", but it is not mandatory: many systems have no success token at all and use the brand color. Cancellation where nothing was charged should read neutral (surface + info), not red. Whichever hue is used, the icon must clear 3:1 against its tint and the message must survive without color.

### Cited Findings

- Material 3 has no built-in success/warning role; if a product needs them, "define named tokens at the theme boundary, provide accessible foreground/background pairs for both light and dark modes, and consume those tokens consistently. Do not scatter `Color.Green` through feature code." Error roles are for error, "not every warning". — [ColorScheme in Material 3](https://brahimoubbad.com/posts/colorscheme-material3-semantic-colors-compose)
- Material 3's light error baseline is `#B3261E`; colour must never carry the message alone (WCAG 1.4.1), pair it with icon and text, and error text needs 4.5:1. — [Error color definition](https://www.aarup.me/dictionary/error-color)
- UX StackExchange on cancelling a payment in checkout: a Success message is for a completed purchase; cancelling is a "Notice" message, "neither success nor error" — you are simply informing the user in a neutral way that payment entry was cancelled. A separate answer argues "success" only if the user's instruction was to cancel. — [UX StackExchange](https://ux.stackexchange.com/questions/134058/is-the-result-of-canceling-a-payment-in-checkout-a-success-or-error)
- Wise uses green specifically for "celebration" moments and allows white or green for routine confirmation. — [Wise Design, Success screen](https://wise.design/patterns/success-screen)
- Visa requires only Visa Blue (`#1434CB`) or white on the animated mark/checkmark, with at least 3:1 contrast, and adjusts for custom light/dark backgrounds. — [Visa Digital Brand Requirements](<https://spponeimages.azureedge.net/prod/9470d134-2ea4-4efd-bf80-2c6fe9ef2fdbvisa_digital_brand_requirements(revised)_april_2024.pdf>)
- PAYONE recommends green on pay buttons and checkmarks for completed steps ("associated with positivity and safety") and coloured icons _with text_ on confirmation pages so colour-blind users can still distinguish outcomes. — [PAYONE, optimise payment page](https://developer.payone.com/en/integration/best-practices/optimise-customer-experience/optimise-self-hosted-payment-page)
- Dark mode: the green used in light mode is often too saturated on dark; adjust to a lighter, desaturated mint to reduce eye strain. — [Payment Successful, mobile success screens](https://www.paymentsuccessful.com/2025/12/Mobile-Payment-Success-Screens.html)
- WCAG 1.4.11 (AA) requires 3:1 for meaningful icons/graphical objects against adjacent colours; decorative icons are exempt; focus indicators also count. The 3:1 is measured against what is immediately adjacent (e.g. icon against the tinted circle, not the page). — [accessibility.build, WCAG 1.4.11](https://accessibility.build/wcag/1-4-11); [designsystemtools, WCAG 1.4.11](https://www.designsystemtools.com/wcag/1-4-11-non-text-contrast)

### Inferences

- Success in a museum app: a green tint is semantically safest for "purchase completed", but the museum primary can serve if the brand is strong and the check shape + text carry meaning. If using green, define a `success`/`on-success`/`success-container` token pair for both schemes rather than importing a raw green.
- Cancel (nothing charged): use `surface`/`gray` tint with the primary or `dimmed` text, an `Info`/`ArrowLeft` icon, and a neutral headline ("Payment cancelled"). Reserve red for an actual error/declined payment. This matches the "Notice, neither success nor error" finding.
- Practical contrast recipe: soft tinted circle (`success-container`-like, e.g. 10–15% alpha of the hue) with the icon in a darker on-container tone. Check with a contrast tool: icon vs circle ≥ 3:1, text vs page ≥ 4.5:1 (normal text) in both schemes. In dark mode, lighten/desaturate the hue rather than reusing the light-mode hex.
- Do not use the tint alone to distinguish success from cancel: the glyph (check vs info/arrow) and the words must differ too.

### Gaps

- No hard evidence found on whether green vs brand primary measurably improves comprehension on outcome pages; the guidance is convention-based, not experimental. Note this when the report weighs the choice.
- No specific published contrast ratios for Mantine's default semantic colours were found; these must be measured in the project's theme.

## Typography and hierarchy

### Takeaway

Lead with one unambiguous status headline, then a single supporting sentence, then the purchased item and reference as scannable metadata, then the actions. In a 540px column you are already inside a comfortable measure, so the work is scale and grouping, not width control.

### Cited Findings

- Optimal body measure is 45–75 characters per line, ~66 ideal (Bringhurst); Baymard puts sustained on-screen reading at 50–60/50–75; WCAG guidance caps around 80. Headings should be shorter, ~20–40 characters. Mobile body can be 45–60. — [Scale Composer, line length](https://scalecomposer.com/learn/typography/optimal-line-length); [Prism MD](https://www.prismmd.app/blog/optimal-line-length-for-reading-ai-markdown); [Number Analytics, line length](https://www.numberanalytics.com/blog/mastering-line-length-typography)
- Stripe's success-page content order: payment confirmation heading → order summary (order/transaction number, date, product names, quantities/options, total incl. tax/discount) → payment information ("Paid with Visa ending in 4242 — $129.00") → next steps → support → security → optional personalization. "You don't need to recreate the full receipt, but provide enough detail" to verify the order matches expectations. — [Stripe, payment successful page design](https://stripe.com/resources/more/payment-successful-pages)
- Wise title copy: a few words, summarises what happened, no end punctuation. Description: one or two lines, adds detail without repeating, ends with a full stop. Primary button: one or two words, no full stop; "Done"/"OK" fit an end point, while "Continue"/"Next" imply more is coming. Secondary button: alternative relevant next step. — [Wise Design, Success screen](https://wise.design/patterns/success-screen)
- SEB confirmation copy = confirmation + instruction/information (what happens next) + optional added value; and "we don't write thank you everywhere. It becomes excessive and monotonous." For application flows the header only states the task completed successfully. — [SEB Design Library, Confirmation](https://designlibrary.sebgroup.com/components/pattern-confirmation)
- Order-confirmation anatomy treats the order number as prominent (and linkable to order history when logged in) and includes a timestamp. — [justfigma](https://justfigma.com/designing-order-confirmation-and-thank-you-page-ui-in-figma/)

### Inferences

- Suggested hierarchy for the 540px column: (1) status icon; (2) `<h1>` ~1.5–2rem, e.g. "Payment successful" / "Payment cancelled"; (3) one supporting line, 14–16px, `dimmed`, ≤ ~70 chars; (4) summary card: item/museum/tour name (strong), date/quantity, price, order reference in a monospace-ish or tabular style; (5) primary action, secondary as a text link.
- Keep the reference visible but secondary: a `Code`-style or tabular-numeral line, with a copy affordance labelled ("Copy reference") rather than an icon-only button.
- Avoid a marketing headline or thank-you-only header. State what happened first; thanks, if any, go in the supporting sentence.
- Don't repeat the same fact three times (headline, subline, card). Each block adds new information: status → reassurance/next step → what/where/how much → reference.
- Use Mantine `Title order={1}` for the status, `Text` for support, a `Paper`/`Card` for the receipt, and `Anchor`/`Button variant="subtle"` for the secondary path.

### Gaps

- No source gives an exact type scale for a 540px column; the scale above is an inference from measure guidance and Mantine defaults, not a tested spec.
- No evidence found on whether a "thank you" adds or hurts trust specifically on museum purchase pages.

## Layout

### Takeaway

Keep a single-column, top-anchored confirmation block. On mobile, put the primary action within thumb reach (bottom or right after the summary) and never bury it. A summary card belongs directly under the supporting sentence, before actions. A 540px column is already a good measure, so do not center-align long text.

### Cited Findings

- SEB: confirmation layout is always at the top of the content area; "In smaller devices, the button or button group is always placed at the bottom for better reachability"; on desktop, if there is no summary or secondary content, consider placing the confirmation centred "still left aligned". — [SEB Design Library, Confirmation](https://designlibrary.sebgroup.com/components/pattern-confirmation)
- Stripe's page includes order summary, payment info, next steps, support, security and personalization, i.e. the summary sits between the confirmation and the "what now" content. — [Stripe](https://stripe.com/resources/more/payment-successful-pages)
- Common shipped pattern: a centered card with a green check, "Order Confirmed" heading, order number, line-item receipt, totals and one "Continue Shopping" button. — [SERP Blocks, shadcn order confirmation pages](https://blocks.serp.co/blog/shadcn-order-confirmation-pages)
- Mobile success screen: primary action ("Done"/"Return to Home") most prominent; secondary ("View Receipt"/"Share") as text link or outlined button to avoid competing. — [Payment Successful](https://www.paymentsuccessful.com/2025/12/Mobile-Payment-Success-Screens.html)
- Checkout UX pitfalls: "Continue" and "Cancel" side by side both in grey; CTA hidden below the fold with no scroll cue; icon-only CTA without text; mobile CTA blocked by a cookie banner; "Next" near unrelated links. — [Medium, hidden checkout UX mistakes](https://medium.com/@andrew-chornyy/the-hidden-ux-mistakes-killing-your-ecommerce-checkout-a24779a1d2cc)

### Inferences

- At 360x640, above the fold should hold: icon + `<h1>` + one support line + the first rows of the summary (item, price) + the primary action, or at least a visible cue that it is next. A cancel page can be shorter: status, one line ("You were not charged"), and "Back to the museum"/"Try again".
- Recommended rhythm: 16px page padding, 8px base spacing, ~24–32px between blocks, ~12px inside card rows. Use a `Stack gap="md"`/`lg` rather than bespoke margins.
- Summary card content for a museum purchase: museum/tour name, date/time, quantity/ticket type, total, order reference. Consider a thin divider between "what" and "reference".
- Centered vs left: left-align the text column even if the icon/block is centered; centered multi-line body text is harder to read. For a 540px column on desktop, a centered block with left-aligned text is a reasonable compromise (SEB's "centred ... still left aligned").
- Keep the cancel page's actions close to the top: no giant empty area. Offer "Back to checkout" as primary and "Back to museum" as secondary.

### Gaps

- No direct source on 360x640 above-the-fold composition for outcome pages; the recommendation is inferred from reachability and CTA-visibility guidance.
- No museum-specific layout reference found.

## Motion

### Takeaway

Motion should be one short, purposeful entrance (~200–350ms, ease-out), ideally drawing the check rather than popping it, and it must collapse to a static final state under `prefers-reduced-motion`. Celebratory motion is optional and should scale down for repeat viewing; on an everyday checkout it mostly hurts.

### Cited Findings

- NN/g: animation in UX should be unobtrusive, brief, subtle, used as feedback rather than to induce delight; most animations 100–500ms; simple feedback ~100ms; substantial screen changes 200–300ms; 500ms starts to drag; ease-out for entering elements; the more frequent the animation, the subtler and shorter it should be; respect reduce-motion. Excessive motion is an accessibility issue (vestibular disorders, migraine). — [NN/g, animation duration](https://www.nngroup.com/articles/animation-duration/); [NN/g, purpose of animation](https://www.nngroup.com/articles/animation-purpose-ux/)
- Apple HIG: aim for brevity and precision in feedback animations; let people cancel motion; don't make people wait for an animation to complete; confirm completion only for significant actions because people expect success and mainly need to hear about failure. — [Apple HIG, Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback.md); [Apple HIG, Motion](https://github.com/incrediblecrab/apple-os-documentation/blob/main/human-interface-guidelines/foundations/motion.md)
- Emil Kowalski's rules (as summarized by third parties): 140–220ms for most UI transitions; never ease-in for UI; use ease-out, e.g. `cubic-bezier(0.23, 1, 0.32, 1)`; never scale from 0, start near scale(0.95) with opacity 0; animate only transform/opacity; apply a frequency test (100+ times/day → no animation; tens/day → near-imperceptible; rare moments get the delight budget); add reduced-motion fallbacks. — [UiChemy, Emil animate skill](https://uichemy.com/design-skills/emil-animate); [Kipt, emil-design-eng](https://kipt.me/guides/emil-design-eng-skill)
- Wise: "A moment of delight can quickly turn to dread if you see it 15 times a day." Consider how often a success screen recurs. — [Wise Design, Success screen](https://wise.design/patterns/success-screen)
- SVG checkmark craft: draw the stroke (stroke-dasharray → dashoffset 0) rather than popping the shape; "Scaling the whole icon in is simpler and works fine, but it feels more like a sticker than a confirmation." Keep it short; settle the container first, then animate the mark; announce success in text/a live region too. Use `pathLength="1"` to avoid JS length math; round line caps; circle first then tick (reverse reads as hesitant), with the tick starting just before the circle closes. Example draw ~320ms ease-out. Reduced-motion: `animation: none; stroke-dashoffset: 0;` (show the finished state). — [ExodeUI, checkmark animation](https://www.exodeui.com/learn/checkmark-animation); [Animation Handbook, Checkmark Draw](https://matinmonshizadeh.github.io/animation-handbook/animations/04-micro-interactions/checkmark-draw); [AI CSS Animations](https://www.aicssanimations.com/guides/success-animation-examples)
- WCAG 2.3.3 Animation from Interactions (AAA): interaction-triggered motion must be disableable unless essential; the documented technique is honoring `prefers-reduced-motion` in CSS and JS. "Reduced" should replace movement with a fade or instant change, not freeze meaning. 2.3.3 is AAA, so it is above the AA baseline, but the project constraint requires it anyway. — [Disability World, WCAG 2.3.3](https://www.disabilityworld.org/toolkit/standards/wcag/2-3-3-animation-from-interactions); [Oakmont, WCAG 2.3.3](https://oakmonttechnologies.com/wcag/2-3-3); [MotionSpec](https://motionspec.dev/blog/wcag-2-3-3-animation-from-interactions)

### Inferences

- Recommended success entrance: fade + slight scale of the mark's container (0.95 → 1, opacity 0 → 1, ~200ms ease-out), then draw the check (~250–320ms). Total under ~500ms. Optionally stagger the headline by ~60–80ms. Do not bounce, do not confetti, do not loop.
- Cancel/pending: no celebratory motion. A plain fade-in (or nothing) is right; avoid a shake, which implies error.
- Under `reduce`: render the final check instantly, keep opacity transitions only if needed, no scale/translate. Use Mantine's `useReducedMotion` (or a `matchMedia` check) plus a CSS `@media (prefers-reduced-motion: reduce)` fallback.
- This page is likely seen rarely (a purchase), so one restrained draw is affordable; but it is still a transactional page, so keep the "delight budget" small and never block the actions.

### Gaps

- No measured study found on whether check-draw animation improves trust or satisfaction versus a static icon; claims that it "feels earned" are designer opinion, not experiment.
- No guidance specific to Mantine's transitions API was verified here; implementation details would need the project's Mantine version docs.

## Accessibility

### Takeaway

After a client-side route change, move focus to the outcome `<h1>` (`tabindex="-1"`) and update the document title; announce the status with `role="status"` only where it is not already conveyed by navigation. Keep headings in order, word links/buttons by destination, and never let the tint be the only signal.

### Cited Findings

- WCAG 4.1.3 Status Messages: status messages must be programmatically determinable through role/properties so AT can present them without receiving focus. Sufficient technique: ARIA22 (`role="status"`) combined with G199 (provide success feedback). `role="status"` implies `aria-live="polite"` and `aria-atomic="true"`; adding an explicit `aria-atomic="true"` is advisable because some environments don't treat it as atomic by default. — [W3C, Understanding 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages); [W3C, ARIA22](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22); [W3C, G199](https://www.w3.org/WAI/WCAG22/Techniques/general/G199)
- Live regions must exist in the DOM before their content changes; if created dynamically, defer the content update to a later task. They are announced as plain text, so links/buttons inside may not be conveyed. Avoid headings inside `role="status"`/`alert` (screen readers generally don't announce them). Use `role="status"` for same-page success, and `role="alert"` for a success message that loads on a new page (Mass.gov's guidance). — [MDN, live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions); [Mass.gov, advanced ARIA](https://www.mass.gov/info-details/coding-web-applications-using-advanced-aria-techniques)
- SPA focus management: after a client-side route change, focus the new view's `<h1>` with `tabindex="-1"` and call `.focus()`; this orients screen-reader users, 67.8% of whom navigate long pages by headings first (WebAIM Screen Reader Survey #11, 2026). Update `document.title` too. Guard against focusing on initial mount and defer with `setTimeout(fn, 0)` until the DOM commits. Keep a visible focus ring for sighted keyboard users. Some teams also add a polite live region ("Navigated to …") because NVDA/Firefox and VoiceOver/Safari don't always announce the focused heading. — [A11yFlow, focus management in SPAs](https://www.a11yflow.dev/blog/focus-management-spa-accessibility); [Atyantik, accessible SPAs](https://atyantik.com/blog/accessible-single-page-applications); [Medium, accessible by design](https://medium.com/design-bootcamp/accessible-by-design-part-2-your-spa-single-page-application-is-broken-for-screen-readers-739769110ce1)
- Colour must never carry the message alone (WCAG 1.4.1); pair error/success colour with icon and text, and keep text at 4.5:1. Meaningful icons need 3:1 (WCAG 1.4.11). — [Aarup, error color](https://www.aarup.me/dictionary/error-color); [accessibility.build, WCAG 1.4.11](https://accessibility.build/wcag/1-4-11)
- Button wording: primary "Done"/"OK" ends a flow; "Continue"/"Next" imply more; secondary should be a relevant alternative. Avoid "Got it" where it could be misread as "the recipient got the money". — [Wise Design](https://wise.design/patterns/success-screen)
- Checkout pitfalls include "Continue" and "Cancel" side by side in grey, and icon-only CTAs without text. — [Medium, checkout UX mistakes](https://medium.com/@andrew-chornyy/the-hidden-ux-mistakes-killing-your-ecommerce-checkout-a24779a1d2cc)
- Platform a11y notes: Android `accessibilityLiveRegion="polite"`, iOS posts a dedicated accessibility notification; never rely on colour alone; success text ≥ 4.5:1. — [Payment Successful](https://www.paymentsuccessful.com/2025/12/Mobile-Payment-Success-Screens.html)

### Inferences

- On a full-page load (server-rendered outcome after a redirect), the browser already resets focus and announces the title; an assertive live region may be redundant or noisy. Reserve `role="status"` for the in-place update case (e.g. the page is client-rendered and the result arrives after mount). `role="alert"` on a fresh page risks double-announcement; note the trade-off rather than applying Mass.gov's rule blindly.
- Heading structure: one `<h1>` for the status ("Payment successful"); the summary card title should be `<h2>` ("Order summary") or a plain strong text if it isn't a real section. Don't skip levels.
- Focus on arrival: if the page is server-rendered, ensure the title is correct and focus is not trapped; if it is a client-side transition (e.g. from an embedded checkout), move focus to the `<h1>`.
- Link/button wording: "View order" / "Back to the museum" / "Try payment again" rather than "Click here" or a bare arrow. On cancel, make clear no charge occurred in text ("You were not charged").
- Icon-only copy buttons need an accessible name; the status icon is decorative next to the heading (`aria-hidden="true"`), since the heading conveys the status.
- Keyboard: primary action reachable first after the heading; no focus trap; visible focus ring on both schemes.

### Gaps

- No single authoritative source resolves when to use `role="status"` vs `role="alert"` vs plain focus management for a _redirected_ outcome page; guidance conflicts (Mass.gov vs SPA focus practice). The report should present the trade-off.
- No verified museum-app screen-reader testing was available; real AT testing (NVDA/VoiceOver) remains a gap.
