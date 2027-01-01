# IPNIA Payment API (Cashfree + MongoDB Atlas)

## Render deployment

For the existing `ipnia-tripile` web service, set the root directory to `backend`, the build command to `npm ci && npm run build`, the start command to `npm start`, and the health check path to `/health`. The root `render.yaml` records these settings for Blueprint users. A dashboard-managed service must be updated in its own settings.

Keep the existing production environment values in Render. The backend requires `MONGODB_URI`, `CASHFREE_CLIENT_ID`, and `CASHFREE_CLIENT_SECRET`. Retain the configured `CASHFREE_ENV`, webhook settings and all other integration variables. Render supplies `PORT` automatically. Atlas must allow connections from the service's outbound addresses and the database user must have the required permissions.

`/health` returns 200 only after MongoDB connects and Cashfree configuration validates. It returns 503 while unready or disconnected. `/health/live` checks HTTP liveness only. Neither endpoint issues a database query. Startup logs include stage durations and redacted errors. Secondary JSearch indexes initialize in the background and log failures separately.

Verify a deployment by checking the startup logs for `Health endpoint ready` and requesting `/health`. If MongoDB fails, check the Atlas network access list, database user credentials and URI in the Render environment. Do not paste credentials into logs or support tickets.

## Careers recruitment API

