# NtangoPOS Frontend

Next.js (App Router) + React + TypeScript + Tailwind CSS v4 frontend for **NtangoPOS**, a multi-tenant, offline-ready point of sale for Rwandan shops. Deployed on **Vercel**.

> **Current status:** the public site (marketing home at `/`, public partner directory at `/partners` and `/partners/[slug]`), role-gated login (`/login`), dashboard (`/dashboard`) and the API-backed data layer are wired to the NtangoPOS API. The till, pay, receipt and owner-desk business sections still run on the local browser store from the first UI pass, and the owner desk's **Plan & device** tab already talks to the real API for partner-directory listing. See [`../guide.md`](../guide.md) for the full V1 scope and hard rules.

## Requirements

- Node.js `>=22`
- npm
- The NtangoPOS API running (local `http://localhost:4000`, or your Render URL)

## Quick start

```powershell
npm install
Copy-Item .env.example .env   # NEXT_PUBLIC_BACKEND_URL=http://localhost:4000
npm run dev
```

Open <http://localhost:3000/> for the public home page and partner directory. Sign in at `/login`.

Demo tenant (after the backend seed `npm run db:seed:demo`):

- **Owner:** `owner@anme-demo.rw` / `DemoOwner2026!` — the first sign-in forces a password change before the dashboard opens.
- **Cashiers:** Downtown HQ PIN `1234` (Aline Uwase), Nyabugogo PIN `5678` (Eric Mugisha). The manager can bind a branch + cashier on this browser from the dashboard; after that the cashier login shows only the PIN field.

## Routes

| Route | What it is |
| --- | --- |
| `/` | **Public home** — brand bar (`Log In`, `Get NtangoPOS`), hero + static till preview, What You Get (4 cards), How to Get Started (3 steps), partner-shop teaser band linking to `/partners`, contact section with WhatsApp / call / email (`#contact`). No self-registration. |
| `/partners` | **Public partner directory** — search by shop, product or category; toggle "Accepts online orders"; cards link to each shop's profile. Offline shows the last saved results with a stale notice. |
| `/partners/[slug]` | **Public partner shop** — real shelf prices in RWF, unit, category, per-branch stock availability with branch filter, category filter and in-shop search. Shows whether the shop accepts online orders: WhatsApp order + call CTAs, or the "not open yet" notice. Unlisted/unknown shops get a clear "Partner shop not found" panel. |
| `/login` | **Sign in** — split-screen card with `Manager / Owner` (email + password, inline forced password change) and `Cashier` (PIN only when a till is bound to this browser; manual shop code, branch ID, cashier ID and PIN otherwise). Offline panel with retry and "Continue with the session saved on this device". |
| `/dashboard` | **Role-aware dashboard** — greeting, today's summary, low-stock card, role-filtered shortcuts and (manager only) a card that binds a cashier + branch to this till browser. Cashiers see only today's numbers for their own branch. |
| `/till` | **Till** — instant search, category tabs, product tiles, fractional quantity pad, live cart, cash modal, USSD-QR channel picker. Renders inside the app shell when signed in. |
| `/owner` | **Owner desk** — tabbed area (`?tab=branches|staff|catalogue|stock|channels|receipt|reports|plan`), manager only: the proxy and the shell both block cashiers. The **Plan & device** tab has the partner-directory listing toggles. |
| `/pay/[id]` | **USSD-QR payment** — locally drawn QR from the `tel:` payload, raw USSD string, pay-to account name, payer name (autocomplete), confirm / minimise to tray / cancel. |
| `/receipt/[id]` | **Thermal receipt** — 58 mm / 80 mm toggle, browser print dialog, tax breakdown, payer and account for USSD sales, "point-of-sale receipt, not an EBM/EIS fiscal invoice" line. |

United by one navigation source (`src/data/navigation.ts`): a sticky **sidebar** on large screens, a horizontal **top rail** as the screen narrows, and a **hamburger drawer** on phones.

## Access and roles

