# Dr. Sharmistha Bhattacharyya Clinic Platform

Next.js 15 (App Router, TypeScript, Tailwind CSS v4) web platform combining:

- **Public clinic website** (`/`, `/services`, `/locations`, `/blog`, `/about-dr-sharmistha`, `/contact`, `/connect`, `/book-consultation`) with SEO metadata, JSON-LD schema, `sitemap.xml`, `robots.txt`, `llms.txt`, and `llms-full.txt`.
- **Staff & clinical portal** (`/staff/*`) with role-based access control (`admin`, `doctor`, `receptionist`, `coordinator`), patient records, per-visit document archiving, multi-page iPad A4 handwriting pad, structured OPD prescription & OT discharge summary builder, server-side combined PDF merging (`pdf-lib`), clinical templates, billing, team management, and audit logging.

## Stack

- **Framework:** Next.js 15.5, React 19, TypeScript 5.9
- **Styling:** Tailwind CSS v4
- **Database & Auth:** Supabase (PostgreSQL + Auth)
- **File Storage:** Cloudflare R2 (prescriptions, discharge summaries, reports, receipts, per-visit drafts)
- **Payments:** Razorpay (orders + HMAC-verified webhooks)
- **Notifications:** Meta WhatsApp Cloud API (utility templates + direct media upload) & Brevo (transactional email + PDF attachments)
- **Video Consultations:** Google Calendar API + Meet link generation
- **PDFs:** `jspdf` (client A4 pad & typed Rx/discharge), `@react-pdf/renderer` (receipts), `pdf-lib` (server-side multi-document merge)

## Local Development

```bash
npm install
cp .env.example .env.local   # fill in credentials
npm run dev
```

## Verification Commands

```bash
npm run lint    # tsc --noEmit
npm run build   # production build & static route generation
```

## Project Structure

- `src/app/(site)/` — public marketing, procedure, location, blog, booking, and legal pages
- `src/app/connect/` — digital visiting-card hub (`/connect`)
- `src/app/staff/` — authenticated clinical & operations portal
- `src/app/api/` — booking, slots, Razorpay webhook, cron reminders, and authenticated staff endpoints
- `src/app/d/[token]/` — signed, expiring (30-day) document download links
- `src/components/site/` — public site components
- `src/components/portal/` — staff portal components (`A4Pad`, `TypedRx`, `Workspace`, `PatientVisitsArchive`, etc.)
- `src/lib/` — repositories, auth/session helpers, integrations (WhatsApp, Brevo, R2, Google, Razorpay), PDF & SEO utilities
- `data/content.json` — procedures, articles, and FAQs
- `supabase/migrations/` — database schema migrations
- `docs/whatsapp-templates.md` — Meta WhatsApp Cloud API utility template specification
- `scripts/create-owner.mjs` — one-time script to bootstrap the initial admin user
- `scripts/google-auth.mjs` — one-time OAuth helper for `GOOGLE_REFRESH_TOKEN`

## Environment Variables

See `.env.example` for the full list. Never commit `.env.local` or secrets.
