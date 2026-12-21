-- SINERGY PIBG · Schedule the personal-data clean-up (PRD PRV-03)
-- Run ONCE in the SQL Editor after migration 1000. It holds no secrets.
-- Every day at 03:15 Malaysia time (19:15 UTC) it removes:
--   aduan contact details 12 months after the case is closed,
--   donor phone numbers 24 months after matching,
--   order names and phones 12 months after the order is completed or cancelled.

create extension if not exists pg_cron;

select cron.schedule('purge-personal-data', '15 19 * * *', $$ select private.purge_personal_data() $$);

-- Check runs:  select * from cron.job_run_details where jobid =
--                (select jobid from cron.job where jobname = 'purge-personal-data') order by start_time desc limit 5;
-- Run now:     select private.purge_personal_data();
-- Stop:        select cron.unschedule('purge-personal-data');
