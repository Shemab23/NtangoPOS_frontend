# NtangoPOS Frontend

Next.js (App Router) + React + TypeScript + Tailwind CSS v4 frontend for **NtangoPOS**, a multi-tenant, offline-ready point of sale for Rwandan shops. Deployed on **Vercel**.

> **Current status:** the public site (home `/`, partner directory `/partners` + `/partners/[slug]`), business-picker login (`/login`), dashboard (`/dashboard`), app shell and the **owner desk** (`/owner`, 9 API-backed tabs) are wired to the NtangoPOS API with loading / offline / error variants and no demo data rendered as live data. The till, pay and receipt screens run on the on-device till store with the backend sync engine (`/api/sales/sync/pull` + `/api/sales/sync/outbox`). See [`../guide.md`](../guide.md) for the full V1 scope, hard rules and the from-scratch demo runbook.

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

Demo tenant (after the backend `npm run db:seed`):

- **Business picker:** choose **ANME Trading Group (Demo)** on `/login`.
- **Owner:** `owner@anme-demo.rw` / `DemoOwner2026!` — the first sign-in forces a password change before the workspace opens.
- **Staff:** pick the same business, open **Start to work**, and enter the exact PIN only. Downtown HQ PIN `1234` (Aline Uwase), Nyabugogo PIN `5678` (Eric Mugisha). Owners can add staff PINs in **Owner desk → Staff & PINs**; a bound till device on this browser can still sign in with the PIN only.

Fresh database for a demo video: see [`../guide.md`](../guide.md) §5 (`npm run db:migrate` → `npm run admin:tui` → **6. Hard-delete tenant** to wipe an old shop or **1. Provision new pilot tenant + owner**, or `npm run db:seed` for the demo shop → start apps → walk the UI).

## Routes

| Route | What it is |
| --- | --- |
| `/` | **Public home** — brand bar (`Log In`, `Get NtangoPOS`), hero over the hosted R2 image (light overlay, image message visible), What You Get (4 cards), How to Get Started (3 steps), partner-shop teaser band linking to `/partners`, contact band with WhatsApp / call / email and an expandable bug / visiting-client report form. No self-registration. |
| `/partners` | **Public partner directory** — search across shop names, branches, locations, products and categories; stackable filters applied server-side: accepts online orders, has stock in shop, location, shop kind, category. Recent searches and "Try:" suggestions live only in this browser (`localStorage`), never on the server. Offline shows the last saved results with a stale notice. |
| `/partners/[slug]` | **Public partner shop** — R2 logo (or initials), shop kind, real shelf prices in RWF, unit, category, per-branch stock availability with branch filter, category filter and in-shop search. Shows whether the shop accepts online orders: WhatsApp order + call CTAs, or the "not open yet" notice. Unlisted/unknown shops get a clear "Partner shop not found" panel. |
| `/login` | **Sign in** — first choose your business from the live public tenant list (`GET /api/public/tenants`, searchable, logo + kind + branch count). Then **Owner / Admin** (email + password, inline forced first-login password change) or **Start to work** (exact staff PIN only, `POST /api/auth/staff/login`). A bound till device shows only the PIN field. Offline panel with retry and "Continue with the session saved on this device". |
| `/dashboard` | **Role-aware dashboard** — greeting, today's summary, low-stock card, role-filtered shortcuts and (owner only) a card that binds a cashier + branch to this till browser. Cashiers see only today's numbers for their own branch. |
| `/till` | **Till** — instant search, category tabs, product tiles, fractional quantity pad, live cart, cash modal, USSD-QR channel picker. Renders inside the app shell when signed in. |
| `/owner` | **Owner desk** — default `?tab=profile`; tabs `?tab=profile\|branches\|staff\|catalogue\|stock\|channels\|receipt\|reports\|plan`, owner only (proxy and shell both block cashiers). Header shows shop logo/initials, `Owner · <name>`, shop name, partner slug, plan and status; clicking the identity opens Business profile. The tab rail lists Profile, Branches, Staff & PINs, Catalogue & tax, Stock, USSD channels, Receipt & loyalty, Reports & CSV, Plan & change log. Sidebar links switch the right-hand panel and the sidebar bottom holds only **Logout**. |
| `/pay/[id]` | **USSD-QR payment** — drawn QR from the `tel:` payload, raw USSD string, pay-to account name, payer name (autocomplete), confirm / minimise to tray / cancel. |
| `/receipt/[id]` | **Thermal receipt** — 58 mm / 80 mm toggle, browser print dialog, tax breakdown, payer and account for USSD sales, "point-of-sale receipt, not an EBM/EIS fiscal invoice" line. |

