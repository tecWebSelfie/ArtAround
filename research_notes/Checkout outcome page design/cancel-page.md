# Checkout outcome page design: payment cancelled, failed, pending, abandoned

Scope: the page a buyer lands on after leaving Stripe Checkout (cancel/back), or after a payment attempt fails or is still processing. Web app, mobile-first, Mantine, light/dark, WCAG AA, reduced motion. Research conducted 2026-12-11. Vendor claims are labelled as such and should not be treated as peer-reviewed measurement.

## What is the cancel page's job, and how do the jobs rank?

### Takeaway

The page's first job is reassurance ("nothing was charged"), second is preserving the buyer's intent (what they were buying, that it is still available), third is a clear way forward (retry or return), and only last is explaining what happened. Explanation is constrained: the page often cannot honestly know the payment state from the URL alone, so it must say only what it knows.

### Cited Findings

- Stripe's `cancel_url` is optional: if set, Checkout displays a back button and sends the customer there "if they decide to cancel payment and return to your website"; if omitted, Checkout shows a generic Back button returning to a neutral cancelled-session page. Checkout Sessions expire 24 hours after creation by default. — [Stripe, Accept a payment](https://docs.stripe.com/payments/accept-a-payment?lang=python&platform=web); [Stripe API, Checkout Session `cancel_url`](https://docs.stripe.com/api/checkout/sessions/create?lang=dotnet); [phpguzzle.org summary](https://phpguzzle.org/en/php/stripe/checkout/)
- A browser return is navigation, not the payment result. A visit to the cancel URL means "the buyer chose to cancel and return": the page should say the checkout was cancelled and the order is not paid unless a retrieved session says otherwise. Closing the window is not defined by Stripe as a cancel-URL visit, so the page must not invent either a success or a cancellation when no return was recorded. — [Prism Pro, "Hosted-checkout returns and cancellations"](https://prismpro.io/resources/hosted-checkout-returns-and-cancellations-avoid-misleading-success-pages)
- The first thing people worry about after a failed payment is whether they were charged, so "nothing was charged" should be said first. — [Made Good Designs, payment failed screen examples](https://madegooddesigns.com/inspiration/ui/payment-failed)
- A practical copy structure for a failed payment is: acknowledge, reassure that no final charge was made (only if the logs support it), give the probable cause, list actions (retry, another card, wallet, contact bank), offer help. — [qstomy, "Payment declined"](https://qstomy.com/en/blog-posts/payment-declined-customer-support-ecommerce)
- Headout's redesign replaced a generic error page with a dedicated screen that confirmed the booking was still held, offered retry without re-entering details, and kept the layout focused; showing the itinerary card up front was needed for context, and the exit action was made an explicit "Cancel Booking" rather than an ambiguous back button. — [Headout Studio, "How we designed a calm path to completion"](https://backstage.headout.com/oops-payment-failed-how-we-designed-a-calm-path-to-completion)
- NN/g: error messages must offer constructive advice and reduce error-correction effort, not merely state the problem. — [NN/g, Error-Message Guidelines](https://www.nngroup.com/articles/error-message-guidelines)
- GOV.UK advises not to use validation-error styling for problems the user cannot fix (ineligibility, permissions, service problems), but to take the user to a page that explains the problem and what to do next. A cancel page is closer to that "service outcome" page than to a form error. — [GOV.UK Design System, Error message](https://design-system.service.gov.uk/components/error-message); [GOV.UK error summary](https://design-system.service.gov.uk/components/error-summary)

### Inferences

- Recommended priority for this page: (1) reassurance about money, (2) preserved intent (the tour/object, price, date, thumbnail), (3) primary next action, (4) a short explanation limited to known facts, (5) optional help link.
- "Explain what happened" should never outrank "nothing was charged" or "your tour is still here": a technical explanation has low value and high anxiety risk.
- Because the cancel URL is only a browser event, the page should retrieve the Checkout Session server-side when a session id is available and render the verified state (paid / unpaid / open / expired); otherwise it should use neutral wording that asserts only "no payment was completed on this page".
- A museum ticket is an intent-rich, low-frequency purchase: losing the selected tour/date is more costly than losing a generic cart, so context preservation deserves more weight than in a typical shop.

### Gaps

- No Baymard, NN/g or GOV.UK study specifically on post-checkout cancel landing pages was found; the ranking above is a synthesis of adjacent guidance, not a directly measured ordering.
- No public data quantifies how much each job (reassure vs. preserve vs. retry) contributes to recovery on this page type.

## Tone: how do guidelines and products avoid blame while staying honest?

### Takeaway

Name the event, never the person. Guidelines converge on neutral, specific, non-judgmental language with no humor and no "sorry/please", and shipped products pair a plain statement of what happened with an explicit statement about money. Honesty means not claiming a reason the system does not know (banks often decline generically).

### Cited Findings

- NN/g: take a positive tone and do not blame the user; avoid words like "invalid", "illegal", "incorrect"; avoid humor because it goes stale on repeat encounters. — [NN/g, Error-Message Guidelines](https://www.nngroup.com/articles/error-message-guidelines)
- GOV.UK: describe what happened and how to fix it, in plain English and positive language. Do not use technical jargon, words like "forbidden/illegal/you forgot/prohibited", "please" (implies a choice), "sorry" (does not help fix the problem), "valid/invalid", or "oops". Read the message aloud. — [GOV.UK Design System, Error message](https://design-system.service.gov.uk/components/error-message)
- Apple HIG: alert copy should be direct and use a neutral, approachable tone; avoid being oblique, accusatory, or masking severity. A good alert answers: what happened, why am I seeing this, and how do I proceed. — [Apple HIG, Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts); [Apple WWDC17, Writing Great Alerts](https://developer.apple.com/videos/play/wwdc2017/813)
- qstomy: avoid "It's your fault" and a blunt "Our site is working"; validate the emotion and guide with numbered actions. — [qstomy](https://qstomy.com/en/blog-posts/payment-declined-customer-support-ecommerce)
- Shipped copy examples:
  - "Your transaction was cancelled. No charges have been made. You can try again at any time." (with a red X and gradient heading) — [Aura Help Center](https://aura.zippiai.in/docs/common/other-pages/payment-cancelled)
  - "It looks like you canceled the payment process before it was completed. No worries—nothing was charged to your card." + "If you canceled intentionally and no longer need to make a payment, you don't need to do anything else." — [City Rain](https://www.cityraininc.com/payment-canceled)
  - "Your payment was cancelled, you have not been charged for this transaction." — [Cheltenham Town FC](https://www.ctfc.com/payment-cancelled)
  - "No worries! Your payment was cancelled and no charges were made. You can try again anytime when you're ready." — [Vex Marketing](https://vex.net.au/vex-marketing/cancel)
  - "If your account has been charged but you were redirected to this page, please do not make another payment immediately." (honest handling of uncertainty) — [Lancaster University Ghana](https://lancaster.edu.gh/payment-cancelled/)
  - "No stress, your spot's reserved for…" (Headout's tightened copy, chosen over longer reassurance) — [Headout Studio](https://backstage.headout.com/oops-payment-failed-how-we-designed-a-calm-path-to-completion)

### Inferences

- Recommended pattern for the museum page: state the outcome, then money, then what is preserved: "Checkout cancelled. Nothing was charged, and your tour is still in your cart."
- For a decline, attribute to the bank/system where true: "Your bank declined this payment" rather than "Your payment failed" or "You entered an invalid card". If the reason is unknown: "The payment didn't go through. You haven't been charged."
- Do not apologize for a user-initiated cancel, and do not congratulate either. "Cancelled" (intentional) and "didn't go through" (unintentional) are different events and should not share the word "failed".
- Avoid "Oops", "Uh oh", "Payment failed!" and exclamation marks; these read as alarm or flippancy in a financial moment.
- Honesty rule: never state a decline reason (insufficient funds, fraud) unless the provider explicitly returned it; many declines are intentionally generic for security.

### Gaps

- No controlled study comparing tone variants on cancel pages; the copy examples are descriptive, not measured.
- The Aura example combines reassuring copy with alarm styling (red X, pulsing animation, gradient), which conflicts with the calm-tone guidance; it is included as an example of copy, not of visual treatment.

## Failure vs. cancellation: what should differ between "you cancelled", "card declined" and "payment pending"? Which states merge?

### Takeaway

These are different states with different truths and different safe actions. User cancellation and a no-attempt expiry can share one neutral page; a repairable decline needs its own error-but-recoverable wording; pending/unknown must never offer a blind retry; a verified success must never render the cancel page.

### Cited Findings

- Payment-failure state table: a timeout means the result is unknown (whether money left the account, and when they will know) and must not be pushed into an instant retry that could charge twice; a bank decline means the bank refused it (not the app), whether retrying makes sense, and never blame the user or show a raw bank error code; a retry must say what will happen this time and that the earlier attempt will not also go through. — [Utkarsh Panwar, Payment Error UX](https://www.utkarshdesign.com/guides/payment-failure-ux)
- Example copy from the same guide: "Checking with your bank" (timeout, main action "Check status", no retry yet); "Your bank declined this payment" + "You haven't been charged." + "Pay another way"; "Payment didn't start" + "Nothing was charged."; "Payment cancelled" + "You closed the bank's verification step, so nothing was charged."; "Paid" + "the earlier attempt didn't charge you." — [Utkarsh Panwar](https://www.utkarshdesign.com/guides/payment-failure-ux)
- Pending is a real state, not a failure: transactions can be created, pending, authorising, processing, completed, declined, cancelled, refunded or reversed. A pending transaction should not show an alarming red error; it can say the payment is still being processed and will update on confirmation. Different failures need different recovery actions: retry is wrong for a timeout, right for a validation fix, may need a restart for an expired session, and another method for an issuer decline. — [DEV Community, "Designing Payment Error States Users Can Actually Understand"](https://dev.to/demyan_velichkov_00471f22/designing-payment-error-states-users-can-actually-understand-17m)
- A useful state machine for checkout: ready, submitting, requires customer action, repairable decline, use another method, outcome unknown, confirmed, final failure. If the outcome is unknown, query the existing payment attempt by stable identity; do not create a second financial intent because the browser timed out. An unknown outcome should say confirmation is in progress, preserve the order reference, and explain that the customer should not pay again yet. — [Noor Yasser, Checkout Error Recovery](https://nooryasser.com/articles/checkout-error-recovery-design)
- Card authorization is not capture: a temporary hold can appear without a final charge, and if the booking is cancelled while the amount is only authorized, the payment is not captured and the bank releases the hold. There is then no refund because nothing was charged; the hold can take days to drop off. — [Zenamu Help Center](https://help.zenamu.com/en/articles/14035403-canceled-payments); [Zenamu, client doesn't see a refund](https://help.zenamu.com/en/articles/15231798-client-doesn-t-see-a-refund-after-cancelling-a-booking-card-payment)
- Headout distinguishes "hard errors" (fraud blocks, inventory, external factors; user often must start over) from "soft errors" (bad CVV, insufficient funds, temporary bank decline; usually recoverable in-session): 8% vs 20% of attempts. — [Headout Studio](https://backstage.headout.com/oops-payment-failed-how-we-designed-a-calm-path-to-completion)
- On the cancel URL, the honest default is "cancelled, not paid" unless a retrieved session says the payment was paid; a success page must not always claim success either, because delayed methods can complete with `payment_status` still unpaid. — [Prism Pro](https://prismpro.io/resources/hosted-checkout-returns-and-cancellations-avoid-misleading-success-pages)
- Templated error categories worth separating: card declined, temporary processing problem, verification required, invalid payment information, payment still processing, duplicate transaction detected, payment method unavailable. Never expose raw provider codes such as `processor_declined`, `do_not_honor`, `gateway_timeout`. — [DEV Community](https://dev.to/demyan_velichkov_00471f22/designing-payment-error-states-users-can-actually-understand-17m)

### Inferences

- Merge into one neutral "no payment happened" page: user pressed back/close, the Checkout Session expired with no attempt, or the buyer simply abandoned. Wording: "Checkout cancelled. Nothing was charged." Primary action: return to the tour (with cart intact). No red.
- Keep separate as "declined / repairable": a real attempt was refused. Wording names the bank where known, asserts no charge, and offers "Try again" and/or "Use another payment method". Show the item and amount.
- Keep separate as "pending / unknown": never show a retry as primary; show "We're confirming your payment", the order reference, a status action, and "don't pay again yet". A progress indicator must respect reduced motion.
- Keep separate as "paid": if the session verifies as paid on the cancel URL, render the success state instead; never show cancel copy over a paid order.
- A "cancelled authentication" (buyer closed the bank's 3-D Secure step) is technically a cancel but is better grouped with the decline/retry page than with the intentional "I changed my mind" cancel.
- For a museum app, "pending" is realistic with delayed payment methods and wallet flows; designing it as a first-class state prevents double purchases of the same timed entry.

### Gaps

- No museum-ticketing-specific state taxonomy was found; the state list above is adapted from e-commerce and payments guidance.
- Decline reason availability varies by provider; the page must be designed for the generic-decline case as the default, not the exception.

## Recovery patterns: keeping the selected item, retry paths, secondary actions, saved cart. What is measured to matter?

### Takeaway

Preserving the cart, the selected tour/date and non-sensitive details is the highest-confidence recovery lever in the literature; a retry that avoids re-entry is what actually converts. Measure recovery (retry started → retry completed), not just the cancel page's bounce rate.

### Cited Findings

- Baymard: never clear entered data on error, especially card data; 34% of sites fail to retain data after a validation error, and clearing sensitive fields was observed as a direct cause of abandonment. Payment errors have a low recovery rate in testing, so recovery should be almost effortless. — [Baymard, Payment UX](https://baymard.com/blog/payment-ux); [Baymard, Checkout UX guide](https://baymard.com/learn/checkout-flow-ux-optimization)
- Baymard: preserving user input is a documented checkout guideline; adaptive, specific messages improve recovery, and users who get stuck on a vague message are almost guaranteed to abandon. — [Baymard, Adaptive validation error messages](https://baymard.com/blog/adaptive-validation-error-messages); [Baymard guideline 720 summary](https://baymard.com/learn/checkout-flow-ux-optimization)
- Headout: nearly 1 in 3 users who hit a soft payment error did not try again (~6% of total order attempts lost). After the redesign, 6 in 10 users who hit a payment error completed on the second attempt, with ~5% overall conversion lift (company-reported). — [Headout Studio](https://backstage.headout.com/oops-payment-failed-how-we-designed-a-calm-path-to-completion)
- Utkarsh Panwar: one consistent error pattern across payment flows reduced failure-related drop-off by 20% and repeated user mistakes by 25%, across 15+ validated screens (author-reported project outcomes). — [Utkarsh Panwar](https://www.utkarshdesign.com/guides/payment-failure-ux)
- Keep the order summary, shipping choice and totals visible after a failure; map the message to decline codes so a temporary issue leads with "Retry payment", stale card data with "Update card details", and a bank decline with "Try another payment method". Track failure/recovery rates, churn and support tickets split by device, method and buyer type. — [Ecom Design Pro](https://ecomdesignpro.com/payment-failure-recovery)
- Preserve cart lines, address, delivery method, discount, tax and total when still valid, then revalidate inventory, promotion eligibility, shipping rate and final amount before another attempt; identify any changed value rather than silently preserving stale data. — [Noor Yasser](https://nooryasser.com/articles/checkout-error-recovery-design)
- WCAG 2.2 Redundant Entry uses checkout as a direct example: after an incorrect card number, submitted information should not be cleared from the form. — [W3C, Understanding Redundant Entry](https://w3.org/WAI/WCAG22/Understanding/redundant-entry.html), cited by [Noor Yasser](https://nooryasser.com/articles/checkout-error-recovery-design)
- Shipped products: keep the rest of the form filled so only payment changes; place the error next to the payment fields, not only in a disappearing toast; use `role="alert"` for screen readers. — [Made Good Designs](https://madegooddesigns.com/inspiration/ui/payment-failed)
- The Stripe `cancel_url` back button is the only recovery affordance Stripe provides on the hosted page; the merchant's page must supply retry and browsing paths. — [Stripe API reference](https://docs.stripe.com/api/checkout/sessions/object)

### Inferences

- Minimum viable recovery content: item summary (thumbnail, title, date/time, quantity, price), "your cart is saved" statement, primary retry, secondary "keep browsing" that does not clear the cart, and a help link.
- Retry should return to checkout with the cart and buyer details prefilled; if the session expired, create a new session rather than showing a dead retry.
- For logged-in buyers, persist the cart server-side so closing the tab is recoverable; for guests, a short-lived server cart or a session cookie is better than nothing, and the page should say what will happen ("Your selection is saved for 24 hours" only if true).
- Secondary "keep browsing" should be a text link or low-emphasis button, not compete with retry; on a museum site it can lead back to the tour listing or the museum page.
- Metrics that matter: cancel-page → checkout-restart rate, restart → completed purchase rate (recovery rate), duplicate-attempt rate, support contacts per 1,000 cancels, and time-to-recover. Page-level "cancel page bounce" is a vanity metric because the buyer has already left checkout.
- Instrument the reason dimension (user cancel vs. decline vs. pending vs. expired) so recovery can be compared across states and devices.

### Gaps

- No public benchmark for cancel-page recovery rates; Headout's and Panwar's numbers are self-reported project outcomes with no published methodology.
- No evidence was found on whether showing the item image vs. only the title changes recovery; this needs the app's own A/B test.

## Visual language: iconography and color for neutral-cancel vs. error, full page vs. modal, avoiding alarm

### Takeaway

Reserve strong error color for a real error, and even then prefer a softened warning treatment for a recoverable decline. A neutral cancellation should look neutral. Use a full page rather than a modal, pair every icon with text, and avoid motion that suggests urgency.

### Cited Findings

- Material Design 3 defines four error roles (`error`, `on error`, `error container`, `on error container`): error for attention-grabbing fills/icons/text indicating urgency, error container for a bounded error message. Error roles are static across dynamic color schemes but still adapt to light and dark themes. Material has no universal success or warning role; products define named, accessible tokens if needed. — [Material Design 3, Color roles](https://m3.material.io/styles/color/roles); [Material 3 custom colors](https://m3.material.io/styles/color/advanced/define-new-colors)
- Material's earlier guidance recommends a warmer hue such as red or orange for error states, with legible contrast; baseline error is `#B00020`. Alert dialogs are for blocking errors, snackbars for peripheral transient errors, not critical persistent ones. — [Material Design, Errors](https://m1.material.io/patterns/errors.html); [Material color system](https://material.io/design/color)
- NN/g: reserve error styling for errors only; warnings should not look like errors; use at least three redundant, accessible indicators (label, icon, border, shading) reserved exclusively for errors/warnings; if animation is non-essential, keep it 100–500 ms. Modals have a high interaction cost and should be reserved for consequential, actionable decisions; banners/toasts/popovers suit passive warnings. — [NN/g, An Error Messages Scoring Rubric](http://www.nngroup.com/articles/error-messages-scoring-rubric); [NN/g, Hostile Patterns in Error Messages](https://www.nngroup.com/articles/hostile-error-messages)
- GOV.UK uses red only for validation errors tied to an input, not for service-level problems; service-problem, page-not-found and unavailable pages have their own patterns. — [GOV.UK Design System, Error message](https://design-system.service.gov.uk/components/error-message)
- Shopify Polaris banner tones are info, success, warning and critical: warning banners are yellow, critical banners red and used sparingly; warning/critical (`role="alert"`) should not be used for information that does not need immediate action. Informational banners are dismissible. Inline form errors use red text directly below the field. — [Shopify Polaris, Banner](https://polaris.shopify.com/components/feedback-indicators/banner); [Shopify Dev Docs, Alerts](https://shopify.dev/docs/apps/design/user-experience/alerts)
- Apple HIG: match the significance of feedback to its delivery; passive status can be ambient, while a warning about possible data loss must interrupt. Use alerts sparingly and only for critical, ideally actionable information. — [Apple HIG, Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback); [Apple HIG, Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts)
- Headout's case study: red was the main warning color on payment error screens, but it triggered panic and led users to abandon; they moved to yellow, using the traffic-light analogy (red = stop/irreversible, yellow = pause/recoverable). Earlier iterations with a bright pink gradient, countdown timer and a large warning banner felt loud and increased stress. — [Headout Studio](https://backstage.headout.com/oops-payment-failed-how-we-designed-a-calm-path-to-completion)
- Shipped cancel pages often use an X icon and red/orange gradient heading even for a user-initiated cancel (Aura), while others keep it plain text (Cheltenham, City Rain). This inconsistency is descriptive, not evidence of best practice. — [Aura](https://aura.zippiai.in/docs/common/other-pages/payment-cancelled); [Cheltenham Town FC](https://www.ctfc.com/payment-cancelled); [City Rain](https://www.cityraininc.com/payment-canceled)

### Inferences

- Neutral cancel: default surface, an outline icon (back arrow, info, or an empty circle), heading in normal text color, primary button in the brand/primary color. No red, no warning triangle, no pulsing X.
- Declined: a warning-toned inline panel or a single warning icon plus text, not a full-screen red state; keep the page background neutral so the item summary and retry stay legible. Red is justified only for a hard, non-recoverable failure.
- Pending: informational tone with a subdued progress indicator; if animated, honor `prefers-reduced-motion` and provide a static alternative.
- Full page, not modal: the buyer has already left the payment page and this is a navigation destination; modals should be reserved for a decision (e.g., confirming "leave checkout?"), not for delivering an outcome. A full page also gives room for the item summary and a persistent primary action.
- Use one icon per state, always with text; never rely on color alone (WCAG 1.4.1). Ensure 4.5:1 text contrast and 3:1 for icon/border in both schemes (WCAG 1.4.3, 1.4.11).
- Mantine mapping (inference for this stack): `ThemeIcon` + `Title` + `Text` + `Card` for the order summary + `Button` (primary) and `Anchor`/`Button variant="subtle"` (secondary); `Alert` with `color="yellow"` for a decline and `color="blue"`/neutral for pending; avoid `color="red"` for a plain cancel.
- Dark scheme: use semantic tokens rather than fixed hex; a light-red container at full saturation is harsh on dark surfaces, so prefer the container/on-container pair.

### Gaps

- No museum or cultural-sector visual research was found; the color recommendations are extrapolated from e-commerce and design-system guidance.
- There is no measured evidence that a specific icon (X vs. back arrow vs. info) changes anxiety or recovery; Headout's color finding is a single company case study.

## Mobile-first specifics: where the primary action sits, what to show above the fold

### Takeaway

Put the primary action in the bottom third, ideally as a full-width sticky bottom button, and put the reassurance plus a compact item summary above it. Lead the first screen with the outcome and money statement, not with an illustration.

### Cited Findings

- Stripe's mobile checkout guidance: primary actions ("Continue", "Place Order", "Pay") should stand out, use full-width buttons with generous padding, and stay sticky at the bottom when scrolling; place them where thumbs naturally land, in the lower half of the screen, not the top. Prefer specific labels such as "Pay $42.98" over "Continue". Give feedback (loading state) on tap. — [Stripe, Mobile checkout UI](https://stripe.com/resources/more/mobile-checkout-ui)
- Thumb-zone guidance: the bottom third is the natural reach zone for one-handed use, the middle requires a stretch, and the top third/far corners often need a second hand; put the primary CTA bottom-center (works for left- and right-handed users), secondary actions in the middle, and avoid destructive actions next to primary ones. Sticky bottom CTAs are the standard fix for long pages. — [BTNG.studio](https://www.btng.studio/articles/mobile-checkout-optimization-guide); [Mandalium](https://mandalium.com/en/blog/thumb-test-mobile-cta-one-handed); [Plerdy](https://www.plerdy.com/mobile-ux-checkout-checklist/)
- Tap-target minimums: WCAG 2.2 SC 2.5.8 (AA) requires 24×24 CSS px or equivalent spacing; Apple recommends 44×44 pt and Material 48×48 dp. These are floors, not comfortable targets. — [W3C target size understanding](https://w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), summarized by [Mandalium](https://mandalium.com/en/blog/thumb-test-mobile-cta-one-handed); [Plerdy](https://www.plerdy.com/mobile-ux-checkout-checklist/)
- Steven Hoober's grip research (1,333 observations): about 49% hold the phone one-handed, 36% cradle it and tap with the other thumb, 15% use two hands; the thumb does most of the interacting. Vendor pages quote different headline numbers (e.g., "75% of interactions"), so treat the exact percentage as source-dependent. — [Metricuno summary](https://www.metricuno.com/thumb-friendly-design); [BTNG.studio](https://www.btng.studio/articles/mobile-checkout-optimization-guide)
- Mobile cart abandonment is higher than desktop: 79.92% mobile vs. 69.19% desktop in Dynamic Yield's benchmark, with Baymard's 50-study average at 70.22%. — [Baymard, cart abandonment](https://baymard.com/research/cart-abandonment-rate); [Glued summary of Dynamic Yield](https://www.getglued.co/insights/cart-abandonment-statistics)

### Inferences

- Above the fold on a 360×640-ish viewport: one-line state heading ("Checkout cancelled"), one-line money reassurance ("Nothing was charged."), a compact order summary (thumbnail, tour name, date, total), then the primary CTA. Keep the explanation below the fold or as one short line.
- Primary action: full-width button in the bottom third or in a sticky bottom bar with safe-area padding; label it with the outcome ("Try payment again", "Back to your tour"), not "Continue".
- Secondary action: a text link below or beside the primary, never a second equally weighted button; "Keep browsing" should not clear the cart.
- Keep the page short. A cancel page is a reassurance page, not a receipt: one screen plus a summary is enough; long explanations push the CTA out of the thumb zone.
- Do not put the only way forward in the top-right corner (a common trap on cancel pages), and do not rely on hover states.
- Use 16px minimum body text on mobile, allow text to reflow at 200%, and test with the on-screen keyboard only if the page has an input (it usually should not).
- Respect safe areas (notches, home indicator) on the sticky bar, and ensure the browser toolbar does not hide it.

### Gaps

- No evidence was found on the ideal above-the-fold composition for cancel pages specifically; the recommendation is extrapolated from mobile-checkout CTA guidance.
- Vendor claims of conversion lifts from sticky CTAs (e.g., 5–12%, 34% tap-rate) are not independently verified and should not be used as expected effect sizes.
