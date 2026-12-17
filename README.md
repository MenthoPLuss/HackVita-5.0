# HackVita 5.0 — Event Platform

Full-stack event website, participant registration portal, payment adapter, durable transactional/campaign email engine, and organizer admin console for **HackVita 5.0** (the 24-hour hybrid hackathon conducted during **Technovus**, Jorhat Engineering College).

Built with **Next.js 15 App Router (Node.js server runtime)**, **TypeScript**, **PostgreSQL 16**, **Drizzle ORM**, **GSAP + ScrollTrigger**, **Lenis**, **OGL (WebGL)**, and **Vitest**.

---

## Architecture Decisions

1. **Full-stack Next.js Server (no static export)**:
   - Static export (`output: "export"`) was replaced with standard Next.js Node.js delivery (`next start`) so authenticated cookies (`HttpOnly`, `SameSite=Lax`), server-side authorization checks, payment order creation, HMAC-verified webhooks, and organizer admin tools run safely on the server.
   - Public landing effects (`Preloader`, `SmoothScroll`, `EditorTabs`, `ConsolePanel`, `NavPill`, `CursorSystem`, `GlitchOverlay`) are isolated in `LandingChrome` for `/`, while `/login`, `/signup`, `/dashboard/**`, `/admin/**`, and legal pages render in `AppShell` without side-panel squeezing.
2. **PostgreSQL + Drizzle ORM**:
   - Versioned SQL migrations live in `drizzle/` and are generated from `src/server/db/schema.ts`.
   - All database access is isolated inside `src/server/**` (`"server-only"`), never imported into client components.
   - A partial unique index on `registration_participants (user_id) WHERE is_active = true` prevents duplicate active registrations across teams at the database level.
3. **Authentication & Security**:
   - Passwords are hashed with Node.js `crypto.scrypt` + 16-byte random salt and verified with `timingSafeEqual`.
   - Sessions use 32-byte random tokens stored as SHA-256 hashes in PostgreSQL with `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies.
   - Mutating routes validate `Origin`/`Referer` (`assertSameOrigin`); webhook endpoints verify provider HMAC-SHA256 signatures over raw request bodies.
   - Organizers/admins are never seeded with a default password and cannot sign up publicly; they are provisioned exclusively via `npm run admin:create` and support RFC 6238 TOTP MFA.
4. **Payment Provider Adapter (`Sandbox` + `Razorpay`)**:
   - Business logic talks only to `PaymentProvider` (`src/server/payments/provider.ts`).
   - **Default mode is `sandbox`** (`SandboxPaymentProvider`). **Razorpay** (`RazorpayPaymentProvider`) is implemented for India INR checkouts and refunds (`rzp_test_*` in staging, `rzp_live_*` only after passing the server-side readiness gate).
   - No card numbers, CVVs, UPI PINs, or payment credentials are stored in the database or source control.
5. **Email Provider Adapter & Durable Queue (`Sink` + `SMTP` + `Resend`)**:
   - Essential transactional emails and optional promotional emails are strictly separated.
   - Jobs are persisted in `email_jobs` with exponential backoff retries (`1m, 5m, 15m, 60m, 240m`, max 5 attempts) so email delivery failures never discard a registration or payment.
   - **Default mode is `sink`**, which records dispatches safely without emailing external participants.

---

## Local Development Setup

### Prerequisites
- Node.js 20+ (tested on Node 26)
- Docker & Docker Compose (for local PostgreSQL 16 and Mailpit SMTP capture)

### 1. Start PostgreSQL & Mailpit
```bash
docker compose up -d
```
- PostgreSQL runs on `localhost:5432` (`hackvita` / `hackvita_local_dev_password` / db `hackvita`).
- Mailpit SMTP runs on `127.0.0.1:1025`, web inbox UI on `http://localhost:8025`.

