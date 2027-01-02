# International flight promotional credits

Promotions are **off by default**. No campaign, budget, eligibility policy or supplier funding has been activated by this change. Do not activate a campaign until the business, finance and fulfillment owners have approved the terms and reconciled a test payment end to end.

## Scope

The credit is per booking and per account per campaign. The verified person must be the primary traveller. Only live, unexpired international Duffel offers priced in USD qualify. Domestic and hotel-only bookings are excluded. The customer payable must be at least USD 1 after credit. The airline's price stays unchanged. IPNIA funds the difference. No currency conversion is performed.

Student status is reviewed manually through the operator's approved evidence process, with an eligibility end date. Senior age is checked on the first departure date against the campaign's configured age. The reviewer records the verified name and the date the age threshold is reached. The application does not collect identity documents. Establish an approved evidence channel, retention policy and reviewer access before opening claims.

## Funding and fulfillment

The existing checkout creates a Cashfree payment order. It does not create a Duffel airline order or transfer the promotional difference to a supplier. An operator must arrange and fund the supplier settlement process and reconcile the original provider fare, customer payment and IPNIA credit. Duffel order payment must match the provider's price. The campaign's funding and fulfillment references are operator attestations, not automatic transfers. Confirm Cashfree international USD collection is enabled for the merchant. Verify taxes, fees, refunds, cancellations, supplier price changes and unfulfilled payments with the business owner before activation.

Campaign budget is reserved atomically with a payment record in a MongoDB transaction. A unique redemption key prevents concurrent use by the same account. A confirmed Cashfree amount and currency must match the reserved payable before the redemption is marked redeemed. Failed or uncertain orders retain the reservation until an operator reconciles them. A reviewed release requires external confirmation of no charge. Reconcile pending/unknown orders and supplier fulfillment separately. Refunds and supplier settlement are not automated by this change.

## Operator setup

Use a MongoDB replica set supporting transactions. Prepare a reviewed JSON file with `id`, `termsVersion`, `terms`, `seniorAge`, `amountUsdCents`, `budgetUsdCents`, `fundingReference`, `fulfillmentReference`, `startsAt` and `endsAt`. For the requested offer, the amount is 10000 USD cents. Terms must explicitly cover eligibility, limits, expiration, redemption and cancellation. References must identify actual approved funding and the supplier settlement procedure.

From the backend directory, after review, run `node scripts/init-flight-promotion.js CONFIG.json create` to create an inactive campaign and its indexes. Test in an isolated environment first. Once verified, `node scripts/init-flight-promotion.js CONFIG.json activate` activates the stored campaign. Set `FLIGHT_PROMO_CAMPAIGN_ID` to its ID in the intended backend environment. The script never runs automatically. Disable the campaign by clearing that setting or marking the campaign inactive.

## Review and redemption

Authenticated customers request a claim after accepting the terms. An administrator can list pending claims with `GET /api/flight-promotions/review` and submit a decision to `POST /api/flight-promotions/review/:id`. Supply `decision`, `reviewReference` and, for approval, `verifiedName` plus `eligibleThrough` for students or `birthDate` for seniors. Birth date is used to calculate the eligibility date and is not stored by the promotion. Review evidence outside the application through the approved process.

Approved customers select “Use offer on a flight”, search and choose an eligible flight. The review and payment pages request a fresh server quote. The server recalculates the credit against the revalidated Duffel offer when creating the payment. Payment and redemption records retain the campaign and amounts. The admin endpoint `POST /api/flight-promotions/release/:orderId` accepts `noChargeConfirmed: true` and a reconciliation `reference` for failed or dropped payments after external reconciliation. Investigate unknown or pending payments before any manual adjustment.

## Verification before launch

Run the automated tests, then exercise an isolated MongoDB replica set and Cashfree sandbox with actual reviewed terms and a funded test campaign. Verify a genuine Duffel offer and supplier fulfillment, payment confirmation, concurrent duplicate requests, cancellation and refunds. No live payment or supplier booking was made during implementation.
