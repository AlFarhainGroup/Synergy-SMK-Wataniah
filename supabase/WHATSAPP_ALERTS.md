# Urgent aduan alerts by WhatsApp (PRD ADU-07)

AJK members who handle aduan get a WhatsApp message within about 2 minutes when:

| Alert | When | Who gets it |
|---|---|---|
| **Segera** | A parent ticks "urgent" and nobody has screened the aduan yet | Aduan screeners + YDP |
| **Merah** | A screener sets Red priority (2-hour deadline) | Aduan screeners + YDP, except the screener who set it |
| **Lewat** | The response deadline has passed and the aduan is still open | Aduan screeners + YDP + Pengetua |

Each alert is sent **once** per aduan. If WhatsApp rejects every recipient, it is retried up to 3 times, 10 minutes apart.
Only aduan from the last 30 days are checked.

**What the message says.** It contains only the reference no., the alert type, the category, the deadline
and a link to the admin panel. It never contains the aduan text, location or anything about the reporter,
because WhatsApp is run by an outside company (Meta).

**Who receives it.** Only people who switch it on themselves under **Akaun saya › Makluman aduan WhatsApp**,
with their own number and a consent tick. Nobody else can see that number. Superadmin and YDP see only
"Makluman aktif" and a masked number (`60•••••789`) on the Pengguna page. The audit log records the
opt-in and the opt-out, but not the number.

## How it fits together

```
pg_cron (every 2 min) ──► Edge Function aduan-alert ──► claim_aduan_alerts()   (database decides what is due)
                                     │                    finish_aduan_alert()   (records sent / failed)
                                     └──► Meta WhatsApp Cloud API (one template message per person)
```

| File | Purpose |
|---|---|
| `migrations/20261221000900_aduan_alerts.sql` | Opt-in table, alert log, rules for who gets what |
| `functions/aduan-alert/index.ts` + `core.ts` | The Edge Function |
| `alerts_schedule.sql` | The 2-minute schedule. Fill in and run once. It holds a secret, so don't commit the filled-in copy |

## Step 1: Set up WhatsApp on Meta (about 1 hour, plus waiting for approvals)

Meta changes these screens often. If a name below differs, look for the nearest match.

1. **Business portfolio.** At <https://business.facebook.com> create a portfolio for *PIBG SMKA Wataniah*,
   or use the school's. Add a second admin so access isn't tied to one person.
2. **App.** At <https://developers.facebook.com> choose **My Apps › Create app**, pick the WhatsApp use case
   ("Connect with customers through WhatsApp"), and link it to the portfolio.
3. **Phone number.** In **WhatsApp › API Setup** you get a free *test number*. It can only message up to 5
   numbers that you verify there, which is enough for a trial. For real use, **add a phone number**:
   - Use a SIM the PIBG owns that is **not** already on WhatsApp. The number can't stay on the normal
     WhatsApp app.
   - Set the display name to "PIBG SMKA Wataniah" and wait for Meta to approve it.
   - Note the **Phone number ID** (a long number shown on the API Setup page). This is not the phone number itself.
4. **Payment.** In WhatsApp Manager, add a payment method. Each alert is a *utility* template message, and
   Meta charges per message. Check the current Malaysia rate on Meta's
   [pricing page](https://developers.facebook.com/docs/whatsapp/pricing). At PIBG volumes (a few to a few
   dozen alerts a month) the cost is small, but confirm it.
5. **Permanent token.** The token on API Setup expires after 24 hours. For a lasting one:
   **Business settings › Users › System users › Add** (role Admin) › **Assign assets**: the app and the WhatsApp
   account (full control) › **Generate token**, expiry **Never**, permissions
   `whatsapp_business_messaging` and `whatsapp_business_management`. Keep it in a password manager.
   Anyone with this token can send messages as the PIBG.
