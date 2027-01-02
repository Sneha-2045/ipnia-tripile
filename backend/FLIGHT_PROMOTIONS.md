# International flight promotional credits

A funded campaign must be selected in the backend. No budget or supplier funding is created by the application. Do not activate a campaign until the business, finance and fulfillment owners have approved the terms and reconciled a test payment end to end.

## Scope

The credit applies to domestic and international live Duffel offers. A verified primary traveller may use one category per booking, on separate bookings over time. Duplicate reservations of the same offer are rejected. The fare must exceed the credit by at least one currency unit. The airline price stays unchanged and IPNIA funds the difference.

The USD credit is converted to the offer currency using the ECB daily reference cross rate, rounded to the currency's minor unit. These are reference rates for determining the promotional credit, not executable supplier settlement rates. The feed is cached for six hours and rejected after seven days. Currencies without an ECB rate or without Cashfree support are excluded. A signed, short-lived quote holds the rate through payment creation.

Student status is reviewed manually using a student ID or current enrolment evidence. Senior age is independently reviewed against the configured threshold on departure. The customer submits a date of birth confirmation, but the reviewer must independently verify it. Do not send identity documents through ordinary contact forms. Establish an approved evidence submission channel, retention policy and reviewer access before opening claims.

## Funding and fulfillment

The existing checkout creates a Cashfree payment order. It does not create a Duffel airline order or transfer the promotional difference to a supplier. An operator must arrange and fund the supplier settlement process and reconcile the original provider fare, customer payment and IPNIA credit. Duffel order payment must match the provider's price. The campaign's funding and fulfillment references are operator attestations, not automatic transfers. Confirm Cashfree international USD collection is enabled for the merchant. Verify taxes, fees, refunds, cancellations, supplier price changes and unfulfilled payments with the business owner before activation.

Campaign budget is reserved atomically with a payment record in a MongoDB transaction. A unique redemption key prevents concurrent use by the same account. A confirmed Cashfree amount and currency must match the reserved payable before the redemption is marked redeemed. Failed or uncertain orders retain the reservation until an operator reconciles them. A reviewed release requires external confirmation of no charge. Reconcile pending/unknown orders and supplier fulfillment separately. Refunds and supplier settlement are not automated by this change.

## Operator setup

Use a MongoDB replica set supporting transactions. For existing installations, create the unique redemptionKey index, then run `node scripts/migrate-flight-promotion-redemptions.js apply` during a maintenance window before allowing repeat bookings. The migration removes only the old per-user unique index and retains records. Prepare a reviewed JSON file with `id`, `termsVersion`, `terms`, `seniorAge`, `amountUsdCents`, `budgetUsdCents`, `fundingReference`, `fulfillmentReference`, `startsAt` and `endsAt`. For the requested offer, set amountUsdCents to 10000. Funding references must identify real approved funds and a supplier settlement procedure. Terms must explicitly cover eligibility, limits, expiration, redemption and cancellation. References must identify actual approved funding and the supplier settlement procedure.

From the backend directory, after review, run `node scripts/init-flight-promotion.js CONFIG.json create` to create an inactive campaign and its indexes. Test in an isolated environment first. Once verified, `node scripts/init-flight-promotion.js CONFIG.json activate` activates the stored campaign. Set `FLIGHT_PROMO_CAMPAIGN_ID` to its ID in the intended backend environment. The script never runs automatically. Disable the campaign by clearing that setting or marking the campaign inactive.

## Review and redemption

Eligibility requests can be submitted before a funded campaign is selected. The default senior threshold is 65 and can be set with `FLIGHT_BENEFITS_SENIOR_AGE`. To reuse those verified requests, configure the funded campaign with the same threshold and the eligibility policy version returned by `GET /api/flight-promotions/eligibility`. Customers must accept the funded campaign terms before using the credit.

Authenticated customers request a claim after accepting the terms. An administrator can list pending claims with `GET /api/flight-promotions/review` and submit a decision to `POST /api/flight-promotions/review/:id`. Supply `decision`, `reviewReference` and, for approval, `verifiedName` plus `eligibleThrough` for students or `birthDate` for seniors. Birth date is used to calculate the eligibility date and is not stored by the promotion. Review evidence outside the application through the approved process.

Approved customers select “Use offer on a flight”, search and choose an eligible flight. The review and payment pages request a fresh server quote. The server recalculates the credit against the revalidated Duffel offer when creating the payment. Payment and redemption records retain the campaign and amounts. The admin endpoint `POST /api/flight-promotions/release/:orderId` accepts `noChargeConfirmed: true` and a reconciliation `reference` for failed or dropped payments after external reconciliation. Investigate unknown or pending payments before any manual adjustment.

## Verification before launch

Run the automated tests, then exercise an isolated MongoDB replica set and Cashfree sandbox with actual reviewed terms and a funded test campaign. Verify a genuine Duffel offer and supplier fulfillment, payment confirmation, concurrent duplicate requests, cancellation and refunds. No live payment or supplier booking was made during implementation.

## Refunds and reconciliation

The recorded customer charge is the maximum amount that can be returned to the customer for a fully refunded payment. The original provider fare and the promotional credit are recorded separately. Supplier refunds and promotion budget restoration require operator reconciliation. This application does not automatically issue Cashfree refunds or supplier cancellations. Never return the promotional credit to the customer as cash. Confirm the actual refund and cancellation policies and processor capabilities before launch.
