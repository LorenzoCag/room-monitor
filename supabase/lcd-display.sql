-- Apply after home-mode.sql. Configure a token as described in the firmware README.
begin;

create schema if not exists lcd_private;
revoke all on schema lcd_private from public, anon, authenticated;

create table if not exists lcd_private.display_settings (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32),
  room_device_id text not null,
  door_device_id text not null
);
revoke all on lcd_private.display_settings from public, anon, authenticated;

create or replace function public.lcd_snapshot(display_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings lcd_private.display_settings%rowtype;
  mode boolean;
  room jsonb;
  door_open boolean;
begin
  if display_token is null or length(display_token) <> 64 then
    raise insufficient_privilege using message = 'Invalid display token';
  end if;
  select * into settings from lcd_private.display_settings
  where singleton and token_hash = pg_catalog.sha256(pg_catalog.convert_to(display_token, 'UTF8'));
  if not found then
    raise insufficient_privilege using message = 'Invalid display token';
  end if;

  select away into mode from public.home_mode where id = true;
  select jsonb_build_object('temperature', temperature, 'co2', co2, 'humidity', humidity,
    'age_seconds', extract(epoch from statement_timestamp() - created_at))
  into room from public.measurements
  where device_id = settings.room_device_id and created_at is not null
  order by created_at desc, id desc limit 1;

  if mode is true then
    select is_open into door_open from public.door_events
    where device_id = settings.door_device_id and created_at is not null
    order by created_at desc, id desc limit 1;
  end if;
  return jsonb_build_object('away', mode, 'room', room, 'door_open', door_open);
end;
$$;

revoke all on function public.lcd_snapshot(text) from public, anon, authenticated;
grant execute on function public.lcd_snapshot(text) to anon;

create or replace function public.lcd_toggle_home_mode(display_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if display_token is null or length(display_token) <> 64 or not exists (
    select 1 from lcd_private.display_settings
    where singleton and token_hash = pg_catalog.sha256(pg_catalog.convert_to(display_token, 'UTF8'))
  ) then
    raise insufficient_privilege using message = 'Invalid display token';
  end if;

  update public.home_mode set away = not away where id = true;
  if not found then
    raise exception 'Home mode is not configured';
  end if;

  return public.lcd_snapshot(display_token);
end;
$$;

revoke all on function public.lcd_toggle_home_mode(text) from public, anon, authenticated;
grant execute on function public.lcd_toggle_home_mode(text) to anon;
commit;