- Roles are **Manager** (`owner`) and **Cashier** (`cashier`). Owners see the workspace plus the whole owner desk; cashiers only see Dashboard and Till.
- The token is a three-part signed token whose claims (`tenantId`, `userId`, `role`, `branchId`, `mustChangePassword`, `exp`) are decoded for routing only; the API still verifies them. The token lives in memory, in `localStorage` (`ntangopos.session.v1`) and in the `ntangopos_session` cookie.
- `src/proxy.ts` is the first line of defence: signed-out visitors to `/dashboard`, `/till`, `/owner`, `/pay/*`, `/receipt/*` are redirected to `/login?next=...`; an expired session is treated as signed out; a pending forced password change bounces protected pages back to `/login`; a cashier requesting `/owner` is redirected to `/dashboard?denied=owner`; a signed-in session visiting `/login` is sent to its workspace. Public pages (`/`, `/partners*`, unknown paths) stay open.
- `AppShell` repeats the guard on the client: it never renders owner-desk children for a cashier and redirects them with the same reason.
- The till binding for cashier PIN sign-in lives under `ntangopos.till.v1`. Signing out clears caches + session but keeps the till binding.

## Public partner directory

- Backend endpoints (no auth, read-only): `GET /api/public/partners?q=&onlineOnly=` and `GET /api/public/partners/:slug`. Only tenants that opted in (`isPartner`), are active, and their active branches/products are exposed; stock is derived from movement rows.
- Frontend helpers: `src/api/partners.ts` (`usePartners`, `usePartner`), shapes in `src/api/schemas.ts`, copy in `src/data/partners.ts`, and pure display helpers in `src/lib/partners.ts`.
- Listing and online orders are two separate opt-ins, controlled by the owner under **Owner desk → Plan & device → Partner directory listing** (`src/components/owner/partner-listing-card.tsx`). "Accept online orders" is disabled until the shop is listed; saving refreshes the tenant cache and links to the public profile.
- When a product has no uploaded image, the till and partner pages fall back to one of **10 hard-coded product glyphs** (`src/data/product-icons.ts`), picked by keyword from the product name (word-start matching), then the generic pack.

## Data layer

- **`src/api/client.ts`** — `apiRequest({ method, responseSchema, path, body?, bodySchema?, auth?, responseType? })`: validates the request body before sending, attaches the bearer token for protected calls, refuses protected calls without a token, enforces a timeout, parses JSON/text, validates the response with Zod and turns failures into `ApiError` (`offline`, `timeout`, `unauthorized`, `validation`, `server`, `invalid_response`).
- **`src/api/connection.ts`** — connection reducer. Network failures retry **3 times** (`MAX_CONNECT_RETRIES = 3`) before switching from `reconnecting` to `offline`; errors where the server answered are never retried. Successful requests bring the connection back online.
- **`src/api/cache.ts`** — successful queries are mirrored into `localStorage` under `ntangopos.cache.v1:` and re-validated on read; `clearApiCache()` removes only those keys, never the session or till binding.
- **`src/api/query.ts` / `query-client.ts` / `keys.ts`** — TanStack Query wrapper (`useApiQuery`, `useApiMutation`, `useInvalidateApi`) exposing `status: "loading" | "success" | "offline" | "error"`, cached data + refetch when offline, and the shared query client.
- **Per-page API modules** — `auth.ts`, `branches.ts`, `staff.ts`, `catalogue.ts`, `stock.ts`, `channels.ts`, `tenant.ts`, `reports.ts`, `customers.ts`, `payments.ts`, `sales.ts`, `partners.ts`.
- **State** (`src/state/`): `session.tsx` (session + till device), `connection.tsx` (online/offline/reconnecting + retry), `pos-store.tsx` (local store for the till and owner sections, persisted under `ntangopos.v1.state`), and `till-sync.ts` (framework-free backend sync engine).
- **Till ↔ backend sync** (`src/state/till-sync.ts`, mounted once per cashier route by `src/components/till/till-sync-runtime.tsx` on `/till`, `/pay/[id]`, `/receipt/[id]`):
  - **Pull:** `GET /api/sales/sync/pull?branchId&cursor` on open, on reconnect, every 60 minutes and when the tab becomes visible after being stale. The cursor + last-pull time persist under `ntangopos.sync.v1`. The first successful pull **replaces** the bundled demo snapshot; later pulls upsert deltas. A failed pull keeps the previous working set, cursor and timestamp.
  - **Sell:** every sale is saved on the device first (`synced: false`). The engine sends it to `POST /api/sales/sync/outbox` (one sale per request) and only marks it synced after the server confirms its device UUID. The UUID is the idempotency key, so replays/duplicate triggers never create a second sale. USSD sales first create + human-confirm their payment intent through `/api/payments/intents` (both calls are idempotent).
  - **Stock:** the till reads the pull's last-known branch stock (`serverStock`, milli-units) and subtracts only sales still queued; `src/lib/stock.ts → tillStockLevels` falls back to the local movement ledger before the first pull. The StatusBar sync panel shows “Data updated n minutes ago” and warns after one hour.
  - The store's old timer-based simulation stays for unit tests (`createPosStore(..., { remoteSync: false })`); the app's default store runs with `remoteSync: true` and `syncNow` bridges to the engine.
