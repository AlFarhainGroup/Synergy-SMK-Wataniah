# SINERGY PIBG – web app (v2)

Source code for the SINERGY PIBG portal: vanilla JavaScript, built with Vite.
It runs on the Supabase database in [`../supabase`](../supabase/README.md),
or in **demo mode** on sample data when no Supabase keys are set.

## Run it

Requires Node.js 20 or later.

```bash
cd web
npm install
npm run dev        # http://localhost:5173  (demo mode until .env.local exists)
npm run build      # production files in web/dist
```

> **Tip:** this folder is inside OneDrive. `node_modules` holds thousands of small files that OneDrive will try to sync.
> Right-click `web/node_modules` and choose **Free up space**, or keep a working copy outside OneDrive.

## Connect to Supabase

1. Finish the database setup in [`supabase/README.md`](../supabase/README.md). It runs all migrations, **including `0800_web_v2.sql`**.
2. Copy `.env.example` to `.env.local` and fill in your values from **Supabase > Project Settings > API**:
   ```
   VITE_SUPABASE_URL=https://<your-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon / publishable key>
   ```
   Never use the `service_role` / secret key here.
3. `npm run dev` again. The yellow "Pratonton" banner disappears, and the banner text now comes from the `umum` setting.

## Deploy to Vercel

1. Put the project in a Git repository (GitHub) and import it in Vercel.
2. **Root Directory:** `web`. Vercel detects Vite, and `vercel.json` sets the build and security headers.
3. **Environment Variables:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The names made by the Supabase integration
   (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY` …) also work. The build stops if it is given the secret / service_role key.
   After adding or changing them, **redeploy**: the values are fixed into the site at build time.
4. After the first deploy, set the Vercel URL as **Site URL** and add it to **Redirect URLs** in Supabase Authentication (needed for password-reset links).
5. Once the domain is final, change `og:image` in `index.html` to the full address, for example `https://pibg.example.my/og-image.png`.
   WhatsApp needs an absolute URL to show the preview image.

## Installable app (PWA)

The portal is a Progressive Web App (PRD NFR-04):

- **Install:** Android / Chrome / Edge show a **Pasang aplikasi** button in the top bar. On iPhone it shows the "Add to Home Screen" steps.
  Shortcuts on the app icon: Ringkasan dana, Sumbang, Aduan, Semak status.
- **Offline:** the app shell is saved on the phone. Public pages that were opened before (figures, projects,
  announcements, records) can be read without internet, with a yellow banner saying the data may be out of date.
  Forms can't be sent offline and say so clearly.
- **Updates:** when a new version is deployed, a bar offers **Muat semula** so nobody is stuck on an old version.
- **Privacy:** only public data requested **without** a login is cached. Anything an admin loads while signed in
  (aduan, transactions, identities), private files and signed links are never stored by the service worker, and
  the data cache is cleared on sign-out. `npm test` checks these rules against the built `dist/sw.js`.

How it's built: `src/pwa/sw-template.js` is the service worker; `vite.config.js` turns it into `dist/sw.js`, listing
the hashed build files to precache. `src/pwa/register.js` handles install, updates and the offline banner.
The service worker runs only in production builds (`npm run build` + `npm run preview`), not in `npm run dev`.

## Structure

```
index.html            page shell: sidebar menu, meta tags, install manifest
public/               favicon, app icons, og-image.png, manifest.webmanifest
src/main.js           router: public pages (#ringkasan …) and admin pages (#admin/…)
src/session.js        login state, settings, admin menu by role
src/state.js          shared state and hasRole()
src/lib/supabase.js   real Supabase client, or demo client when no keys
src/lib/              formatting, labels (Malay), dialogs/toasts, CSV and uploads
src/pages/public/     parent-facing pages
src/pages/admin/      admin pages
src/pwa/              service worker template and its registration (install, update, offline)
src/demo/             sample data and in-browser stand-in for the database (demo mode only)
src/styles.css        all styles
api/share.js          Vercel function: link preview for one announcement (ANN-03)
tests/                service-worker rules and unit tests (bank matching, share page); run `npm test`
```

## What's new in v2

| Area | Change | PRD |
|---|---|---|
| Source | Recovered from the compiled build into readable modules; behaviour checked page-by-page against the original | – |
| Supabase | Real database when keys are set; demo mode otherwise; password reset now sends the e-mail address and return link | 11 |
| Announcements | Public feed with categories, detail page, WhatsApp share, upcoming events on the dashboard; admin editor with draft / scheduled / pinned / archived, image and PDF (tentative programme) | ANN-01–05, DSH-03 |
| Aduan | "Anda ialah" asked for every report (works for anonymous ones); public statistics page (counts only, small categories hidden); outcome required when closing; CSV report without identities | ADU-01, 05, 06, 08 |
| Projects | Project type, specifications, manpower, start date and duration; materials list with estimated costs; shown on the public project page | PRJ-02 |
| Tenders | Public notices and results; admin editor; result published by YDP only; conflict-of-interest declarations | TEN-01–04 |
| Mobile | Installable to the home screen (manifest + icons); WhatsApp / Facebook link previews | NFR-04, 05 |
| PWA | Service worker: works offline, install button, update prompt, offline banner | NFR-04 |
| Fund analytics | 12-month trend of collections vs. spending, filter by project; table view for every chart | DSH-04, 05, NFR-06 |
| Privacy | Aduan identity views written to the audit log; personal data deleted after the retention periods | ADU-09, PRV-03, PRV-04 |
| Events | "Tambah ke kalendar" (.ics) on announcements with a date | ANN-06 |
| Donations | Optional transfer slip (JPG, PNG or PDF, max 5 MB) with a donation notice, visible only to the Bendahari and YDP through a 5-minute link | DON-03 |
| Donations | "Import penyata bank (CSV)": reads the statement in the browser and suggests matches (same amount, date within ±3 days, reference first); each one is confirmed with two clicks | DON-05 |
| Security | Two-step sign-in with an authenticator app (Akaun saya). Required by the database for approvals once turned on; the dashboard reminds YDP, Bendahari and superadmin | ADM-06 |
| Sharing | WhatsApp/Facebook share links go through `/api/share?id=…` (a Vercel function), so each announcement shows its own title, summary and picture | ANN-03 |
| Users | "Undang & beri peranan": the superadmin types an e-mail, name and roles; the site sends the invite and saves the roles in one step (Edge Function `invite-admin`) | ADM-01, ADM-02 |
| Admin | MAT financial report (CSV and printable/PDF); dashboard shows MAT tasks due this week and approved spending without a receipt | FIN-06, ADM-05, DOC-03 |
| Fixes | Only YDP / Bendahari can mark phase progress as verified (matches the database rule) | PRJ-03 |

## Still to do

- Anti-spam (Cloudflare Turnstile) on public forms: needs a Cloudflare account.
- The old compiled build in the project root (`index.html`, `assets/`) is the previous preview. It can be removed once `web/` is deployed.
