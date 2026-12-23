# Render migration checklist

## Verified on 2026-12-18

The public `https://ipnia-tripile-p1c1.onrender.com/health` returned 200 with a connected database. The previous `https://ipnia-tripile.onrender.com` returned 503. The deployed IPNIA bundle contained both URLs. The repository's fallback, payment fallback and Vercel blog sitemap rewrite now use the newer URL. Confirm the service ownership and URL in the Render dashboard before changing settings.

A real filtered JSearch request returned 9 jobs and its next cursor returned 8. A Duffel search returned 159 offers, and Google Places autocomplete succeeded. Invalid login returned 401, invalid payment input returned 400, and an unsigned Cashfree webhook returned 401. CORS preflight for https://ipnia.com returned 204 with the expected origin and authorization headers. These checks did not create a booking or charge. A successful payment, authenticated user session, live webhook delivery and provider account settings remain unverified.

The locally configured Atlas URI resolved to database `test`, which contained 17 existing IPNIA collections including users, payments and JSearch caches. A read and an explicitly aborted transaction succeeded. No test record was committed. This does not establish that the new Render service uses the same URI or database. Confirm the intended database with the owner before setting its URI. Do not rename or migrate it based on its name alone.

The live itinerary endpoint returned 502. A separate minimal request using the local Gemini configuration returned HTTP 402 with RESOURCE_EXHAUSTED. Check billing and available credits in the Google AI project used by the new Render service. The local result does not prove the cause of the deployed error.

## Environment inventory

All Render variables below are server-side. Secret values belong only in the Render secret environment, never in Git or Vite. Required means required for the indicated feature, with core startup requirements marked separately. Configuration presence does not establish provider authorization. Dashboard access was unavailable, so the complete list of missing variables on the new account cannot be determined from the repository.

| Variable | Location / sensitivity | Requirement and impact |
|---|---|---|
| MONGODB_URI | Render secret | Core required. Database, users, payments, jobs, caches and content. Preserve the original database name and credentials. |
| JWT_SECRET | Render secret | Required for production authentication. Use the existing secret to preserve sessions. |
| JWT_EXPIRES_IN | Render public setting | Optional token lifetime, defaults to 7d. |
| FLIGHT_PRICE_AUDIT_SECRET | Render secret | Optional dedicated flight price signature key. Falls back to JWT_SECRET or a derived Duffel key. |
| JSEARCH_API_KEY | Render secret | Required for Global Careers searches. RapidAPI key for JSearch. |
| JSEARCH_API_HOST | Render public setting | Optional, defaults to jsearch.p.rapidapi.com. Other hosts are rejected. |
| JSEARCH_API_BASE_URL | Render public setting | Optional, must match the JSearch RapidAPI HTTPS origin. |
| JSEARCH_MONTHLY_CREDIT_LIMIT | Render public setting | Optional quota guard, defaults to 200. Match the subscription allowance. |
| JSEARCH_BILLING_CYCLE_START_DAY | Render public setting | Optional quota cycle day, defaults to 1. |
| DUFFEL_API_KEY | Render secret | Required for flight search and offer retrieval. Preserve intended test/live mode. |
| DUFFEL_API_BASE_URL | Render public setting | Optional Duffel API origin override. |
| DUFFEL_VERSION | Render public setting | Optional API version, defaults to v2. |
| DUFFEL_SUPPLIER_TIMEOUT_MS | Render public setting | Optional supplier timeout. |
| DUFFEL_HTTP_TIMEOUT_MS | Render public setting | Optional HTTP timeout. |
| CASHFREE_CLIENT_ID | Render credential | Core startup required with client secret. Cashfree orders. |
| CASHFREE_CLIENT_SECRET | Render secret | Core startup required. Cashfree orders and default webhook signature key. |
| CASHFREE_ENV | Render public setting | Set explicitly to sandbox or production. Defaults to sandbox. Must match VITE_CASHFREE_MODE. |
| CASHFREE_API_VERSION | Render public setting | Optional, defaults to 2025-01-01. |
| CASHFREE_WEBHOOK_SECRET | Render secret | Optional separate signature secret when supplied by Cashfree. Defaults to client secret. |
| GOOGLE_PLACES_API_KEY | Render secret | Required for hotel discovery, autocomplete and photos. Restrict to intended APIs. |
| GOOGLE_PLACES_PHOTO_MAX_WIDTH | Render public setting | Optional hotel photo sizing. |
| GEMINI_API_KEY | Render secret | Required for AI itinerary planning and server-side chat. |
| OLLAMA_BASE_URL | Render public setting | Required for blog generation, HTTPS in production. |
| OLLAMA_API_KEY | Render secret | Required for production Ollama gateway authentication. |
| OLLAMA_MODEL | Render public setting | Required for blog generation. |
| OLLAMA_TIMEOUT_MS | Render public setting | Optional blog generation timeout. |
| BLOG_AUTOMATION_ENABLED | Render public setting | Optional initial default. A saved database setting overrides it. |
| BLOG_DAILY_LIMIT | Render public setting | Optional daily publication target. |
| BLOG_TIMEZONE | Render public setting | Optional scheduling timezone, must be Asia/Kolkata for publishing. |
| BLOG_SCHEDULE_TIMES | Render public setting | Optional comma-separated publishing times. |
| RECRUITMENT_WEBHOOK_URL | Render sensitive URL | Optional outbound notification destination for applications. |
| RECRUITMENT_WEBHOOK_SECRET | Render secret | Optional bearer token for that destination. |
| FRONTEND_URL | Render public setting | Production browser origin and payment return base. Set to https://ipnia.com. |
| FRONTEND_DEV_URL | Render public setting | Optional development origin, defaults to http://localhost:8080. |
| API_PUBLIC_URL | Render public setting | Set to the new HTTPS Render origin for Cashfree callbacks and hotel photos. |
| NODE_ENV | Render public setting | Set production on Render. Controls production auth and payment behavior. |
| PORT | Render platform setting | Render supplies this automatically. Local default 5000. |
| HOTEL_BOOKING_DEPOSIT_INR | Render public setting | Optional fixed hotel deposit, defaults to 2999. |
| VITE_API_URL | Vercel public build setting | Set to https://ipnia-tripile-p1c1.onrender.com and redeploy. All backend requests use it. |
| VITE_CASHFREE_MODE | Vercel public build setting | Match CASHFREE_ENV, defaults to production. |
| VITE_RAZORPAY_KEY_ID | Vercel public build setting | Legacy course payment checkout key ID. Its separate backend is not part of the Render Express service. |
| RAZORPAY_KEY_ID | Separate legacy server credential | Required only if operating razorpay-server.js. |
| RAZORPAY_KEY_SECRET | Separate legacy server secret | Required only if operating razorpay-server.js. Never put in Vercel client variables. |