United by one navigation source (`src/data/navigation.ts`): a sticky **sidebar** on large screens, a horizontal **top rail** as the screen narrows, and a **hamburger drawer** on phones.

## Access and roles

- Roles are **Owner** (`owner`) and **Cashier** (`cashier`). The UI labels the owner **Owner** everywhere (never "Manager"). Owners see the workspace plus the whole owner desk; cashiers only see Dashboard and Till.
- The token is a three-part signed token whose claims (`tenantId`, `userId`, `role`, `branchId`, `mustChangePassword`, `exp`) are decoded for routing only; the API still verifies them. The token lives in memory, in `localStorage` (`ntangopos.session.v1`) and in the `ntangopos_session` cookie. The stored session also keeps `tenantName`, `tenantSlug`, `tenantLogoUrl`, `tenantKind` and `branchName` for shell branding.
- `src/proxy.ts` is the first line of defence: signed-out visitors to `/dashboard`, `/till`, `/owner`, `/pay/*`, `/receipt/*` are redirected to `/login?next=...`; an expired session is treated as signed out; a pending forced password change bounces protected pages back to `/login`; a cashier requesting `/owner` is redirected to `/dashboard?denied=owner`; a signed-in session visiting `/login` is sent to its workspace. Public pages (`/`, `/partners*`, unknown paths) stay open.
- `AppShell` repeats the guard on the client: it never renders owner-desk children for a cashier and redirects them with the same reason.
- The till binding for cashier PIN sign-in lives under `ntangopos.till.v1`. Signing out clears caches + session but keeps the till binding.

## Owner desk (API-backed)

All nine sections read and write the backend through the generated-API layer; none import the local till store or seed data. `OwnerQueryBoundary` renders a loading skeleton, an offline-amber or brick error panel with retry, or children plus a quiet offline banner when cached data exists.

- **Profile (`?tab=profile`)**: business name, shop kind (defined list: grocery, pharmacy, restaurant, boutique, electronics, cosmetics, stationery, hardware, other), **Logo URL (stored on R2)** with preview, phone, address, TIN and receipt visibility. Saves via `PATCH /api/tenant/settings`, then refreshes the cached tenant + flags so the app shell identity (logo/name) updates immediately. The logo is reused in the shell, login picker, partner cards and receipts.
- **Branches**: add/close branches, `Plan limit: N of M used` chip, and guarded hard delete (`Delete forever` → confirm → `DELETE /api/branches/:id`); a blocked delete shows the API message verbatim. No branch code field (name + location only).
- **Staff & PINs**: owner + cashier list with branch, add cashier (name, branch, 4–6 digit PIN), reset PIN, deactivate, guarded hard delete. The API never returns PINs.
- **Catalogue & tax**: products (unit label, fractional, price RWF, cost RWF, low-stock threshold, active, category, tax group), categories manager (create + guarded delete), tax groups (create + guarded delete; no update route), bulk tax assignment. Product glyphs are derived from the product name via the keyword fallback (no glyph picker).
- **Stock**: per-branch stock levels (product units) and movement history; receive stock / adjustment with a required reason.
- **USSD channels**: channel cards with label, recipient type (`merchant_code` or `phone_number`), recipient value, account name and template; live preview at a 5,000 RWF sample showing the raw USSD string and `tel:` payload; guarded delete.
- **Receipt & loyalty**: receipt header (only when `receiptBranding` is on), footer, receipt logo URL with preview, visibility toggles (`showTin`, `showPhone`, `showAddress`, `showTaxBreakdown`); loyalty rule fields always editable with plan-gate notices (`Customers with 5+ marks get 5% off baskets from 5,000 RWF.`, live basket example). Shop name/phone/address/TIN are sourced from **Business profile** with a link to `/owner?tab=profile`.
- **Reports & CSV**: single-day `Daily summary` (`GET /api/sales/summary/daily`) with quick date presets and branch/cashier/payment-method filters; category/product filters gated by `advancedExports`; server CSV export (`Export CSV` / `Download CSV`, `GET /api/sales/export.csv`) using Kigali offset-aware ISO timestamps (`+02:00`). No local latest-sale preview.
- **Plan & change log**: plan name/limits/flags from `useTenant`/`useTenantFlags` (`Not included` for add-ons off-plan, never blocking selling), `Connection` card from `useConnection`, partner-directory listing toggles (`isPartner`, `acceptsOnlineOrders`; online orders disabled until listed), and `Change log` from `GET /api/tenant/audit-logs` joined with users. No billing screen.

