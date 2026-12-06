-- Lets the dashboard (signed-in users) read and switch the bedroom light.
-- Run in the Supabase SQL editor. Safe to run more than once.
-- This changes access rules only; the table's columns are not modified.
--
-- The ESP32's own access (how it reads desired_state / writes reported_state
-- and last_seen) is NOT touched by this script.

-- 1) Signed-in users can read the controls.
drop policy if exists "Authenticated users can read device controls" on public.device_controls;
create policy "Authenticated users can read device controls"
  on public.device_controls for select to authenticated using (true);

-- 2) Signed-in users can update rows, but ONLY the command columns (below).
drop policy if exists "Authenticated users can switch devices" on public.device_controls;
create policy "Authenticated users can switch devices"
  on public.device_controls for update to authenticated using (true) with check (true);

-- 3) Column-level privileges: the dashboard can write desired_state and
--    updated_at, never reported_state or last_seen (those belong to the device).
grant select on public.device_controls to authenticated;
revoke update on public.device_controls from authenticated;
grant update (desired_state, updated_at) on public.device_controls to authenticated;

-- If RLS is currently DISABLED on this table, the policies above have no effect
-- (everything is governed by grants). Don't enable RLS unless the ESP32's access
-- path is covered by its own policies first:
-- alter table public.device_controls enable row level security;