### 2. Install dependencies & configure `.env`
```bash
npm ci
cp .env.example .env
```
Generate strong local secrets for `SESSION_SECRET` and `ENCRYPTION_KEY` (64 hex chars):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Run database migrations & seed confirmed defaults
```bash
npm run db:migrate
npm run db:seed
```
> `db:seed` inserts confirmed event facts (`HackVita 5.0`, `Early 2027`, `24` hours, `1–4` members, solo allowed, `Ritu Raj Bora`'s confirmed phone number, historical editions `1.0–4.0`, and 11 editable email templates). Unconfirmed fields remain `null`, `registrationOpen` remains `false`, and **no default admin account or password is created**.

### 4. Provision an organizer account
```bash
npm run admin:create -- --email organizer@example.org --name "Organizer Name" --role organizer
```
(Omit `--password` to be prompted securely, or pass `ADMIN_PASSWORD` in a one-off shell command. Minimum 12 characters.)

### 5. Run the app & email worker
```bash
npm run dev
# In a separate terminal when testing queued email delivery:
npm run worker:email
```
Visit `http://localhost:3000`.

---

## Environment Variables Reference

See `.env.example` for the complete template. Never commit `.env` or real credentials.

| Variable | Description | Default / Example |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://hackvita:...@localhost:5432/hackvita` |
| `APP_URL` | Canonical server origin for cookies, CSRF & links | `http://localhost:3000` |
| `NEXT_PUBLIC_SITE_URL` | Public production domain for SEO/OG/sitemap | `""` (unset until domain confirmed) |
| `SESSION_SECRET` | Random secret for session/security operations | 64-char hex |
| `ENCRYPTION_KEY` | 32-byte (64-hex) AES-256-GCM key for TOTP secrets | 64-char hex |
| `REQUIRE_ADMIN_MFA` | Enforce TOTP MFA on `/admin` & `/api/admin/**` | `false` (`true` recommended in prod) |
| `PAYMENT_PROVIDER` | `sandbox` or `razorpay` | `sandbox` |
| `PAYMENT_MODE` | `sandbox` or `live` | `sandbox` |
| `PAYMENT_LIVE_MODE_ENABLED` | Explicit gate flag for live charges | `false` |
| `PAYMENT_WEBHOOK_SECRET` | HMAC secret for local sandbox webhooks | dev string |
| `RAZORPAY_KEY_ID` | Razorpay Key ID (`rzp_test_*` or `rzp_live_*`) | `""` |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret | `""` |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Webhook Secret | `""` |
| `EMAIL_PROVIDER` | `sink`, `smtp`, or `resend` | `sink` |
| `EMAIL_FROM_ADDRESS` | Verified sender email address | `no-reply@hackvita.local` |
| `EMAIL_FROM_NAME` | Sender display name | `HackVita 5.0` |
| `EMAIL_SINK_ADDRESS` | Optional test sink address in non-prod SMTP | `sink@hackvita.local` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | SMTP server config (Mailpit / SES / Postmark) | `127.0.0.1` / `1025` |
| `RESEND_API_KEY` | Resend API key (when `EMAIL_PROVIDER=resend`) | `""` |
| `EMAIL_WEBHOOK_SECRET` | HMAC secret for delivery/bounce/complaint webhooks | dev string |
| `CRON_SECRET` | Bearer token for `POST /api/internal/email-worker` | dev string |

---

## Sandbox Payment Setup

1. Keep `PAYMENT_PROVIDER="sandbox"`, `PAYMENT_MODE="sandbox"`, and `PAYMENT_LIVE_MODE_ENABLED="false"`.
2. When an organizer sets `feeRequired = true` and a positive `feeAmountPaise` (e.g. `20000` for ₹200) in `/admin/settings` along with an approved Refund Policy, submitting a registration moves it to `awaiting_payment`.
3. Clicking **Pay Registration Fee** creates a server-side order and opens `/dashboard/payment/sandbox/[orderId]`.
4. Use the simulator buttons to test `captured`, `failed`, `cancelled`, and `duplicate_replay` signed webhooks.
5. **Transitioning to Razorpay Live Mode** requires ALL of:
   - Organizer Razorpay merchant account KYC & bank verification
   - `PAYMENT_PROVIDER="razorpay"`, `PAYMENT_MODE="live"`, `PAYMENT_LIVE_MODE_ENABLED="true"`
   - Live `rzp_live_*` key ID, key secret, and webhook secret pointing to `POST /api/webhooks/payments/razorpay`
   - Confirmed INR fee (`feeRequired=true`, `feeAmountPaise > 0`, `feeCurrency="INR"`)
   - Approved Refund & Cancellation Policy in `/admin/settings`
   - Both `merchantAccountConfirmed` and `livePaymentsApproved` checked in `/admin/settings`

---

## Test Email Setup & Domain Authentication

- **Sink Mode (`EMAIL_PROVIDER="sink"`, default)**: Logs metadata safely without network calls; jobs move to `sent` with `sink_*` IDs so registration/payment flows work offline.
- **Local SMTP (`EMAIL_PROVIDER="smtp"`)**: Uses Mailpit (`127.0.0.1:1025`); view captured emails at `http://localhost:8025`.
- **Production (`EMAIL_PROVIDER="resend"` or production SMTP)**:
  1. Configure **SPF** TXT record authorizing your provider (Resend / Amazon SES).
  2. Configure **DKIM** CNAME/TXT keys provided by the sender domain dashboard.
  3. Configure **DMARC** (`_dmarc.<domain>`) policy starting with `p=none` and moving to `p=quarantine` / `p=reject`.
  4. Point provider bounce/complaint webhooks to `POST /api/webhooks/email` so hard bounces and spam complaints automatically suppress future deliveries.
  5. Schedule `POST /api/internal/email-worker` (with `Authorization: Bearer $CRON_SECRET`) every 1–2 minutes in production, or run `npm run worker:email`.

---

## Organizer Admin Workflows

1. **Security (`/admin/security`)**: Enroll TOTP MFA (`Google Authenticator`, `1Password`, etc.) and store recovery codes offline. Set `REQUIRE_ADMIN_MFA="true"` in production.
2. **Publishing Confirmed Details (`/admin/settings`)**:
   - Fill confirmed dates, deadlines, venue, reporting time, on-campus arrangements, remote platform/submission/judging, eligibility, official social links, and Privacy/Terms/Refund policies.
   - The server blocks setting `registrationOpen = true` until all required fields are supplied.
   - **Contact Phone Discrepancy Notice**: Per `HackVita_5.0_Event_Details.md`, `Ritu Raj Bora` (`+91 93947 13455`) is confirmed, while `Asimangkan Boro` and `Abhimanyu Saikia` are pending (`null`). Do not publish personal phone numbers without explicit organizer confirmation.
3. **Registrations & CSV Export (`/admin/registrations`)**: Filter by status/mode, search teams, apply audited status changes, or export formula-escaped CSVs (audit-logged).
4. **Payments & Refunds (`/admin/payments`)**: Reconcile orders and webhooks, and initiate partial or full refunds through the configured payment adapter.
5. **Emails & Campaigns (`/admin/emails`)**: Edit and live-preview all 11 email templates, send test emails, create/approve/dispatch segmented campaigns (promotional campaigns automatically filter strictly to opted-in, non-suppressed participants), and process queued jobs.
6. **Winners Archive (`/admin/winners`)**: Add/edit/remove confirmed historical winner records with multiple photos and links.
7. **Audit Log (`/admin/audit`)**: Inspect all sensitive organizer actions.

---

## Data Retention, Privacy & India Compliance Review Checklist

- Participants can export all personal data in JSON (`/dashboard/profile`) and delete their account (`/api/account/delete`, anonymizing PII while blocking deletion if an active confirmed/awaiting-payment registration exists).
- Before opening public registrations in India, obtain organizer and legal sign-off on:
  - **Digital Personal Data Protection Act, 2023 (DPDP Act)**: Clear itemized purpose notice, verifiable consent for minors (if under-18 students participate), Grievance Officer contact details, and retention schedule.
  - **Payment Gateway / RBI Disclosures**: Published INR pricing (inclusive/exclusive of taxes), refund eligibility criteria, cancellation deadlines, and 5–7 business day refund settlement timelines on `/refund-policy`.

---

## Deployment Architecture & Production Launch Checklist

Recommended deployment:
- **App + API**: Node.js hosting supporting Next.js App Router (`Render`, `Railway`, `Fly.io`, or container on Cloud Run / EC2) running `npm run build && npm run start`.
- **Database**: Managed PostgreSQL 16 (Neon, RDS, Supabase Postgres, Cloud SQL) with least-privilege DB role and automated backups.
- **Worker**: Cron job calling `POST /api/internal/email-worker` every minute with `Authorization: Bearer $CRON_SECRET`.

### Production Launch Checklist
- [ ] Run `npm run db:migrate` and `npm run db:seed` on production PostgreSQL.
- [ ] Provision organizer account(s) via `npm run admin:create` and enroll TOTP MFA (`REQUIRE_ADMIN_MFA="true"`).
- [ ] Set `APP_URL`, `NEXT_PUBLIC_SITE_URL`, strong `SESSION_SECRET`, `ENCRYPTION_KEY`, and `CRON_SECRET`.
- [ ] Verify sender domain SPF/DKIM/DMARC and configure `EMAIL_PROVIDER` + `EMAIL_WEBHOOK_SECRET`.
- [ ] Enter confirmed HackVita 5.0 dates, venue, on-campus arrangements, remote details, eligibility, contacts, socials, and legal policies in `/admin/settings`.
- [ ] If charging a fee, complete Razorpay live KYC, configure `rzp_live_*` secrets, verify INR fee + Refund Policy, and satisfy the Live Payment Readiness Gate.
- [ ] Run smoke tests: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