## Public partner directory

- Backend endpoints (no auth, read-only): `GET /api/public/partners?q=&onlineOnly=&location=&category=&kind=&inStockOnly=` and `GET /api/public/partners/:slug`. Only tenants that opted in (`isPartner`), are active, and their active branches/products are exposed; stock is derived from movement rows. Summaries include `kind`, `logoUrl` and `inStockProductCount`.
- Frontend helpers: `src/api/partners.ts` (`usePartners`, `usePartner`), shapes in `src/api/schemas.ts`, copy in `src/data/partners.ts`, pure display helpers in `src/lib/partners.ts`, and on-device search history in `src/lib/partner-history.ts` (`PARTNER_HISTORY_KEY = "ntangopos.partner-searches.v1"`, max 6 entries, deduplicated, localStorage only — never sent to the server).
- Listing and online orders are two separate opt-ins, controlled by the owner under **Owner desk → Plan & change log → Partner directory listing** (`src/components/owner/partner-listing-card.tsx`).
- When a product has no uploaded image, the till and partner pages fall back to one of **10 hard-coded product glyphs** (`src/data/product-icons.ts`), picked by keyword from the product name (word-start matching), then the generic pack.

## Data layer

- **`src/api/client.ts`** — `apiRequest({ method, responseSchema, path, body?, bodySchema?, auth?, responseType? })`: validates the request body before sending, attaches the bearer token for protected calls, refuses protected calls without a token, enforces a timeout, parses JSON/text, validates the response with Zod and turns failures into `ApiError` (`offline`, `timeout`, `unauthorized`, `validation`, `server`, `invalid_response`).
- **`src/api/connection.ts`** — connection reducer. Network failures retry **3 times** (`MAX_CONNECT_RETRIES = 3`) before switching from `reconnecting` to `offline`; errors where the server answered are never retried. Successful requests bring the connection back online.
- **`src/api/cache.ts`** — successful queries are mirrored into `localStorage` under `ntangopos.cache.v1:` and re-validated on read; `clearApiCache()` removes only those keys, never the session or till binding.
- **`src/api/query.ts` / `query-client.ts` / `keys.ts`** — TanStack Query wrapper (`useApiQuery`, `useApiMutation`, `useInvalidateApi`) exposing `status: "loading" | "success" | "offline" | "error"`, cached data + refetch when offline, and the shared query client.
- **Per-domain API modules** — `auth.ts` (owner login, staff PIN login, change password), `public.ts` (public tenants, contact reports), `partners.ts`, `branches.ts`, `staff.ts`, `catalogue.ts`, `stock.ts`, `channels.ts`, `tenant.ts`, `reports.ts`, `customers.ts`, `payments.ts`, `sales.ts`.
- **State** (`src/state/`): `session.tsx` (session + till device), `connection.tsx` (online/offline/reconnecting + retry), `pos-store.tsx` (on-device till store), and `till-sync.ts` (framework-free backend sync engine).
- **Till ↔ backend sync** (`src/state/till-sync.ts`, mounted once per cashier route by `src/components/till/till-sync-runtime.tsx` on `/till`, `/pay/[id]`, `/receipt/[id]`):
  - **Pull:** `GET /api/sales/sync/pull?branchId&cursor` on open, on reconnect, every 60 minutes and when the tab becomes visible after being stale. The cursor + last-pull time persist under `ntangopos.sync.v1`. The first successful pull replaces the local working set; later pulls upsert deltas. A failed pull keeps the previous working set, cursor and timestamp.
  - **Sell:** every sale is saved on the device first (`synced: false`). The engine sends it to `POST /api/sales/sync/outbox` (one sale per request) and only marks it synced after the server confirms its device UUID. The UUID is the idempotency key, so replays/duplicate triggers never create a second sale. USSD sales first create + human-confirm their payment intent through `/api/payments/intents` (both calls are idempotent).
  - **Stock:** the till reads the pull's last-known branch stock (`serverStock`, milli-units) and subtracts only sales still queued; `src/lib/stock.ts → tillStockLevels` falls back to the local movement ledger before the first pull. The StatusBar sync panel shows “Data updated n minutes ago” and warns after one hour.
