-- Email alerts for door changes while the dashboard is in Away mode.
-- Runs entirely inside Supabase: a trigger on door_events calls the Resend
-- email API through pg_net. No server code, no service-role key.
--
-- Prerequisites: supabase/home-mode.sql and supabase/door-events.sql have been run.
--
-- STEP 1 (once): create a free account at https://resend.com and an API key.
--   Without a verified domain Resend only delivers to the email address you
--   signed up with (sender onboarding@resend.dev). That is fine for alerts to yourself.
--
-- STEP 2 (once): store the key and your address in Supabase Vault.
--   Run these two lines SEPARATELY, with your real values, and do NOT save them
--   into the repo. To change a value later use vault.update_secret(...).
--
--   select vault.create_secret('re_xxxxxxxxxxxxxxxx', 'resend_api_key');
--   select vault.create_secret('you@example.com', 'notify_email_to');
--
-- STEP 3: run everything below. Safe to run more than once.

create extension if not exists pg_net;
create extension if not exists supabase_vault;

create or replace function public.notify_door_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- ---- settings -------------------------------------------------------
  -- Ignore changes during this long after switching to Away, so leaving the
  -- house doesn't email you. '0 seconds' = every change counts.
  grace    interval := interval '0 seconds';
  -- Time zone used in the email text (the database itself works in UTC).
  tz       text := 'America/New_York';
  -- ---------------------------------------------------------------------
  v_mode   record;
  v_prev   boolean;
  v_key    text;
  v_to     text;
  v_state  text;
  v_when   text;
begin
  -- An email problem must never make the device's insert fail.
  begin
    select away, changed_at into v_mode from public.home_mode where id = true;
    if not found or not v_mode.away or new.created_at < v_mode.changed_at + grace then
      return new;
    end if;

    -- Only real changes: skip a repeat report of the state we were already in.
    select is_open into v_prev
    from public.door_events
    where device_id = new.device_id
      and (created_at, id) < (new.created_at, new.id)
    order by created_at desc, id desc
    limit 1;
    if found and v_prev = new.is_open then
      return new;
    end if;

    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key';
    select decrypted_secret into v_to  from vault.decrypted_secrets where name = 'notify_email_to';
    if v_key is null or v_to is null then
      raise warning 'door notification skipped: resend_api_key / notify_email_to missing in Vault';
      return new;
    end if;

    v_state := case when new.is_open then 'opened' else 'closed' end;
    v_when  := to_char(new.created_at at time zone tz, 'Dy Mon FMDD, FMHH12:MI:SS AM');

    perform net.http_post(
      url     := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_key
      ),
      body    := jsonb_build_object(
        'from',    'Room Monitor <onboarding@resend.dev>',
        'to',      jsonb_build_array(v_to),
        'subject', 'Door ' || v_state || ' while you''re away',
        'text',    'The door (' || new.device_id || ') was ' || v_state || ' at ' || v_when
                   || ' (' || tz || '). You are in Away mode.'
      )
    );
  exception when others then
    raise warning 'door notification failed: %', sqlerrm;
  end;
  return new;
end;
$$;

-- Only the trigger should run this, never API callers.
revoke all on function public.notify_door_change() from public, anon, authenticated;

drop trigger if exists door_events_notify on public.door_events;
create trigger door_events_notify
  after insert on public.door_events
  for each row execute function public.notify_door_change();

-- ---------------------------------------------------------------------------
-- TESTING
--   1. Switch the dashboard to Away.
--   2. Open/close the door (or insert a test row, then delete it):
--        insert into public.door_events (device_id, is_open) values ('door-01', true);
--   3. Check what Resend answered (kept for a few hours):
--        select id, status_code, content::text, error_msg, created
--        from net._http_response order by created desc limit 5;
--      200 = sent. 401/403 = bad API key or recipient not allowed. Nothing = trigger
--      skipped (not Away, repeat state, or Vault secrets missing; see Logs > Postgres).
-- ---------------------------------------------------------------------------
