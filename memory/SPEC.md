# Shubh Lakshmi Properties — living spec

Rebuild of https://shubh-lakshmi-properties.vercel.app/ (Firecrawl reference package) as a
FastAPI + MongoDB + React 19 real-estate site with a form-based admin panel.

## Public site (no login)
- `/` hero + search (keyword, type), WhatsApp group card, categories, featured (falls back to latest), CTA
- `/properties` filters: `type` (category slug), status, purpose, city, min/max price, bedrooms, sort, keyword `q`; pagination; category tabs. `?type=house|plot|rental|commercial` = the original category pages
- `/properties/:propertyId` gallery, specs (plot hides bed/bath), amenities, map link, call/WhatsApp, enquiry form
- `/contact` contact card (only shows configured phones/emails — no `tel:undefined`), message form
- `/login` → redirects to `/` (original had a public login; no public accounts exist). No admin link anywhere public.
- Floating WhatsApp button, maroon top bar, sticky header, mobile sheet nav, maroon/gold footer.

## Admin `/admin` (cookie session)
Unauthenticated → only the login form. Sections: Properties (table/mobile list, search/filter, publish/feature/status toggles, delete confirm), Add/Edit Property (all fields, category-kind–aware, image manager: drag-drop, multi, progress, cover, reorder, alt, replace, remove), Enquiries (read/unread, delete), Categories (CRUD + image + form type), Website Settings (business/contact, hero, homepage copy, promo banner, contact page, footer/hours/social, logo/favicon/OG, colors, SEO, navigation), Storage (real usage, by category, largest, orphans cleanup, warnings 80/90/95/100%), My Account (change email/password with current password).

## API (all under /api)
Public: GET /health, /settings, /categories, /properties, /properties/{id}, /meta/cities, /media/{path}; POST /enquiries (rate limited 5/h/IP, honeypot).
Admin (401 without session): POST /admin/login|logout|change-email|change-password, GET /admin/me; /admin/properties CRUD + PATCH /flags; POST /admin/properties/{pid}/images; PATCH|DELETE /admin/images/{id}; POST /admin/images (branding/content); GET|PUT /admin/settings; /admin/categories CRUD; /admin/enquiries list/PATCH/DELETE; /admin/storage/stats, POST cleanup-orphans, cleanup-temp.

## Data model (Mongo collections)
admin_accounts(email unique, bcrypt passwordHash) · sessions(id=HMAC(token), TTL) · rate_limits · settings(key="site", sections) · categories(slug unique, kind building|plot|commercial) · properties(propertyId unique e.g. SLP-H-001, nested pricing/location/specs/contact, images[] embedded, denormalized city/price for filters) · images(relPath unique, propertyId, size, dims) · enquiries.

## Storage
Root `STORAGE_DIR=/home/mrh123/data/Project-3` (exists in this pod too). Files in uploads/{properties/<PID>,branding,content}. Quota `STORAGE_QUOTA_BYTES=5000000000`, app-level enforced (lib/storage.py). OS hard quota NOT active (overlay FS) — docs/STORAGE_QUOTA.md.

## Seed (backend/seed.py, idempotent)
Settings, 4 categories (plot, house, rental, commercial), admin from ADMIN_EMAIL/ADMIN_PASSWORD, 8 sample listings with local images:
SLP-H-001, SLP-H-002 (house), SLP-P-001, SLP-P-002 (plot), SLP-R-001, SLP-R-002 (rental), SLP-C-001, SLP-C-002 (commercial). Featured: SLP-H-001, SLP-P-001, SLP-R-001, SLP-C-001. Business phones are blank by default (admin fills them in).

## Email
New enquiry → Emergent managed email to settings.contact.emailPrimary (if set). Not available on self-hosted server (skipped, logged).

## Deploy
.github/workflows/build.yml (runs-on: self-hosted) → deploy/deploy.sh (releases + atomic switch + health gate + rollback) → deploy/run.sh. Docs in docs/DEPLOYMENT.md.

## Notes (latest)
- Storage stats also report `missingFiles`/`missingCount` (referenced images absent from disk); Storage page shows a red alert.
- Preview pod: /home is NOT persistent across container restarts (Mongo and /app are). `python seed.py` re-downloads sample-listing images whose files are missing. On the real server the folder is persistent.
- Changing the admin password revokes all other sessions (by design) — parallel browser tests get logged out.