- **Loading / offline variants:** every data component ships actual, `*_Loading` skeleton and `*_Offline` (cached-view or minimal offline-safe) variants; the dashboard and partner pages show a stale-data notice with the last saved copy when offline.

## Imagery and design language

- Home hero/contact imagery lives in `public/images/home/` with prompts and size notes in [`IMAGE_PROMPTS.md`](IMAGE_PROMPTS.md). The current files are placeholders to swap for real art direction; business/till pages stay calm and image-light.
- The UI follows the NtangoPOS "signwork" direction: a crisp Rwandan shopfront sign carved out of warm plaster.

| Token | Hex | Role |
| --- | --- | --- |
| `plaster` | `#F6F3EC` | Page ground |
| `fresh-coat` | `#FFFEFB` | Raised tiles, cards, sheets |
| `enamel-green` / `enamel-deep` | `#0F5C3A` / `#0B4A2E` | Primary actions, brand plaque, confirmed states (with `enamel-50…900` tints/shades) |
| `ink` | `#141917` | Text, prices, owner plaque |
| `amber` / `amber-wash` / `amber-ink` | `#E08A1E` | Offline badges, pending tray, low-stock badges |
| `brick` / `brick-wash` | danger text and washes |

- Fonts: **Bricolage Grotesque Variable** for display and prices, **Karla Variable** for text, bundled locally via `@fontsource-variable` (no external font requests).
- Colours use tints/shades rather than large blocks of primary green; corners are rounded purposefully, not everywhere.
- The grey-box skeletons and written direction live in `C:\Users\Shema\Desktop\skills\output\tangopos-signwork\`.

## Structure

```text
src/
  app/
    layout.tsx              Root layout: metadata, viewport, bundled fonts, skip link, providers
    page.tsx                / → HomePage
    loading.tsx             Home loading skeleton
    partners/               /partners (server, reads q + onlineOnly), /partners/[slug], loading.tsx
    login/                  /login (Suspense wrapper) + loading.tsx
    dashboard/              /dashboard (server, reads denied reason) + loading.tsx
    till/page.tsx           /till → TillScreen inside the shell
    owner/page.tsx          /owner → AppShell + OwnerClient (reads ?tab=)
    pay/[id]/page.tsx       /pay/[id] → PayClient
    receipt/[id]/page.tsx   /receipt/[id] → ReceiptClient
    not-found.tsx           Notched 404 card (home + till links)
    globals.css             Tailwind v4 tokens, print rules, small utilities
    icon.svg, manifest.ts   App icon / PWA manifest
  proxy.ts                  Next 16 route guard (cookie → route access decision)
  api/                      API client, schemas, query wrapper, connection/cache, per-page hooks
  components/
    providers.tsx           QueryClientProvider → ConnectionProvider → SessionProvider
    app/                    app-shell (sidebar / top rail / drawer), connection-pill
    home/                   site-header, site-footer, home-hero, features, steps, partners, contact, home-page
    partners/               partner-card, partners-client, partner-profile
    login/login-screen.tsx  Manager + cashier sign-in, forced password change, offline panel
    dashboard/              summary-card, low-stock-card, quick-links, till-device-card, dashboard-client
    till/ pay/ receipt/     local-store business screens
    owner/                  owner-client + one section per tab + partner-listing-card
    status-bar.tsx, pending-tray.tsx, icons.tsx, brand.tsx, ui.tsx, ui-classes, qr-code.tsx
  lib/                      money, cart, ussd, stock, sales, csv, time, download, partners,
                            session-token, ui-classes, types
  data/                     home, partners, login, dashboard, navigation, navbar, product-icons, seed
  state/                    session, connection, pos-store
