# Payment Confirmation ("Success") Page Design

Scope: the page a buyer lands on immediately after a Stripe Checkout redirect. Focus is a single, mobile-first confirmation page in a museum shop context, not the wider checkout flow.

## What jobs does the page serve, and in what order?

### Takeaway

The page's first job is to close the loop: say plainly that the payment/order happened, then give the buyer something durable (what was bought, an order reference, what happens next and when, how to get help). Trust and relief are not separate sections; they are the tone carried by every element. Emotional payoff matters because the ending is disproportionately remembered, but it should not replace the factual receipt.

### Cited Findings

- Memory of an experience is weighted toward its most intense moments and its ending, not an accurate average of the whole experience: the "peak–end rule" is a cognitive bias in which intense positive or negative moments and the final moments are heavily weighted in how people remember an event — [Nielsen Norman Group, The Peak–End Rule](https://www.nngroup.com/articles/peak-end-rule/)
- The end of a flow is a design opportunity: "Last impressions are lasting impressions", and a bright color, icon or lively illustration at the end of a successful interaction can solidify a good experience in users' memories — [Nielsen Norman Group, The Peak–End Rule](https://www.nngroup.com/articles/peak-end-rule/)
- As a positive example, TurboTax ends a complex tax-filing flow with a screen that celebrates relief and "does not attempt to overstay its welcome ... through content hooks or attempts to upsell other products" — [Nielsen Norman Group, The Peak–End Rule](https://www.nngroup.com/articles/peak-end-rule/)
- A GOV.UK confirmation page "reassure[s] users that they have completed a transaction and helps them understand what to expect next"; it must include a reference number if one exists, details of what happens next and when, contact details, links to likely next information/services, a feedback link, and a way to save a record (for example a PDF) — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- GOV.UK advises keeping the confirmation panel text brief because it is "only meant for a high-level explanation of what has happened", with short words that survive mobile zoom/wrapping; adding links, buttons or other interactive elements inside the green panel makes them inaccessible unless the panel/focus styles are changed to meet a minimum 3:1 contrast ratio — [GOV.UK Design System, Panel](https://design-system.service.gov.uk/components/panel/)
- Some users bookmark the confirmation page as a receipt: GOV.UK says to allow them to return to it when possible, and otherwise to respond helpfully to a bookmarked link (track an application, start a new one, what to do if there is a problem) — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- Trust is driven by four durable factors: design quality (including typos and broken links, which quickly degrade credibility), upfront disclosure (contact information, fees, return policy, shipping charges before billing), comprehensive/correct/current content, and connection to the rest of the web (external reviews, social presence) — [Nielsen Norman Group, Trustworthiness in Web Design](https://www.nngroup.com/articles/trustworthy-design/)
- Acknowledging an action means "displaying text to let the user know that the action they just invoked has been completed", which "removes uncertainty about implicit operations that the system is taking"; confirming means asking the user to verify they want to proceed — [Android Design, Confirming & Acknowledging](https://stuff.mit.edu/afs/sipb/project/android/docs/design/patterns/confirming-acknowledging.html)
- Stripe's success page is merchant-hosted: the redirect carries the Checkout Session ID, and the merchant looks up the session to display order confirmation details such as the customer's name or payment amount — [Stripe Docs, Customize redirect behavior](https://docs.stripe.com/payments/checkout/custom-success-page.md?payment-ui=stripe-hosted)
- Stripe warns that the landing page cannot be the only fulfillment trigger because "someone can pay successfully and then lose their connection to the internet before your landing page loads"; webhooks are the reliable confirmation of payment, and the landing page is an additional immediate-fulfillment path that can display fulfillment details, access links, and shipping/logistics details — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Shopify's order status page is "the final page of your store's checkout where customers can track their orders and view shipping updates", and it also lets customers begin shopping again and opt in to email updates if they checked out with only a phone number — [Shopify Help, Order status page](https://help.shopify.com/en/manual/orders/status-tracking)

### Inferences

- Recommended priority order for this page: (1) outcome in one plain sentence, (2) receipt essentials (items, total, order number, email used), (3) what happens next and when (ticket/entitlement delivery, pickup, shipping), (4) access to what was bought (e.g. "view your tickets"), (5) support/contact and feedback, (6) optional secondary actions (continue browsing). Anything that is not one of these is a candidate for removal on mobile.
- "Relief" and "trust" are served by specificity, not by extra copy: an order number, a total, the email address the receipt went to, and an honest next step do more than a generic "Thank you!".
- The page should not upsell or trap the user. NN/g explicitly praises an ending that does not overstay its welcome, and GOV.UK puts the feedback link after the transactional content.
- A single primary button is appropriate only if there is one obvious next step. If the purchase is a museum ticket or membership, the primary action is likely "view/open your ticket" rather than "continue shopping"; the receipt should still be visible above it.
- Because users may bookmark or reopen the page, it should be a stable, idempotent view keyed by order/session ID, not a one-time screen that breaks on reload.

### Gaps

- No public, itemized version of Baymard's order-confirmation guidelines was retrievable; Baymard's checkout research lists an "Order Confirmation & E-Mail" topic with 4 guidelines and 25 pages covering "the information and actions needed on the order confirmation page and order confirmation email", but the detail is behind Baymard Premium — [Baymard, Cart & Checkout UX Research](https://baymard.com/research/checkout-usability)
- No study was found that measures the relative priority of these page elements (e.g. receipt vs next step) with users.

## How much celebration is right, and when does a success state become noise?

### Takeaway

Celebrate the confirmed outcome once, briefly, and proportionally. A static or short checkmark/illustration plus a clear heading is the baseline; confetti is optional garnish, never the carrier of the message. It must collapse to a non-moving equivalent under `prefers-reduced-motion`, and the outcome must be announced to screen readers as a status message rather than by moving focus.

### Cited Findings

- A bright color, icon or lively illustration at the end of a successful interaction can reinforce a good experience; the TurboTax example celebrates relief at the natural end point rather than adding more content hooks — [Nielsen Norman Group, The Peak–End Rule](https://www.nngroup.com/articles/peak-end-rule/)
- WCAG 2.3.3 Animation from Interactions (Level AAA): motion animation triggered by interaction can be disabled unless the animation is essential; the intent cites distraction and nausea, and notes vestibular reactions including dizziness, headaches and potentially bed rest; solutions include avoiding unnecessary animation, providing a control, or using the user agent/OS reduce-motion setting — [W3C WAI, Understanding SC 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
- `prefers-reduced-motion` detects a device setting to minimize non-essential motion; scaling or panning large objects can be vestibular triggers, and the media feature is used to remove, reduce or replace motion-based animation — [MDN, prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
- WCAG 4.1.3 Status Messages (Level AA): status messages must be programmatically determinable through role or properties so assistive technology can present them without receiving focus; `role="status"` plus success feedback (ARIA22 + G199) is a sufficient technique for success messages — [W3C WAI, Understanding SC 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)
- The same WCAG guidance warns against `role="alert"` or `aria-live="assertive"` on content that is not important and time-sensitive, and notes that live regions can make an application too "chatty" for screen-reader users — [W3C WAI, Understanding SC 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)
- GOV.UK's confirmation panel is deliberately plain and brief: a short heading plus at most a reference number, with the guidance that interactive elements inside the colored panel need contrast fixes to be accessible — [GOV.UK Design System, Panel](https://design-system.service.gov.uk/components/panel/)

### Inferences

- For a museum purchase, one modest celebratory beat is proportionate: a check icon in the brand color, a short heading ("Your tickets are booked"), and optionally a one-shot, low-amplitude animation. Avoid looping confetti, sound, full-screen takeovers, or celebration on a pending payment.
- Celebration becomes noise when it repeats on every render, delays the receipt, covers content, cannot be dismissed, or contradicts the state (e.g. confetti while payment is still processing).
- Accessible alternative: render the heading and outcome text in the DOM immediately; put the announcement in a `role="status"` region (polite), not an assertive alert; do not move focus to the animation. Under reduced motion, swap the animation for a static icon or a short opacity fade (MDN's own example tones a scaling animation down to a dissolve).
- Motion should be one-shot and short. Continuous or scroll-linked motion belongs to WCAG 2.2.2 territory; keep the success page free of it.
- In dark mode, confetti and colored checkmarks need checking against the surface for contrast; a colored icon should not be the only signal of success (text must say it too).

### Gaps

- No reliable evidence was found that confetti or checkmark animations improve conversion, recall or satisfaction on a post-purchase page; NN/g's peak–end article supports emotional payoff at the end but does not test confetti. This should be treated as unproven.
- Apple's HIG motion/accessibility guidance could not be retrieved (developer.apple.com pages returned no readable content in this session).

## What do checklist-style guidelines recommend?

### Takeaway

Only GOV.UK and Stripe offer concrete, public, page-level checklists. GOV.UK is the strongest template: outcome panel with reference, next steps with timing, contact details, next-service links, feedback, and a saveable record. Stripe adds the technical split between "display the receipt" and "fulfill reliably". Baymard's specific order-confirmation guidelines are paywalled, and current Apple HIG / Material / Polaris guidance could not be verified.

### Cited Findings

- GOV.UK confirmation page must include: reference number if one exists; what happens next and when; service contact details; links to likely next information/services; a feedback link; a way to save a record of the transaction (e.g. PDF) — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- GOV.UK panel text should be brief and use short words/phrases that remain readable at different screen sizes and when zoomed on mobile; never use the panel for other information — [GOV.UK Design System, Panel](https://design-system.service.gov.uk/components/panel/)
- GOV.UK also recommends handling users who bookmark the confirmation page as a receipt, either by allowing return or by making the bookmarked view helpful (tracking, start again, problem contact) — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- Stripe: put `{CHECKOUT_SESSION_ID}` in `success_url`; on the success page retrieve the session and render order information; do not trigger fulfillment only from the landing page; set up a webhook handler; when a webhook is configured, Checkout waits up to 10 seconds for the server to respond before redirecting (not supported for organization-level webhook endpoints) — [Stripe Docs, Customize redirect behavior](https://docs.stripe.com/payments/checkout/custom-success-page.md?payment-ui=stripe-hosted) and [Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Stripe's fulfillment function should be idempotent (safe to call multiple times/concurrently for one session), check `payment_status`, fulfill line items, and record fulfillment status; it may provision access, trigger shipment, save payment details, send a receipt email, reconcile quantities, and update inventory — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Baymard's checkout research covers an "Order Confirmation & E-Mail" topic (4 guidelines, 25 pages) about "the information and actions needed on the order confirmation page and order confirmation email"; the public page does not disclose the guideline contents — [Baymard, Cart & Checkout UX Research](https://baymard.com/research/checkout-usability)
- Android/Material-era guidance: decide whether an action needs confirmation or acknowledgment at all; not every action does (e.g. a "+1" needs neither because the button state is the feedback); acknowledgment can include undo when the action was user-initiated and reversible — [Android Design, Confirming & Acknowledging](https://stuff.mit.edu/afs/sipb/project/android/docs/design/patterns/confirming-acknowledging.html)
- NN/g contributes principles rather than a page checklist: end the experience well (peak–end) and communicate trustworthiness through design quality, upfront disclosure, complete content, and external presence — [NN/g, Peak–End Rule](https://www.nngroup.com/articles/peak-end-rule/) and [NN/g, Trustworthiness in Web Design](https://www.nngroup.com/articles/trustworthy-design/)
- WCAG contributes two concrete page-level checks: status messages must be programmatically announced without focus (4.1.3, AA), and interaction-triggered motion must be removable (2.3.3, AAA) — [W3C WAI, 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) and [2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)

### Inferences

- A practical merged checklist for this one page: outcome heading; order reference; items + total + currency; where the receipt was sent; what happens next + timing; primary next action (open tickets / view order); support contact; feedback; saveable/shareable receipt; correct status announcement; reduced-motion behavior; light/dark contrast; works on reload/bookmark.
- Keep the technical truth underneath the page: the page renders from a verified session/order lookup, while fulfillment is webhook-driven and idempotent. The UI must not imply "paid" merely because the redirect happened.
- The museum app can borrow GOV.UK's structure while using Mantine components; the GOV.UK warning about interactive elements inside the colored panel argues for putting buttons outside the success banner.

### Gaps

- Baymard's 4 order-confirmation guidelines: not public.
- Apple HIG: no readable content retrieved.
- Material Design 3 and Shopify Polaris: no readable content retrieved; the Android "Confirming & Acknowledging" page used here is older Material-era guidance, not current M3.
- No published museum-sector checkout guideline was found in this session.

## How do real products structure their success pages?

### Takeaway

The verifiable shipped patterns split into two layers: the immediate confirmation page (Stripe-hosted redirect to a merchant page, GOV.UK panel, Shopify order status) and the durable order-status view. Strong products lead with outcome + reference, then status/tracking, then a way back into shopping or into the purchased thing. For the biggest consumer brands, only Baymard's testing roster could be verified, not their actual success-page layouts.

### Cited Findings

- Stripe Checkout (hosted): after payment the buyer is redirected to the merchant's `success_url` with the Checkout Session ID; the merchant's page looks up the session and decides what order information to show. Stripe's docs describe the success page as the place to "display a confirmation page with your customer's order information" — [Stripe Docs, Customize redirect behavior](https://docs.stripe.com/payments/checkout/custom-success-page.md?payment-ui=stripe-hosted)
- Stripe Payment Links expose an "After Payment" setting called "Don't show confirmation page", after which the buyer goes to a supplied landing URL with the session ID; this shows that Stripe's own confirmation page is a default that merchants commonly replace — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Stripe recommends the landing page render fulfillment details, links/information about services the customer can now access, and shipping/logistics details for physical goods — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Shopify: the order status page is the final checkout page, showing order progress and shipping updates; with supported carriers it shows real-time shipment location and the statuses Confirmed, On its way, Out for delivery, Delivered, Attempted delivery; it also lets customers shop again and opt in to email updates if they checked out with only a phone number — [Shopify Help, Order status page](https://help.shopify.com/en/manual/orders/status-tracking), [How order status pages work](https://help.shopify.com/en/manual/fulfillment/setup/order-status-page/understanding-order-status-pages.md)
- Shopify's signed-out access model: from the confirmation email the page is accessible for 3 weeks without login in the same browser (2 weeks across up to 5 browsers); after that the customer must log in or supply order number + the email/phone used at checkout; without that, only limited details show (items, total, discounts, status) while name, addresses, payment methods, shipping method and tracking are hidden; shared links also show only limited details — [Shopify Help, How order status pages work](https://help.shopify.com/en/manual/fulfillment/setup/order-status-page/understanding-order-status-pages.md)
- Shopify's page is explicitly both a receipt/tracking view and a re-entry point ("begin shopping again"), and it updates in real time as fulfillment changes — [Shopify Help, Order status page](https://help.shopify.com/en/manual/orders/status-tracking)
- GOV.UK's confirmation page is the public-sector reference pattern: green panel with "Application complete" and a reference number, then "We have sent you a confirmation email", "What happens next", and a feedback link — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- Baymard's latest checkout study tested 16 ecommerce sites including Apple, Best Buy, Etsy and Wayfair and distilled 1,350+ usability issues into 110+ standards; the public material does not expose each site's success-page layout — [Baymard, Cart & Checkout UX Research](https://baymard.com/research/checkout-usability)

### Inferences

- A credible above-the-fold mobile layout, synthesized from these patterns: outcome heading + short supporting line; order number; a compact receipt card (items, total, email sent to); the next-step block with timing; one primary button; support link. Celebration sits behind/above the heading, not in place of it.
- Shopify's separation of "limited public details" from "full details behind identity verification" is a useful model for a museum app whose Stripe purchase may not be tied to the signed-in account.
- Stripe's "10 second webhook wait" is a practical mobile constraint: the success page must render fast and must not block on fulfillment; show the receipt immediately and let entitlement status resolve asynchronously.

### Gaps

- No verifiable success-page structure was obtained for Airbnb, Etsy, Amazon, Apple Store, or a museum shop checkout. Baymard tested Etsy and Apple's checkouts, but its annotated examples are premium. Any description of those pages from memory would be unsourced and is deliberately omitted.
- Stripe's own default hosted confirmation page content was not documented in the retrieved pages (only how to replace/customize it).

## How should the page differ by state: confirmed, payment pending, signed-out / another account?

### Takeaway

Each state needs a different sentence, not a different decoration. Say only what is known: "confirmed" only after verified payment, "processing" while delayed payment methods settle, and "we've sent the receipt to the email used at checkout" when the viewer may not be the buyer. Never let the redirect alone imply payment.

### Cited Findings

- Stripe: some payment methods are not instant (ACH direct debit and other bank transfers); "funds won't be immediately available when Checkout completes"; delayed methods emit `checkout.session.async_payment_succeeded` later; "the status of the object is in processing until the payment status either succeeds or fails"; handle `checkout.session.async_payment_failed` too (for example, email the customer) — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Stripe's fulfillment check reads the Checkout Session's `payment_status` to decide whether fulfillment is needed, and the sample treats anything other than `unpaid` as fulfillable; automatic webhook fulfillment is required for delayed-notification payment methods because their state changes only after the Checkout Session completes — [Stripe Docs, Fulfill orders](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
- Stripe's success-page guidance is about displaying session-derived order information, while the payment truth comes from the session/webhook; the landing page is not guaranteed to be visited at all — [Stripe Docs, Customize redirect behavior](https://docs.stripe.com/payments/checkout/custom-success-page.md?payment-ui=stripe-hosted)
- Shopify's access rules show a concrete signed-out model: time-limited access from the confirmation email, then verification by order number + email/phone, with limited details (items, total, discounts, status) visible before verification and personal/payment/shipping details hidden; shared links show limited details only — [Shopify Help, How order status pages work](https://help.shopify.com/en/manual/fulfillment/setup/order-status-page/understanding-order-status-pages.md)
- GOV.UK treats the confirmation page as a potential bookmark/receipt and asks services to make the bookmarked return helpful even when the original transaction cannot be re-shown — [GOV.UK Design System, Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/)
- Acknowledgment exists to remove uncertainty about implicit system operations; when the operation is not complete, a message that implies completion would defeat that purpose — [Android Design, Confirming & Acknowledging](https://stuff.mit.edu/afs/sipb/project/android/docs/design/patterns/confirming-acknowledging.html)

### Inferences

- Confirmed (verified paid): "Payment received" / "Your order is confirmed" + order number + items + total + receipt email + what happens next + primary action. Green check, brief celebration.
- Pending (delayed method, session complete but payment processing): "Payment processing" or "We're waiting for your bank" + explicit "your order isn't confirmed yet" + expected timing + "we'll email you when it clears" + the order reference. Use a neutral/informational icon, not a success check or confetti. Do not grant the ticket/entitlement until confirmed.
- Failed (async payment failed): "Your payment didn't go through" + what to do (retry link / contact) + no blame. Never show it as success.
- Signed-out, purchase belongs to another account: avoid "your order" as a claim of ownership. Say "We've sent the receipt to the email used at checkout" and offer "sign in with that email to see it in your account". Show a limited summary (items, total, order number) and gate name/address/payment details, following Shopify's limited-vs-full model.
- Reopened/bookmarked link with no session: show the limited summary plus verification (order number + email) or a sign-in prompt; never a blank error page (GOV.UK).
- Wording honesty test: every state should name the outcome, the evidence, and the next event ("what happens when"). Avoid "Success!" as the only message, avoid "Your payment is complete" while processing, and avoid "Thank you for your purchase" when the viewer may not be the purchaser.

### Gaps

- No direct guidance was found on the exact wording for a "purchase belongs to another account" case in a museum/ticketing context; the Shopify model is an ecommerce analogue, not a museum-specific source.
- No source was found on how Stripe Checkout's own redirect behaves for every delayed payment method (i.e. exactly which `payment_status` the success page sees at redirect time); implementers should read the session in code rather than assume from the page copy.