6. **Message template.** In **WhatsApp Manager › Message templates › Create template**:
   - Category: **Utility**
   - Name: `aduan_makluman`
   - Language: **Malay** (`ms`)
   - Body (copy exactly, including the line breaks):

     ```
     Makluman aduan SINERGY PIBG
     No. rujukan: {{1}}
     Jenis: {{2}}
     Kategori: {{3}}
     Tarikh akhir respons: {{4}}
     Sila semak di panel pentadbir: {{5}}
     Maklumat ini sulit. Jangan kongsi atau panjangkan mesej ini.
     ```
   - Sample values: `ADN-AB12CD`, `SEGERA, belum disaring`, `Keselamatan`, `21/12/2026, 3:15 PTG`,
     `https://your-site.vercel.app/#admin/aduan`
   - Submit, then wait for status **Active** (usually minutes, sometimes a day). If Meta asks you to change the
     category, keep it **Utility**, since these are operational alerts, not promotions.

## Step 2: Deploy the Edge Function

This needs the Supabase CLI (`npx supabase`), the same one used in README Option B. From the project folder:

```powershell
# 1. A long random secret that pg_cron uses to call the function
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. Secrets (replace the <...> values; one line in PowerShell is fine)
npx supabase secrets set ALERT_SECRET=<secret from step 1> WHATSAPP_TOKEN=<permanent token> WHATSAPP_PHONE_NUMBER_ID=<phone number ID> WHATSAPP_TEMPLATE=aduan_makluman WHATSAPP_LANG=ms ADMIN_URL=https://<your-site>/#admin/aduan

# 3. Deploy. --no-verify-jwt is required, because the function checks ALERT_SECRET itself
npx supabase functions deploy aduan-alert --no-verify-jwt
```

Optional: `WHATSAPP_API_VERSION` (default `v23.0`). Set it to the version shown on Meta's API Setup page if that is newer.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to Edge Functions automatically. The service key
stays on the server and is never in the web app.

**Trying it safely first:** deploy without `WHATSAPP_TOKEN`. The function then runs in *dry-run* mode:
it picks up alerts and logs them as **"Ujian (tidak dihantar)"** without sending anything. Those alerts count
as handled and won't be sent again later.

## Step 3: Send yourself a test message

```powershell
Invoke-RestMethod -Method Post -Uri "https://<PROJECT_REF>.supabase.co/functions/v1/aduan-alert" `
  -Headers @{ Authorization = "Bearer <ALERT_SECRET>" } -ContentType "application/json" `
  -Body '{"test_to":"0123456789"}'
```

You should get `ok: True` and a WhatsApp message with reference `ADN-UJIAN`. This doesn't touch any data.
Common errors:

| Error | Meaning |
|---|---|
| `HTTP 401` / code `190` | Token wrong or expired. Make the system-user token again |
| code `132001` | Template name or language doesn't match, or the template isn't approved yet |
| code `131030` | Using the test number and this recipient isn't in its 5 verified numbers |
| code `131026` | Recipient can't receive: not on WhatsApp, or an old app version |

## Step 4: Turn on the schedule

Open `alerts_schedule.sql`, replace `<PROJECT_REF>` and `<ALERT_SECRET>`, and run it once in the SQL Editor.
**Don't save the filled-in copy in the project folder.**

## Step 5: Opt in

Each screener, the YDP and the Pengetua: log in › **Akaun saya** › enter your WhatsApp number › tick the
consent box › **Simpan tetapan makluman**. To stop, untick and save.

## Checking it

- In the admin panel, open any aduan: the **Makluman WhatsApp** section shows each alert, how many people got it, and any error.
- SQL checks are at the bottom of `alerts_schedule.sql`: cron runs, function replies, alerts.
- **Pause everything:** `select cron.unschedule('aduan-alert');`

## Privacy notes (PDPA)

- Add one line to the AJK privacy notice: work numbers given for aduan alerts are used only for that,
  and the messages go through WhatsApp (Meta), which may process them outside Malaysia.
- The aduan itself stays in Supabase (Singapore). Only the reference, type, category and deadline go to Meta.
- When an AJK member leaves, deactivating their account stops their alerts straight away, because only active admins get them.

## Limits

- Delivery depends on Meta. The admin dashboard is still the primary place to watch aduan.
  Treat WhatsApp as a nudge, not a guarantee.
- If several alerts are due at once, up to 25 go out per run; the rest go 2 minutes later.
- An aduan that is screened, or closed, before a retry is skipped rather than sent late.