public/images/home/         Home placeholders + IMAGE_PROMPTS.md at the project root
test/                       Vitest suites (see below)
```

## Environment variables

Copy `.env.example` to `.env` (or `.env.local`) for local work. Never commit real secrets. Only `NEXT_PUBLIC_` variables reach the browser.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | yes | Base URL of the NtangoPOS API (`http://localhost:4000` locally, Render HTTPS URL in production). Falls back to `http://localhost:4000` if unset. |

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start Next.js dev server on port `3000` |
| `npm run build` | Production build (`.next/`) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (`eslint-config-next` core-web-vitals + TypeScript) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest suite (`test/**/*.test.{ts,tsx}`) |
| `npm run test:watch` | Vitest in watch mode |

## Tests and CI

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
```

- `test/api.test.ts` — URL building, body/response validation, bearer auth, public calls, error mapping, timeouts, partner fetchers, owner login request, offline cache.
- `test/connection.test.ts` — 3-retry policy, reducer transitions, labels, event bus.
- `test/navigation.test.ts` — session token decoding, expiry, role navigation, `resolveRouteAccess` matrix (public, protected, owner-only, `/login`, forced password change, trailing slashes).
- `test/home.test.tsx` — home page copy, hero preview, features, steps, partner band, contact links and footer (actual + loading + offline variants).
- `test/partners.test.tsx` — partner helpers (stock, filters, links), wire schemas, cards, profile (prices, branch/category filters, WhatsApp/call CTAs, not-open notice), loading/offline/error states.
- `test/login.test.tsx` — `safeNextPath`, manager/cashier tabs, bound vs manual till, forced-password and signed-in states, offline panel, session storage helpers.
- `test/dashboard.test.tsx` — `summariseDay`, summary/low-stock/quick-link/till-device cards, owner partner-listing fallback and `?tab=` resolution.
- `test/app-shell.test.tsx` — sidebar/top rail/hamburger for managers and cashiers, owner tab highlight (happy-dom mount), session guard (signed out, expired, forced password change), offline state.
- `test/product-icons.test.ts` — the 10 fallback icons, validation, keyword fallback and default.
- `test/money.test.ts`, `cart.test.ts`, `ussd.test.ts`, `sales-csv.test.ts`, `store.test.ts`, `ui.test.tsx` — pure logic, local-store flows and SSR markup for the till/pay/receipt/owner screens.
- `test/till-sync.test.ts` — sync engine: first-pull replace + stock mapping, delta merge, 60-minute staleness, failed-refresh retention, offline cash sale syncing once under concurrent/duplicate flush, deduplicated replay, retry UUID stability, USSD intent prerequisites and the offline no-op.
- `test/sync-mappers.test.ts` — device-id UUID extraction, sale → outbox body mapping, pull → collections/stock mapping, `mergeById`, till stock selection and relative freshness.
- `test/sync-outbox-api.test.ts` — `POST /api/sales/sync/outbox` URL/body/auth/response validation and pre-flight body rejection.

`.github/workflows/ci.yml` runs lint, typecheck, tests and the production build on pushes and pull requests to `main`.

## Deploy to Vercel (Hobby)

1. Push this folder as its own repository (or connect a repo and set **Root Directory** to `Ntango_frontend`).
2. Import the repo in Vercel:
   - Framework preset: **Next.js**
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output: Next.js default (`.next`)
3. Set `NEXT_PUBLIC_BACKEND_URL` to the Render API HTTPS URL. Redeploy the backend so it includes the `/api/public/partners` routes and migration `0002_partner_directory.sql`.
4. Add the Vercel production URL to `CORS_ORIGINS` on Render.

## Not done yet / known placeholders

- The till now pulls its catalogue/stock/customers/channels and pushes sales through `/api/sales/sync/pull` + `/api/sales/sync/outbox`; the pay/receipt screens still read the same on-device store copy, and the owner-desk tabs (branches, staff, catalogue, stock, channels, receipt, reports) remain local-store only.
- Business contact details (phone, email, WhatsApp number), real shop logos and real USSD merchant codes remain placeholders (`CONTACT_PHONE_E164`, `CONTACT_EMAIL` in `src/data/home.ts`; sample data in `src/data/seed.ts`).
- Home imagery is mid-swap to hosted art (uncommitted step-6 work); the committed tests still assert the SVG placeholders until that step updates them.
- A service worker / IndexedDB offline shell is still to come (step 3). Offline data today relies on the persisted local store (`ntangopos.v1.state`), the sync cursor (`ntangopos.sync.v1`) and the TanStack Query localStorage cache; the outbox/pull sync engine itself is in place.