- **Loading / offline variants:** every data component ships actual, `*_Loading` skeleton and `*_Offline` (cached-view or minimal offline-safe) variants; the dashboard and partner pages show a stale-data notice with the last saved copy when offline.
- **Motion:** `src/components/motion.tsx` exports `Reveal`, `Leave`, `RevealList`, `RevealItem` built on the `motion` package — two lightweight enter/leave variants, all `useReducedMotion`-aware.

## Imagery and design language

- Home hero/contact imagery uses hosted R2 URLs (`src/data/home.ts` → `srcBetter`) with the light overlay so the photo message stays visible; fallback placeholders live in `public/images/home/` with prompts in [`IMAGE_PROMPTS.md`](IMAGE_PROMPTS.md). Business/till pages stay calm and image-light. Tenant logos come from `tenants.logoUrl` (R2), entered in the admin TUI or Owner → Profile.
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
  api/                      API client, schemas, query wrapper, connection/cache, per-domain hooks
  components/
    providers.tsx           QueryClientProvider → ConnectionProvider → SessionProvider
    motion.tsx              Reveal / Leave / RevealList / RevealItem (motion + reduced motion)
    app/                    app-shell (sidebar / top rail / drawer), connection-pill
    home/                   site-header, site-footer, home-hero, features, steps, partners, contact, report, home-page
    partners/               partner-card, partners-client, partner-profile
    login/login-screen.tsx  Business picker + owner/staff sign-in, forced password change, offline panel
    dashboard/              summary-card, low-stock-card, quick-links, till-device-card, dashboard-client
    till/ pay/ receipt/     till screens on the on-device store + sync runtime
    owner/                  owner-client + owner-ui + profile/branches/staff/catalogue/stock/channels/
                            receipt/reports/plan sections + partner-listing-card
    status-bar.tsx, pending-tray.tsx, icons.tsx, brand.tsx, ui.tsx, ui-classes, qr-code.tsx
  lib/                      money, cart, ussd, stock, sales, csv, time, download, partners,
                            partner-history, session-token, ui-classes, types
  data/                     home, partners, login, dashboard, navigation, navbar, product-icons, seed
  state/                    session, connection, pos-store, till-sync
public/images/home/         Home fallback placeholders + IMAGE_PROMPTS.md at the project root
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

