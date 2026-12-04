-- Run in the Supabase SQL editor. Safe to run more than once.
-- Stores the dashboard's Home / Away mode in a single row so every device agrees.

create table if not exists public.home_mode (
  -- `id` is always true, so the table can only ever hold one row.
  id boolean primary key default true check (id),
  away boolean not null default false,
  changed_at timestamptz not null default now()
);

insert into public.home_mode (id, away) values (true, false)
on conflict (id) do nothing;

-- changed_at is maintained by the database (no client clock involved).
create or replace function public.home_mode_touch()
returns trigger
language plpgsql
as $$
begin
  if new.away is distinct from old.away then
    new.changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists home_mode_touch on public.home_mode;
create trigger home_mode_touch
  before update on public.home_mode
  for each row execute function public.home_mode_touch();

-- Only signed-in users can read or change the mode.
alter table public.home_mode enable row level security;

drop policy if exists "Authenticated users can read home mode" on public.home_mode;
create policy "Authenticated users can read home mode"
  on public.home_mode for select to authenticated using (true);

drop policy if exists "Authenticated users can update home mode" on public.home_mode;
create policy "Authenticated users can update home mode"
  on public.home_mode for update to authenticated using (true) with check (true);

grant select, update on public.home_mode to authenticated;
