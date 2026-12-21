-- SINERGY PIBG · Schedule for WhatsApp aduan alerts (PRD ADU-07)
-- Run ONCE in the SQL Editor, after migration 0900 and after deploying the
-- `aduan-alert` Edge Function. This is not a migration because it holds your
-- project URL and secret: do not commit a filled-in copy to git.
--
-- Replace the two placeholders below:
--   <PROJECT_REF>   from Project Settings > General (e.g. abcdefghijklmnopqrst)
--   <ALERT_SECRET>  the same random value you set with
--                   supabase secrets set ALERT_SECRET=...   (at least 24 characters)

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Keep the URL and secret in Vault, not in the cron job text.
select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
select vault.create_secret('<ALERT_SECRET>', 'aduan_alert_secret');

-- Every 2 minutes (PRD target: alert within 5 minutes).
select cron.schedule(
  'aduan-alert',
  '*/2 * * * *',
  $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
               || '/functions/v1/aduan-alert',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                                                where name = 'aduan_alert_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- ---------------------------------------------------------------------------
-- Useful checks
-- ---------------------------------------------------------------------------
-- Is it running?          select * from cron.job_run_details where jobid =
--                           (select jobid from cron.job where jobname = 'aduan-alert')
--                           order by start_time desc limit 10;
-- Function replies:       select id, status_code, content from net._http_response order by id desc limit 10;
-- Alerts sent:            select * from public.complaint_alerts order by created_at desc limit 20;
-- Pause alerts:           select cron.unschedule('aduan-alert');
-- Change the secret:      select vault.update_secret(
--                           (select id from vault.secrets where name = 'aduan_alert_secret'), '<NEW_SECRET>');
