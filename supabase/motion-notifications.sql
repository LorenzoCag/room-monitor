-- Email alerts for motion detected while the dashboard is in Away mode.
-- Runs entirely inside Supabase: a trigger on motion_events calls the Resend
-- email API through pg_net. No server code, no service-role key.
--
-- Prerequisites:
--   * supabase/home-mode.sql has been run.
--   * The Resend API key and your address are already in Supabase Vault. These
--     are the SAME two secrets the door alerts use (see STEP 1 and STEP 2 in
--     supabase/door-notifications.sql). If you haven't set them up yet, do that
--     first; nothing else is needed here:
--
--       select vault.create_secret('re_xxxxxxxxxxxxxxxx', 'resend_api_key');
--       select vault.create_secret('you@example.com', 'notify_email_to');
--
-- Run everything below in the Supabase SQL editor. Safe to run more than once.

create extension if not exists pg_net;
create extension if not exists supabase_vault;

create or replace function public.notify_motion_detected()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- ---- settings -------------------------------------------------------
  -- Ignore motion during this long after switching to Away, so walking out of
  -- the room doesn't email you. '0 seconds' = every detection counts.
  grace    interval := interval '60 seconds';
  -- Only the FIRST detection of a burst is emailed: if the sensor already
  -- detected motion within this window, stay quiet. Someone moving around
  -- produces many detections; this keeps it to one email per visit.
  -- '0 seconds' = email every single detection.
  cooldown interval := interval '5 minutes';
  -- Time zone used in the email text (the database itself works in UTC).
  tz       text := 'America/New_York';
  -- ---------------------------------------------------------------------
  v_mode   record;
  v_key    text;
  v_to     text;
  v_when   text;
  v_count  bigint;
begin
  -- An email problem must never make the device's insert fail.
  begin
    select away, changed_at into v_mode from public.home_mode where id = true;
    if not found or not v_mode.away or new.created_at < v_mode.changed_at + grace then
      return new;
    end if;

    -- Part of an ongoing burst? Then the first detection already notified you.
    if cooldown > interval '0 seconds' and exists (
      select 1
      from public.motion_events
      where device_id = new.device_id
        and (created_at, id) < (new.created_at, new.id)
        and created_at > new.created_at - cooldown
    ) then
      return new;
    end if;

    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key';
    select decrypted_secret into v_to  from vault.decrypted_secrets where name = 'notify_email_to';
    if v_key is null or v_to is null then
      raise warning 'motion notification skipped: resend_api_key / notify_email_to missing in Vault';
      return new;
    end if;

    v_when := to_char(new.created_at at time zone tz, 'Dy Mon FMDD, FMHH12:MI:SS AM');

    select count(*) into v_count
    from public.motion_events
    where device_id = new.device_id
      and created_at >= v_mode.changed_at;

    perform net.http_post(
      url     := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_key
      ),
      body    := jsonb_build_object(
        'from',    'Room Monitor <onboarding@resend.dev>',
        'to',      jsonb_build_array(v_to),
        'subject', 'Motion detected while you''re away',
        'text',    'Motion was detected in the room (' || new.device_id || ') at ' || v_when
                   || ' (' || tz || '). You are in Away mode.'
                   || E'\n\nDetections since you left: ' || v_count
                   || case when cooldown > interval '0 seconds' then
                        E'\n\nYou won''t get another email until there have been '
                        || (extract(epoch from cooldown) / 60)::int
                        || ' minutes without motion.'
                      else '' end
      )
    );
  exception when others then
    raise warning 'motion notification failed: %', sqlerrm;
  end;
  return new;
end;
$$;

-- Only the trigger should run this, never API callers.
revoke all on function public.notify_motion_detected() from public, anon, authenticated;

drop trigger if exists motion_events_notify on public.motion_events;
create trigger motion_events_notify
  after insert on public.motion_events
  for each row execute function public.notify_motion_detected();

-- ---------------------------------------------------------------------------
-- TESTING
--   1. Switch the dashboard to Away and wait longer than the `grace` time above
--      (or temporarily set grace to '0 seconds' and re-run this script).
--   2. Walk in front of the sensor, or insert a test row (then delete it):
--        insert into public.motion_events (device_id) values ('room-monitor-01');
--      Note: a second test within `cooldown` of the first will NOT send an
--      email on purpose. Wait it out, or set cooldown to '0 seconds' to test.
--   3. Check what Resend answered (kept for a few hours):
--        select id, status_code, content::text, error_msg, created
--        from net._http_response order by created desc limit 5;
--      200 = sent. 401/403 = bad API key or recipient not allowed. Nothing = trigger
--      skipped (not Away, still within grace/cooldown, or Vault secrets missing;
--      see Logs > Postgres).
-- ---------------------------------------------------------------------------
