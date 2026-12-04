-- Run in the Supabase SQL editor. Safe to run more than once.
-- The dashboard only ever READS door_events with the signed-in user's session
-- (role "authenticated"); it never writes.

-- 0) Check the current state first (optional):
--    select relrowsecurity as rls_enabled from pg_class where oid = 'public.door_events'::regclass;
--    select policyname, cmd, roles from pg_policies where tablename = 'door_events';
--    select * from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'door_events';

-- 1) Let signed-in users read door events.
--    Needed for both the normal queries and Realtime (Realtime applies the
--    same RLS policies, using the user's JWT, before delivering a change).
--    If RLS is already enabled on the table this is all that is required.
drop policy if exists "Authenticated users can read door events" on public.door_events;
create policy "Authenticated users can read door events"
  on public.door_events
  for select
  to authenticated
  using (true);

-- 1b) ONLY if RLS is currently DISABLED on the table: enabling it blocks every
--     role that has no policy, including the ESP32's uploads. Do not enable it
--     until the device's insert path is covered (it either uses the service-role
--     key, which bypasses RLS, or needs an insert policy for the role it uses).
-- alter table public.door_events enable row level security;

-- 2) Enable Realtime for the table (skipped if it is already published).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'door_events'
  ) then
    alter publication supabase_realtime add table public.door_events;
  end if;
end $$;

-- 3) Index for the dashboard's queries (per device, ordered/filtered by time).
create index if not exists door_events_device_created_idx
  on public.door_events (device_id, created_at desc);
