# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Logistics Hub": a Vietnamese/English web app for managing import/export shipments (sea + air): process steps, document checklists, customs-value/tax and landed-cost calculation, container load planning, DEM/DET free-time alerts, quotes, payments, reports. Production: `https://logistics-app-rupf.vercel.app` (Vercel + Neon Postgres). Tax results are estimates for study purposes (stated in README).

Stack: Next.js 15 App Router (React 19, strict TS, alias `@/*` → repo root), Auth.js v5 beta (Google, JWT sessions), Prisma 6 + PostgreSQL, exceljs/docx for exports, web-push + nodemailer for alerts, leaflet for route maps.

## Commands

```bash
npm install                 # postinstall runs `prisma generate`
npm run dev                 # http://localhost:3000
npm run build               # prisma generate && node scripts/db-push.mjs && next build
npm run db:push             # prisma db push (schema -> DB)
npx tsc --noEmit            # only static check available
```

There is **no lint config and no test suite**; `tsc --noEmit` is the verification step.

- `npm run build` pushes the schema to the DB first (`scripts/db-push.mjs`: uses `DATABASE_URL_UNPOOLED`, else strips `-pooler` from `DATABASE_URL`; skipped if no `DATABASE_URL`). `prisma db push` is additive-only here, so don't rely on it to drop/rename columns.
- `prisma/setup.sql` is an outdated bootstrap (only Shipment/Document); the real schema sync is `prisma db push` via `npm run build`/`db:push`, so a schema change needs no hand-written SQL.
- Local login without Google: set `AUTH_DEV_LOGIN=1` in `.env` (works only when `NODE_ENV !== "production"`).
- Env vars (see `.env.example`): `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID/SECRET`, optional `ALLOWED_EMAILS`, `CRON_SECRET`, SMTP (`SMTP_*`, `MAIL_FROM`, `MAIL_TRANSPORT`), web-push (`VAPID_*`), `FX_URL`, `NEXT_PUBLIC_SITE_URL`.

## Architecture

**Access control is layered; new pages/actions/routes must use it.**
1. `middleware.ts`: redirects unauthenticated users away from the `PROTECTED` path prefixes (add new private top-level routes to that list), and 308-redirects non-canonical Vercel hosts to `VERCEL_PROJECT_PRODUCTION_URL` (otherwise Google OAuth `redirect_uri_mismatch`). `/api/cron/*` is exempted so the Bearer header survives.
2. `lib/session.ts`: `requireLogin` (Google only, used by the 2FA page), `requireEmail` (login + 2FA satisfied), `apiEmail` (same for route handlers, returns `null`), `requireOwner` (must be in `ALLOWED_EMAILS`; guests only see shared shipments). Backed by `lib/allow.ts` and `lib/mfa.ts` (TOTP 2FA, signed `lh_mfa` cookie, lockout after 5 failures).
3. `lib/access.ts`: per-shipment roles `OWNER | EDIT | VIEW` (owner = `Shipment.userEmail`, others via `ShipmentShare`). Call `need(shipmentId, email, minRole)` in every action touching a shipment; it deliberately doesn't reveal whether the shipment exists. Other models (Contact, Quote, HsCode…) are scoped by `userEmail`.

**Data model** (`prisma/schema.prisma`): `Shipment` is the hub (documents, attachments stored directly in Postgres, payments, events, shares, audit log, quotes). Several columns are free-form JSON (`packages`, `containers`, `docInfo`, `lc`, `budget`, `stepDates`); always read them through the tolerant parsers in `lib/cargo.ts` (`readPackages`, `readContainers`, …) or `lib/steps.ts` rather than trusting the shape. `lib/db.ts` switches to the Neon WebSocket adapter when the host ends in `.neon.tech`, otherwise plain Prisma.

**Business logic lives in `lib/` as pure functions** (UI and server actions just call them):
- `process.ts`: 16-step import / 12-step export workflows (`getSteps`), default document checklists, Incoterms 2020 (`SEA_ONLY` terms are auto-mapped to FCA/CPT/CIP for air in the shipment form parser).
- `calc.ts`: `calcImport` (customs value by Incoterm group → duty → VAT → landed cost).
- `cargo.ts` (`loadPlan`, `CONTAINER_SPECS`, container-number validation), `lcl.ts`, `air.ts`: container load/stuffing, LCL and air chargeable-weight calculators surfaced in `app/(app)/calculator/*`.
- `demdet.ts` (free-time/DEM-DET status), `eta.ts`, `pnl.ts`, `fx.ts` (rates cached in `FxRate`), `docgen*.ts` (Word/Excel document generation), `importer.ts` (Excel bulk import).

