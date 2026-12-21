# SINERGY PIBG – Supabase setup

Database for the SINERGY PIBG portal (PRD v2, section 11). Everything here runs in
**your own Supabase account**. Nothing has been created on any account yet.

## What's in this folder

| File | What it does |
|---|---|
| `migrations/20261221000100_core_schema.sql` | Tables: settings, admin users, projects, phases, transactions, documents, tasks, aduan, donation notices, shop |
| `migrations/20261221000200_security.sql` | Role checks, guards on direct edits, row-level security on every table |
| `migrations/20261221000300_functions.sql` | The 16 server functions the app calls (approve, void, submit aduan, place order…) |
| `migrations/20261221000400_public_views.sql` | Read-only views for parents (approved figures only, no internal fields) |
| `migrations/20261221000500_audit_log.sql` | Insert-only audit log, filled automatically |
| `migrations/20261221000600_storage.sql` | File buckets `bukti` (private), `kedai` and `awam` (public) and their rules |
| `migrations/20261221000700_prd_v2_additions.sql` | PRD v2 features: announcements, tenders, project materials, aduan reporter group, public aduan statistics |
| `migrations/20261221000800_web_v2.sql` | For web app v2: project detail fields in public views; closing an aduan needs an outcome |
| `migrations/20261221000900_aduan_alerts.sql` | WhatsApp alerts for urgent, Red and overdue aduan: opt-in numbers and alert log |
| `functions/aduan-alert/` | Edge Function that sends the WhatsApp alerts |
| `functions/invite-admin/` | Edge Function behind "Undang & beri peranan": a superadmin invites a new admin by e-mail and gives roles in one step |
| `alerts_schedule.sql` | Runs the alerts every 2 minutes (fill in and run once; see [WHATSAPP_ALERTS.md](WHATSAPP_ALERTS.md)) |
| `migrations/20261221001000_prd_v2_gaps.sql` | Identity views logged (ADU-09), monthly trend view (DSH-05), personal-data clean-up function (PRV-03) |
| `migrations/20261221001100_prd_v2_should.sql` | Transfer slip with a donation notice (DON-03); two-step sign-in required for YDP, Bendahari and superadmin once they turn it on (ADM-06) |
| `migrations/20261221001200_api_grants.sql` | Lets signed-in admins reach the tables (row-level security still decides what each role sees). Needed because new Supabase projects no longer grant this automatically |
| `migrations/20261221001300_announcements_more.sql` | Announcements can be event posters, meeting schedules and seminars; the super admin, YDP and Setiausaha may add, change and delete them; public files up to 5 MB, PDF agendas and minutes allowed |
| `retention_schedule.sql` | Runs the personal-data clean-up daily (run once; no secrets) |
| `seed.sql` | Real starting content: settings, 5 projects, 3 phases, 15 tasks. No demo money, orders or complaints |
| `bootstrap_first_admin.sql` | Makes you the first superadmin |
| `tests/` | 164 automated checks: 137 database rules, 11 for the alert function and 16 for the invite function (no Supabase account needed) |

## Step 1 – Create the project

1. Sign in to <https://supabase.com> with the account you want to use.
2. **New project**
   - Name: `sinergy-pibg`
   - Database password: generate a strong one and keep it in a password manager
   - Region: **Southeast Asia (Singapore)**, closest to Malaysia (PRD PRV-07)
3. Wait until the project is ready.

## Step 2 – Run the SQL

**Option A – SQL Editor (simplest).** In **SQL Editor > New query**, paste and run each file
**in this order**, one at a time:

1. `20261221000100_core_schema.sql`
2. `20261221000200_security.sql`
3. `20261221000300_functions.sql`
4. `20261221000400_public_views.sql`
5. `20261221000500_audit_log.sql`
6. `20261221000600_storage.sql`
7. `20261221000700_prd_v2_additions.sql`
8. `20261221000800_web_v2.sql`
9. `20261221000900_aduan_alerts.sql`
10. `20261221001000_prd_v2_gaps.sql`
11. `20261221001100_prd_v2_should.sql`
12. `20261221001200_api_grants.sql`
13. `20261221001300_announcements_more.sql`
14. `seed.sql`

