# Flight deal discovery

The existing Duffel offer-request integration supplies all displayed fares. Searches use one adult, one-way economy and an explicit airport pair and future departure date. The feed never calls Duffel in response to a visitor.

## Coverage and limitations

The bundled catalog is derived from the public-domain [OurAirports data](https://ourairports.com/data/), downloaded 2027-01-01. It includes airports marked as having scheduled service with three-letter IATA codes. This is an airport catalog, not a Duffel inventory or a schedule. Duffel's [place suggestions](https://duffel.com/docs/api/v2/places/get-place-suggestions) support place lookup and [offer requests](https://duffel.com/docs/api/v2/offer-requests/create-offer-request) require explicit slices and passengers. No worldwide route inventory or cheapest-destination endpoint was found in the reviewed API documentation.

The country markets and their origin and international target airports are configured in `src/data/flightMarkets.json`. Airports are checked against the bundled catalog on startup. The shared market cursor rotates across countries, alternating domestic airport pairs and international targets. A single-airport market such as Singapore searches internationally only. Dates vary from 7 to 140 days ahead. Search candidates never imply an operating route. Add markets and airport codes to the configuration to expand coverage. Searches remain sampled and depend on budget and supplier availability. The international pool also includes other configured market airports and connecting hubs. Update the catalog with `python3 scripts/import-airport-catalog.py /path/to/airports.csv` after downloading the source.

## Operation

MongoDB stores the cursor, shared lease, daily budget, search history and expiring live offers. The worker starts after the existing database connection. The default is two sequential searches per batch, a 12-minute interval and at most 240 searches per UTC day. One slot may refresh a recently observed route before expiry, with at most two consecutive refreshes. Other slots explore new candidates. A shared lease prevents multiple backend instances from running the same batch. An airport rejected by Duffel is skipped for 30 days when the rejected field is identifiable. Other candidates continue. On an empty cache, up to four sequential searches may be attempted per batch, with a one-minute retry interval until offers arrive. Provider-wide failures pause the worker, with a longer cooldown for authentication errors and rate limits. Duffel's reset header is respected on 429 responses. These limits cover discovery only; interactive searches share the provider's account limit.

Set `FLIGHT_DISCOVERY_ENABLED=false` to stop discovery. Tune `FLIGHT_DISCOVERY_BATCH_SIZE` (1–4), `FLIGHT_DISCOVERY_INTERVAL_MS` (60000–3600000), `FLIGHT_DISCOVERY_DAILY_LIMIT` (1–1000), and `FLIGHT_DISCOVERY_REFRESH_HOURS` (1–168). Check the account's Duffel terms, cost and rate limits before raising the budget. Test keys do not start the worker.

`GET /api/flights/deals` accepts page, limit, type (domestic/international), airline, currency, date, sort (price/price_desc/popular) and diverse=true. With `market=IN` (or another configured country code), the feed filters by origin country and keeps the lowest unexpired offer per directed airport route and currency across checked dates. Without a market it keeps the cheapest offer per operated itinerary and currency. Incomplete itinerary details fall back to the offer ID. With diverse=true, results alternate routes and prioritize different airlines before repeating them. Prices are sorted within currency groups. Popular sorts by representation among currently discovered itineraries. Expired offers are excluded even before MongoDB's asynchronous TTL cleanup. The feed uses a 15-second process cache and reports cacheHit and cacheReadMs.

`GET /api/flights/deals/metrics` reports persistent search counters and distinct route, destination and airline counts from retained search records (90-day retention). Offers retrieved counts raw provider offers across searches, including repeats. Accepted offers counts matching, live, unexpired offers. Search attempts are reserved before calling Duffel, so a process crash can leave an attempt without an outcome. The homepage links to a fresh flight search and booking continues through the existing flow.

Run `node scripts/audit-flight-deal-feed.js` from the backend directory for a read-only breakdown of stored, expired, legacy-grouped and itinerary-grouped counts. The homepage requests 12 cards per page.

MongoDB 5.0 or later is required for the feed aggregation. Ensure the application can create the new collections and TTL indexes. Live availability can change before booking.

## Market reporting

The homepage uses `GET /api/flights/deals?market=IN` and never starts a provider search. Use `type=domestic` or `type=international` to filter before ranking. Different currencies are displayed in separate groups and are never converted or compared numerically. Prices represent the lowest observed valid offers in the cache, not a guarantee of the lowest fare in the market. View Deal starts a fresh search.

The existing metrics endpoint includes a `markets` array with retained distinct searched routes, search attempts, successful searches, active stored offers, distinct airlines, cheapest active offer per currency and last successful search time. Search history is retained for 90 days. Legacy records without per-search counters contribute at most one recorded attempt and one success, so historical totals may be lower than actual. Active offer counts and prices change as offers expire.

Default budgets cannot guarantee simultaneously available offers in every country. Duffel offers expire, commonly within 15–30 minutes. At two searches per 12 minutes, refreshing all 12 markets and both journey types within that window is not possible. Review the account's rate limits, cost and desired coverage before adjusting the existing bounded settings. An empty market remains empty until a live search returns a valid offer.