The former `VITE_GEMINI_API_KEY` was exposed to browser bundles. Chat now uses the backend Gemini key. After deploying the updated backend and frontend, remove the old Vite variable and rotate the exposed key with its provider. Do not remove the server-side Gemini key. The standalone Razorpay course checkout still calls ipnia.com/api/create-razorpay-order, which is not mounted by this backend. Verify its separate deployment before restoring that route. Do not substitute Cashfree for Razorpay.

## Backend routes

The Express service mounts `/api/flights` for search, streaming and deals, `/api/hotels` for Places search and photos, `/api/payments` for Cashfree orders, status and webhooks, `/api/auth` for signup, login and profile, `/api/itineraries` for planning and saved trips, `/api/careers` for recruitment, `/api/global-careers` for JSearch and saved jobs, and `/api/blog` for content and administration. The updated service adds `/api/chat` for the existing Gemini chatbot and administrator-only `/api/admin/integrations` for configuration status. The existing blog administration screen displays this status after deployment.

No Amadeus, SMTP/email delivery, external file storage or live forex API is implemented in the Express service. Contact links use mailto. Forex pages provide assistance. Resume files are stored in MongoDB. Duffel search and offer retrieval are implemented, but no Duffel order creation route was found. No separate scheduled worker or cron configuration was found in the repository. The blog scheduler runs in the web process and checks MongoDB every 30 seconds. Inspect the old Render account for external jobs and prevent duplicate schedulers before enabling publication on the new service.

## Deployment steps

1. In the new Render account, use a web service with root `backend`, build `npm ci && npm run build`, start `npm start`, and health path `/health`. Set the variables above for the features in use. Do not copy secrets into source control.
2. Confirm the Atlas URI points to the existing database, the user has the necessary permissions, and the new Render outbound addresses are allowed in Atlas Network Access. Keep the old service and database intact until verification completes.
3. Set `API_PUBLIC_URL` to the new HTTPS origin and `FRONTEND_URL` to the production site origin. The app also allows https://www.ipnia.com. Verify any separate Vercel preview origin explicitly.
4. Deploy the backend. Check `/health` and the administrator-only `/api/admin/integrations`. These show configuration presence, not provider credential validity. Check actual provider responses separately.
5. Set `VITE_API_URL` in the Vercel Production environment and redeploy the frontend. Vite embeds values at build time. Confirm the blog sitemap rewrite uses the same host.
6. In Cashfree, verify the callback URL `https://ipnia-tripile-p1c1.onrender.com/api/payments/webhook` and signature configuration. Keep existing webhook subscriptions until delivery to the replacement is verified. Orders include this URL in notify_url. The optional recruitment webhook is outbound and uses RECRUITMENT_WEBHOOK_URL.
7. Verify JSearch, flights, hotels, a real authorized login, Gemini planning and any enabled scheduled jobs. Test payment initialization in a provider sandbox with matching credentials and a valid test booking. Verify signed webhook delivery in the sandbox. Do not make a production charge or create a flight booking for testing.