The careers feature uses MongoDB collections `careerjobs` and `careerapplications`.
Vacancies start as drafts and only records with `status: "published"` appear publicly.
New user accounts receive the `candidate` role and cannot administer recruitment. An existing trusted account must be promoted out of band by an operator with database access (set `role` to `recruiter` or `admin` on that user's record); never expose role assignment through signup or a public endpoint.

Candidate resumes are accepted as PDF, DOC, or DOCX up to 5 MB, checked against the extension, declared MIME type and file signature, then stored in MongoDB. Resume download and application review require a recruiter/admin account. Consider your MongoDB access controls and retention policy when operating this feature.

To notify a recruitment channel, configure `RECRUITMENT_WEBHOOK_URL` and optionally `RECRUITMENT_WEBHOOK_SECRET` on the API service. The API sends a small `career_application_received` event containing the application ID, role, department and timestamp; it does not send candidate contact details or the resume to the webhook. Without a configured webhook, applications remain available in the recruiter dashboard.

Production-ready **payment-only** backend for the IPNIA travel website.

> This service does **not** replace or modify the existing React/Vite frontend on S3 + CloudFront.  
> Flight/hotel booking APIs are intentionally **not** implemented yet — the layout is modular so they can be added later.

---

## 1. Architecture

```
React Frontend (https://ipnia.com)
        │  HTTPS REST
        ▼
Node.js + Express (https://api.ipnia.com)
        │
        ├──► Cashfree Payment Gateway
        │         │
        │         └── webhook ──► POST /api/payments/webhook
        │
        └──► MongoDB Atlas
```

| Layer | Technology |
|-------|------------|
| Frontend | Existing React/Vite on S3 + CloudFront + Route 53 |
| Backend | Node.js + Express |
| Payments | Cashfree PG API |
| Database | MongoDB Atlas + Mongoose |

---

## 2. Folder structure

```
backend/
├── src/
│   ├── config/
│   │   ├── database.js
│   │   └── cashfree.js
│   ├── controllers/
│   │   └── paymentController.js
│   ├── models/
│   │   └── Payment.js
│   ├── routes/
│   │   └── paymentRoutes.js
│   ├── services/
│   │   └── cashfreeService.js
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   └── validatePayment.js
│   ├── app.js
│   └── server.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Future modules (not included yet):

```
src/routes/flightRoutes.js
src/routes/hotelRoutes.js
src/routes/bookingRoutes.js
```

Mount them in `src/app.js` next to `/api/payments` without rewriting payments.

---

## 3. Prerequisites

- Node.js **18+**
- npm 9+
- MongoDB Atlas account
- Cashfree merchant account (Sandbox first)
- (Production) AWS EC2, domain `api.ipnia.com`, Nginx, SSL

---

## 4. Required npm packages

```bash
cd backend
npm install
```

**Dependencies**

| Package | Purpose |
|---------|---------|
| `express` | HTTP API |
| `mongoose` | MongoDB ODM |
| `dotenv` | Environment variables |
| `cors` | CORS allowlist |
| `helmet` | Security headers |
| `morgan` | Request logging |
| `express-rate-limit` | Rate limit create-order |
| `uuid` | Unique IPNIA order IDs |

**Dev**

| Package | Purpose |
|---------|---------|
| `nodemon` | Local reload (`npm run dev`) |

---

## 5. Environment variables

Copy the example file:

```bash
cp .env.example .env
```

Fill in `.env` (never commit this file):

```env
PORT=5000
NODE_ENV=development
API_PUBLIC_URL=http://localhost:5000
FRONTEND_URL=https://ipnia.com
FRONTEND_DEV_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/ipnia?retryWrites=true&w=majority
CASHFREE_CLIENT_ID=your_sandbox_client_id
CASHFREE_CLIENT_SECRET=your_sandbox_client_secret
CASHFREE_ENV=sandbox
CASHFREE_API_VERSION=2025-01-01
CASHFREE_WEBHOOK_SECRET=
GEMINI_API_KEY=your_server_side_gemini_api_key
```

**Security rules**

- Never put `MONGODB_URI` or `CASHFREE_CLIENT_SECRET` in `VITE_*` frontend vars.
- Never expose secrets to the browser.
- Keep `GEMINI_API_KEY` on the API server only; itinerary generation and refinement call Gemini from the backend.
- `.env` is gitignored.

---

## 6. MongoDB Atlas setup

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user (username + strong password).
3. **Network Access**
   - Local: allow your IP.
   - EC2: allow the EC2 public IP (or Atlas VPC peering later).
4. Create / use database name e.g. `ipnia`.
5. Copy the connection string into `MONGODB_URI`.
6. Indexes created by Mongoose on first write:
   - unique `ipniaOrderId`
   - `cashfreeOrderId`, `cashfreePaymentId`, `customer.email`

---

## 7. Cashfree Sandbox setup

1. Sign up / log in to Cashfree.
2. Open **Payment Gateway → Developers / API Keys**.
3. Copy **App ID** → `CASHFREE_CLIENT_ID`
4. Copy **Secret Key** → `CASHFREE_CLIENT_SECRET`
5. Set `CASHFREE_ENV=sandbox`
6. Sandbox API base: `https://sandbox.cashfree.com/pg`
7. Production API base: `https://api.cashfree.com/pg` (used when `CASHFREE_ENV=production`)

Webhook URL (after deploy):

```text
https://api.ipnia.com/api/payments/webhook
```

For local webhook testing use a tunnel (ngrok / Cloudflare Tunnel) and set:

```env
API_PUBLIC_URL=https://YOUR_TUNNEL_URL
```

Then register that notify URL in Cashfree / use the `notify_url` sent on order create.

---

## 8. Run locally

```bash
cd backend
cp .env.example .env
# edit .env
npm install
npm run dev
# or: npm start
```

---

## 9. API endpoints

### `GET /health`

```json
{
  "status": "ok",
  "service": "IPNIA Payment API"
}
```

### `POST /api/payments/create-order`

Request:

```json
{
  "amount": 1000,
  "currency": "INR",
  "customer": {
    "name": "Test User",
    "email": "test@example.com",
    "phone": "9876543210"
  }
}
```

Response `201`:

```json
{
  "success": true,
  "orderId": "IPNIA_...",
  "paymentSessionId": "...",
  "amount": 1000,
  "currency": "INR",
  "paymentStatus": "PENDING"
}
```

### `POST /api/payments/webhook`

- Verifies `x-webhook-signature` + `x-webhook-timestamp`
- Idempotent via `processedWebhookIds`
- Updates MongoDB payment status
- Returns HTTP 200

### `GET /api/payments/:orderId/status`

Returns safe payment fields only (no secrets).  
If status is still `PENDING`, backend refreshes from Cashfree.

---

## 10. Local testing steps

### Health

```bash
curl -s http://localhost:5000/health
```

### Create order

```bash
curl -s -X POST http://localhost:5000/api/payments/create-order \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:5173" \
  -d '{
    "amount": 1000,
    "currency": "INR",
    "customer": {
      "name": "Test User",
      "email": "test@example.com",
      "phone": "9876543210"
    }
  }'
```

Save `orderId` and `paymentSessionId` from the response.

### Status

```bash
curl -s http://localhost:5000/api/payments/IPNIA_YOUR_ORDER_ID/status
```

### Checkout (browser)

Use Cashfree JS SDK with `paymentSessionId` (see Frontend integration below).  
Complete a Sandbox payment, then re-check status and/or inspect webhook logs.

### Webhook

1. Expose local server: `ngrok http 5000`
2. Set `API_PUBLIC_URL` to the ngrok HTTPS URL and restart
3. Create a new order (so `notify_url` uses the tunnel)
4. Complete payment in Sandbox
5. Confirm MongoDB document updates (`paymentStatus`, `webhookReceived: true`)

**Never mark SUCCESS only because the user landed on a frontend success page.**

---

## 11. Frontend integration (existing React app — no UI rewrite here)

Your frontend should call the **backend**, never Cashfree secrets.

### Step A — create order

```ts
const res = await fetch("https://api.ipnia.com/api/payments/create-order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    amount: 1000, // later: omit and send bookingId once bookings exist
    currency: "INR",
    customer: {
      name: "Test User",
      email: "test@example.com",
      phone: "9876543210",
    },
  }),
});

const data = await res.json();
// data.orderId, data.paymentSessionId
```

Local:

```text
http://localhost:5000/api/payments/create-order
```

### Step B — open Cashfree Checkout

Load Cashfree checkout.js (Sandbox or Production script per Cashfree docs), then:

```js
const cashfree = new Cashfree({
  mode: "sandbox", // or "production"
});

cashfree.checkout({
  paymentSessionId: data.paymentSessionId,
  redirectTarget: "_self",
});
```

### Step C — confirm status from backend

After return / callback:

```ts
const statusRes = await fetch(
  `https://api.ipnia.com/api/payments/${orderId}/status`
);
const statusJson = await statusRes.json();
// Trust statusJson.payment.paymentStatus from backend only
```

---

## 12. Payment statuses

| Status | Meaning |
|--------|---------|
| `PENDING` | Order created / payment not completed |
| `SUCCESS` | Paid (webhook and/or Cashfree verify) |
| `FAILED` | Payment failed |
| `USER_DROPPED` | User abandoned / expired |
| `UNKNOWN` | Unmapped Cashfree state |

---

## 13. AWS EC2 deployment (`api.ipnia.com`)

### 13.1 Create EC2

1. Launch Ubuntu 22.04 LTS (t3.small or better).
2. Security group inbound:
   - `22` SSH (your IP)
   - `80` HTTP
   - `443` HTTPS
3. Note public IP / Elastic IP.

### 13.2 Install Node.js

```bash
sudo apt update
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx
node -v
```

### 13.3 Deploy backend

```bash
# example
cd /var/www
sudo mkdir -p ipnia-api
sudo chown $USER:$USER ipnia-api
# upload backend/ via git clone or scp
cd /var/www/ipnia-api
npm install --omit=dev
cp .env.example .env
nano .env   # set production values
```

Production `.env` highlights:

```env
NODE_ENV=production
PORT=5000
API_PUBLIC_URL=https://api.ipnia.com
FRONTEND_URL=https://ipnia.com
MONGODB_URI=mongodb+srv://...
CASHFREE_ENV=sandbox   # switch to production later
CASHFREE_CLIENT_ID=...
CASHFREE_CLIENT_SECRET=...
```

### 13.4 MongoDB Atlas network access

Add the EC2 Elastic IP to Atlas **Network Access**.

### 13.5 PM2

```bash
sudo npm install -g pm2
pm2 start src/server.js --name ipnia-payment-api
pm2 save
pm2 startup
```

### 13.6 Nginx reverse proxy

`/etc/nginx/sites-available/api.ipnia.com`:

```nginx
server {
    listen 80;
    server_name api.ipnia.com;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/api.ipnia.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 13.7 DNS (Route 53)

Create an **A** record:

```text
api.ipnia.com → EC2 Elastic IP
```

(Or ALIAS to load balancer if you add one later.)

### 13.8 HTTPS (Let’s Encrypt)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.ipnia.com
```

### 13.9 Cashfree webhook

In Cashfree dashboard set webhook / notify URL:

```text
https://api.ipnia.com/api/payments/webhook
```

Must be publicly reachable over HTTPS.

### 13.10 Frontend CORS

Backend already allows `https://ipnia.com`.  
Ensure CloudFront/S3 site calls `https://api.ipnia.com` (not localhost).

---

## 14. Sandbox → Production switch

1. Generate **production** Cashfree keys.
2. Update EC2 `.env`:
   - `CASHFREE_ENV=production`
   - production `CASHFREE_CLIENT_ID` / `CASHFREE_CLIENT_SECRET`
3. Point frontend Cashfree SDK `mode: "production"`.
4. Confirm webhook URL still `https://api.ipnia.com/api/payments/webhook`.
5. `pm2 restart ipnia-payment-api`
6. Run a small live test carefully.

---

## 15. Security checklist

- [x] Secrets only in backend env
- [x] CORS allowlist (no `*`)
- [x] Input validation on create-order
- [x] Webhook signature verification
- [x] Idempotent webhook handling
- [x] Status never trusted from frontend alone
- [x] Rate limiting on create-order
- [x] Helmet + centralized errors
- [x] No card/UPI PAN storage

---

## 16. Amount trust (important)

Today the frontend sends `amount` (validated).  

When booking APIs exist:

1. Create booking in MongoDB with server-calculated `payableAmount`
2. Call create-order with `bookingId`
3. Backend loads booking and uses **that** amount (`sourceAmountFromBooking: true`)

A `bookingId` stub is already reserved in the Payment model / controller.

---

## 17. Support

- Health: `GET /health`
- Payments: `/api/payments/*`
- Company: Ipnia Services Pvt Ltd
- Site: https://ipnia.com

---

## 18. Self-hosted AI blog automation

Blog automation stores articles, generation history, topic history, and distributed generation locks in the existing MongoDB database. It calls a separately hosted Ollama HTTP service; the Render backend does not install or expose Ollama to browsers.

### Production configuration

Deploy Ollama on a persistent machine you control. Put an authenticated HTTPS gateway in front of it and permit only the IPNIA backend to reach that gateway where possible. Pull the configured open model on the Ollama host, then set these **server-side Render environment variables**:

```text
OLLAMA_BASE_URL=https://your-authenticated-ollama-host
OLLAMA_API_KEY=<gateway bearer token>
OLLAMA_MODEL=llama3.1:8b
OLLAMA_TIMEOUT_MS=180000
BLOG_IMAGE_PROVIDER=replicate
BLOG_IMAGE_MODEL=black-forest-labs/flux-schnell
REPLICATE_API_TOKEN=<server-side Replicate API token>
CLOUDINARY_CLOUD_NAME=<Cloudinary cloud name>
CLOUDINARY_API_KEY=<Cloudinary API key>
CLOUDINARY_API_SECRET=<Cloudinary API secret>
CLOUDINARY_BLOG_FOLDER=ipnia/blog
BLOG_AUTOMATION_ENABLED=true
BLOG_DAILY_LIMIT=3
BLOG_TIMEZONE=Asia/Kolkata
BLOG_SCHEDULE_TIMES=09:00,14:00,19:00
```

Never put the Ollama URL or token in a `VITE_*` variable. In production the backend rejects non-HTTPS Ollama URLs and missing bearer credentials. The admin dashboard can check the configured service and model before you enable scheduled publishing.

### Behavior and endpoints

- Scheduled work uses the MongoDB lock and unique slot key so backend restarts and multiple Render instances do not publish the same slot twice. Expired generation leases can be retried.
- Each slot retries failed model/validation requests up to three times. It publishes only articles that pass the length, section, FAQ, metadata, internal-link, duplicate-topic, and source checks; failed attempts are retained in generation history.
- The configured daily limit counts published and in-progress posts. Manual generation also observes that limit.
- Public endpoints: `GET /api/blog`, `GET /api/blog/:slug`, and `GET /api/blog/sitemap.xml`.
- Admin endpoints are under `/api/blog/admin/*` and require an account with the existing `admin` role. Recruiter access is insufficient.
- On the Vercel frontend, `/sitemaps/sitemap-blog-live.xml` proxies to the database-backed sitemap and is listed in the sitemap index. The deployment must apply `vercel.json` rewrites for this runtime sitemap route.

The automation defaults to disabled until configured. Each article is saved as a draft before image generation. Failed image jobs retry the image stage against the saved article, using a deterministic Cloudinary public ID, so they do not regenerate article text. Publication requires a verified public Cloudinary HTTPS image. Articles cannot be manually published from the admin if they have no verified Cloudinary image.

The frontend is the existing Vite/React site deployed through Vercel; the Express API and scheduler run in the existing Render service, with MongoDB Atlas persistence. Database-backed articles and sitemap updates are served by the existing API and do not need a GitHub content commit. Image generation and upload credentials must be configured as server-side Render variables. Use `/api/blog/admin/connectivity` from the authenticated admin page to check Ollama, Replicate, and Cloudinary setup; never expose these credentials in frontend variables. Deployment and public URL verification remain part of the production rollout, not local implementation.

---

### Editorial destination articles

The ten supplied destination articles live in `src/data/editorialBlogs.json`. The existing blog API serves this catalog alongside MongoDB posts, and the React blog routes use the same catalog for immediate access. Slugs identify articles and prevent duplicate listings. No database import is required. Editorial articles are maintained in the catalog and are read-only in the database admin panel.

Destination images are optimized WebP files under `public/assets/blog/destinations` in the frontend repository. Their source and license credits are recorded in `src/data/editorialPhotoCredits.json` and displayed on article pages. The existing Vercel frontend serves these assets.

The frontend build generates crawlable HTML for these articles and includes them in the existing blog sitemap. Run `npm run build` followed by `npm run verify:editorial-blogs` from the repository root to verify the generated pages, images, metadata, links and sitemap locally. Deploy the existing frontend and backend using the normal Vercel and Render workflows. Check the public routes and sitemap after deployment.

The extraction script requires Poppler's `pdftohtml`. The optional photo retrieval script requires Python Pillow, curl and access to Wikimedia Commons. The checked-in content and images are sufficient for normal builds.

## 19. Global Careers and JSearch

Global Careers searches OpenWeb Ninja JSearch through RapidAPI from the IPNIA backend. The API key is server-side only and must never be put in frontend `VITE_*` variables. Requests use RapidAPI's `jsearch.p.rapidapi.com` host and the vendor's current `/search-v2` cursor endpoint. Country and language are explicit query parameters; each enabled country maps to the JSearch ISO country code and supported locale. The frontend requests one result page at a time to preserve plan credits.

```ini
JSEARCH_API_KEY=<RapidAPI key subscribed to JSearch>
JSEARCH_API_HOST=jsearch.p.rapidapi.com
JSEARCH_API_BASE_URL=https://jsearch.p.rapidapi.com
JSEARCH_MONTHLY_CREDIT_LIMIT=200
JSEARCH_BILLING_CYCLE_START_DAY=1
```

The monthly counter and search cache are persisted in MongoDB and shared across users, countries, and backend instances. The default configured cap is 200 request credits per monthly cycle; set it to or below the subscribed plan allowance and align the cycle start day with the RapidAPI billing cycle. Page count is limited to 20; a request for multiple result pages reserves the matching number of credits. Search responses are cached for five minutes, with a 24-hour stale fallback. If IPNIA's cap or RapidAPI's quota/rate limit is reached, the backend serves cached results when present and gives a friendly notice. The key is never returned to clients. Search inputs are validated and rate-limited. Job alerts save criteria only; they do not send email notifications.

API routes are mounted at `/api/global-careers`:

- `GET /countries` reports supported countries, languages, and whether the server integration is configured.
- `GET /search?keywords=...&country=IN&location=...&num_pages=1&cursor=...` searches with supported JSearch filters (`language`, `date_posted`, `work_from_home`, `employment_types`, `job_requirements`, `radius`, and `exclude_job_publishers`).
- `GET /job/:country/:id` returns a recently searched result, or a saved snapshot for its owner.
- Authenticated users can manage `/saved`, `/alerts`, and `/preferences` using GET/POST/DELETE or GET/PUT as appropriate.

Saved jobs, search preferences, recent searches and saved alert criteria use the existing MongoDB and JWT authentication setup.

### Deployment environment variables

- **Render backend:** set `JSEARCH_API_KEY`, `JSEARCH_API_HOST=jsearch.p.rapidapi.com`, `JSEARCH_API_BASE_URL=https://jsearch.p.rapidapi.com`, `JSEARCH_MONTHLY_CREDIT_LIMIT` and `JSEARCH_BILLING_CYCLE_START_DAY`. Set the monthly limit and cycle date to match your RapidAPI subscription. Keep the existing `GEMINI_API_KEY` unchanged for the server-side travel planner.
- **Vercel frontend:** no JSearch key or quota variables are required. Keep `VITE_API_URL` pointing to the Render API. The existing chatbot's `VITE_GEMINI_API_KEY` and the trip planner's backend `GEMINI_API_KEY` are unchanged.