**Mutations are Server Actions** colocated with pages (`app/(app)/**/actions.ts`, `"use server"`): parse `FormData` with the local `str/num/date` helpers, authorize with `requireEmail`/`requireOwner` + `need()`, write an `audit()` entry, then `revalidatePath`. Non-page endpoints are in `app/api/*` (export/backup, docx/xlsx reports, file download, ICS calendar by token, push, rates, cron).

**Public surface:** `/track/[token]` (customer tracking link via `Shipment.shareToken`), `/privacy`, `/terms`, landing page.

**Reminders:** `.github/workflows/reminders.yml` (daily 00:17 UTC) calls `/api/cron/reminders` with `Authorization: Bearer $CRON_SECRET` (the same value must be set in GitHub secrets and Vercel env); it sends email/push per user's `UserSetting`.

**i18n:** inline bilingual strings via `L("tiếng Việt", "English")` (`lib/i18n.ts`, `getL()` in `lib/i18n-server.ts`, `components/I18n.tsx`); language is stored per user in `UserSetting.lang`. Every new UI/email string needs both languages; many `lib/` helpers take a `lang` parameter. Code comments and domain labels are in Vietnamese.

**Security headers/CSP** are defined in `next.config.ts` (restricted `img-src`/`connect-src`; `/api/files/*` sets its own CSP). Loading any new external image/script/API from the browser requires editing the CSP. `exceljs` is in `serverExternalPackages`; Server Action body limit is 4 MB (Vercel cap ~4.5 MB).

## Project goal

A web app to manage and control import/export shipments and container load (sea + air): track each shipment through its process steps, keep the document checklist, estimate taxes and landed cost, plan how cargo loads into containers, and warn about free-time (DEM/DET), cut-off and document-expiry deadlines. Features: shipment management (Incoterms 2020, ETD/ETA, 16-step import / 12-step export workflow), document checklist (Invoice, Packing List, B/L or AWB, C/O, D/O, customs declaration…), tax and cost calculator, KPI dashboard (on-time delivery, lead time, logistics cost / cargo value, monthly cost, upcoming arrivals), plus sample data to try the app.

## Trucking module (`/trucking`)

Owner-only page for the container truck fleet: `Truck` (plate, payload `capacityKg`, `slots` of 20ft, driver, manual position) and `Trip` (one container to haul: pickup → drop-off, weight, run date, status PLANNED/ENROUTE/DONE/CANCELLED, optional `truckId`/`shipmentId`).
- `lib/trucking.ts`: pure `autoAssign()` — per-day first-fit-decreasing, one run per truck per day, respects payload and slots (20' = 1 slot, 40'/45' = 2), groups same-pickup trips, keeps existing assignments. It is a heuristic, not an optimal solver. `parseLocation()` accepts `"lat, lon"` or a port code from `lib/ports.ts`.
- `app/(app)/trucking/{page,actions}.ts(x)`: Server Actions use `requireOwner()` and scope every query by `userEmail`; `components/TruckMap.tsx` is the Leaflet map (OSM tiles are already allowed by CSP).
- Truck positions are **entered by hand**; there is no GPS/telematics integration (it would need a server-side integration and CSP/env changes). Container load estimation per container type remains `loadPlan()` in `lib/cargo.ts` (single item type, grid stacking, estimate only). Shipment tracking is still manual (`ShipmentEvent`, outbound links in `lib/tracking.ts`).

## User context

The owner is Cường, a logistics student whose strength is analysing economic/financial data and reading reports. He wants to understand the logistics system in depth, especially sea and air freight, import/export procedure, sales and purchasing, reporting, and notarised/certified documents. He often needs deliverables as Word and PowerPoint files. Reply in Vietnamese unless asked otherwise; explain logistics terms clearly (keep standard terms such as Incoterms, B/L, AWB, C/O, D/O in English).

## Deploy guide (from README)

1. **Database (Neon):** create a project (region Singapore), copy the *direct* connection string (pooling off) as `DATABASE_URL`, then run `prisma/setup.sql` once in Neon's SQL Editor.
2. **GitHub:** push this repo (private recommended for real data).
3. **Vercel:** import the repo; set `DATABASE_URL`, `AUTH_SECRET` (long random string), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`; deploy and note the URL.
4. **Google OAuth (Cloud Console):** configure the consent screen (External; add Test users while in Testing mode), create an OAuth *Web application* client with the app URL as authorized JavaScript origin and `<app-url>/api/auth/callback/google` as redirect URI (add `http://localhost:3000` equivalents for local use). Put the client ID/secret in Vercel, then redeploy. `redirect_uri_mismatch` means the URI does not match exactly (check `https` and trailing slash).

Local run needs Node.js 20+: `npm install`, copy `.env.example` to `.env` and fill it, `npm run db:push`, `npm run dev`.