Then, once, `retention_schedule.sql` (deletes aduan contacts, donor phones and order contacts after the PRD retention periods).

**Inviting admins (Pengguna & peranan → Undang & beri peranan).** The `invite-admin` Edge Function is **not** deployed by the GitHub integration (it only applies migrations). Deploy it once from this folder with `npx supabase login` then `npx supabase functions deploy invite-admin --project-ref <your project ref>`; it needs no secrets of yours. Until then the button still saves roles for people who already have an account. Supabase's built-in e-mail only delivers to members of your Supabase organisation and only a few per hour, so before inviting other AJK set your own sender in Authentication → Emails → SMTP Settings (for example a school Gmail account with an app password, Brevo or Resend). Also check Authentication → URL Configuration: Site URL is the live site and it is listed under Redirect URLs.

**Two-step sign-in (ADM-06).** In the dashboard, Authentication → Multi-Factor should have TOTP enabled (it is by default). Once a YDP, Bendahari or superadmin turns it on in "Akaun saya", the database gives them those roles only after the 6-digit code. If someone loses their phone, the project owner removes their authenticator in the SQL Editor so they can sign in with the password and set it up again:

```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their@email');
```

If the only superadmin is locked out, run that in the SQL Editor for the superadmin's own e-mail.

Each should finish with "Success. No rows returned". If one fails, stop and send me the error.

**Option B – Supabase CLI** (better later, keeps a history of changes). From the project folder:

```bash
npx supabase login                      # log in with the account you want to use
npx supabase link --project-ref <ref>   # <ref> is in Project Settings > General
npx supabase db push                    # runs the migrations in order
```

Then run `seed.sql` in the SQL Editor.

## Step 3 – Authentication settings

In **Authentication**:

- **Sign In / Providers > Email**: enabled.
- **Turn off "Allow new users to sign up".** Admin accounts are by invitation only, and parents don't log in.
- **URL Configuration > Site URL**: your Vercel address once deployed (for now `http://localhost:5173`).
  Add the same address to **Redirect URLs** so password-reset links work.

## Step 4 – Make yourself superadmin

1. **Authentication > Users > Invite user**: enter your e-mail, then open the invitation and set a password.
2. Open `bootstrap_first_admin.sql`, put in your e-mail and name, and run it in the SQL Editor.
3. Invite the other AJK members the same way and give them roles (the optional part of the same file).
   Suggested starting roles (PRD 5.2):
   - YDP → `ydp`
   - Bendahari → `bendahari`
   - Setiausaha → `setiausaha`
   - Project PICs → `pic`
   - Pengetua → `pengetua`
   - Aduan screeners → `aduan_penyaring`
   - Identity viewers (YDP and counsellor only) → `aduan_identiti`
   - Shop manager → `kedai`

## Step 5 – Before anything is public

- The Bendahari enters the real bank details and uploads the DuitNow QR to the `awam` bucket.
  Payment details stay hidden until a Bendahari or YDP sets `disahkan` to true. No one else can.
- The shop starts **closed** (`kedai.dibuka = false`). Open it once products and prices are confirmed.
- **Project Settings > API**: note the **Project URL** and the **anon / publishable key**. The app needs these two.
  **Never** put the `service_role` / secret key in the app.

## Notes

- **Security Advisor** will warn about "security definer views" for the `public_*` views. This is on purpose:
  those views are how parents see approved figures without any access to the tables underneath.
- **Free plan**: projects pause after a period of inactivity, which would take the portal offline (PRD 11.1).
  Check current pricing and decide on the paid plan or a keep-alive before launch.
- **Backups**: confirm daily backups for your plan, and test one restore before go-live (PRD NFR-09).
- **Urgent-aduan alerts (ADU-07)** go by WhatsApp. Setup is separate, because it needs a Meta WhatsApp
  Business account: see [WHATSAPP_ALERTS.md](WHATSAPP_ALERTS.md). The portal works without it.

## Running the tests

No Supabase account is needed. Requires Node.js 22.18 or newer.

```bash
cd supabase/tests
npm install
npm test        # expect: 98 passed, 0 failed  then  11 passed, 0 failed
```

## Connecting the app

The app's source is in [`../web`](../web/README.md). Put the Project URL and anon key in `web/.env.local`, as described there.