- `test/api.test.ts` — URL building, body/response validation, bearer auth, public calls (public tenants, contact reports, staff PIN login), error mapping, timeouts, partner fetchers, owner login request, offline cache.
- `test/connection.test.ts` — 3-retry policy, reducer transitions, labels, event bus.
- `test/navigation.test.ts` — session token decoding, expiry, role navigation, `resolveRouteAccess` matrix (public, protected, owner-only, `/login`, forced password change, trailing slashes).
- `test/home.test.tsx` — home page copy, hero, features, steps, partner band, contact links, report form and footer (actual + loading + offline variants).
- `test/partners.test.tsx` — partner helpers (stock, filters, links), wire schemas, cards/profile branding + kind, on-device search history, profile (prices, branch/category filters, WhatsApp/call CTAs, not-open notice), loading/offline/error states.
- `test/login.test.tsx` — `safeNextPath`, business picker, owner/staff tabs, staff PIN-only flow, forced-password and signed-in states, offline panel, session storage helpers, tenant name/kind/R2 logo preservation.
- `test/dashboard.test.tsx` — `summariseDay`, summary/low-stock/quick-link/till-device cards, owner partner-listing fallback and `?tab=` resolution.
- `test/app-shell.test.tsx` — sidebar/top rail/hamburger for owner and cashier, owner identity/branding, sidebar bottom only Logout, tab highlight, session guard, offline state.
- `test/owner-actions.test.tsx` — guarded hard-delete confirm + verbatim blocked error, business profile save over `PATCH /api/tenant/settings` + cached tenant update (happy-dom).
- `test/ui.test.tsx` — till/pay/receipt SSR markup plus the API-backed owner desk (seeded QueryClient + `AppProviders`): identity header, tab rail, profile, branches, staff, catalogue, stock, channels, receipt/loyalty, daily reports + CSV, plan/change log, plan-gated add-ons.
- `test/product-icons.test.ts` — the 10 fallback icons, validation, keyword fallback and default.
- `test/money.test.ts`, `cart.test.ts`, `ussd.test.ts`, `sales-csv.test.ts`, `offline-workbook.test.ts`, `store.test.ts` — pure logic and on-device store flows.
- `test/till-sync.test.ts` — sync engine: first-pull replace + stock mapping, delta merge, 60-minute staleness, failed-refresh retention, offline cash sale syncing once under concurrent/duplicate flush, deduplicated replay, retry UUID stability, USSD intent prerequisites and the offline no-op.
- `test/sync-mappers.test.ts` — device-id UUID extraction, sale → outbox body mapping, pull → collections/stock mapping, `mergeById`, till stock selection and relative freshness.
- `test/sync-outbox-api.test.ts` — `POST /api/sales/sync/outbox` URL/body/auth/response validation and pre-flight body rejection.

Current suite: **20 test files, 275 tests**. `.github/workflows/ci.yml` runs lint, typecheck, tests and the production build on pushes and pull requests to `main`.

## Deploy to Vercel (Hobby)

1. Push this folder as its own repository (or connect a repo and set **Root Directory** to `Ntango_frontend`).
2. Import the repo in Vercel:
   - Framework preset: **Next.js**
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output: Next.js default (`.next`)
3. Set `NEXT_PUBLIC_BACKEND_URL` to the Render API HTTPS URL. Redeploy the backend after new migrations/routes exist (incl. `0003_mute_wraith.sql` and the public tenants/contact-report routes).
4. Add the Vercel production URL to `CORS_ORIGINS` on Render.

## Not done yet / known notes

- The till, pay and receipt screens read the on-device store synced through `/api/sales/sync/pull` + `/api/sales/sync/outbox`; the owner desk is fully API-backed.
- Business contact details on the public home (phone, email, WhatsApp number in `src/data/home.ts`) and sample seed products/USSD merchant codes in `src/data/seed.ts` / backend demo seed remain placeholders — real USSD codes must be tested with a small live payment at onboarding.
- A full IndexedDB offline shell beyond the localStorage till store, sync cursor and TanStack Query cache is still to come. Offline behavior today relies on the persisted till store (`ntangopos.v1.state`), the sync cursor (`ntangopos.sync.v1`) and the query cache.
