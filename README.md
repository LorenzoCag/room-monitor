# Room Monitor

A personal dashboard for monitoring indoor air quality remotely. An ESP32 with an SCD40 sensor uploads CO₂, temperature and humidity to Supabase every 60 seconds; this Next.js app reads that data and displays it.

**Features:** email/password login (Supabase Auth) · protected dashboard · latest temperature (°C/°F), CO₂ and humidity cards · color-coded CO₂ levels · 1 h / 24 h / 7 d history charts · auto-refresh every 60 s · last-reading time and online/offline status · loading, empty and error states.

**Home security:** a door sensor (ESP32) uploads open/closed events to `public.door_events`. The dashboard shows the latest known state (green = closed, orange = open), when it last changed and for how long, openings and open time today, and a chronological activity feed filterable by today / 7 days / 30 days. It updates live through Supabase Realtime and falls back to polling if Realtime is unavailable. It shows the latest *recorded* state only; it never infers that the device is online or offline. A **Home / Away** switch controls it: in Home mode monitoring is paused (nothing is loaded); in Away mode the full view runs and shows how many times the door opened since you left. The mode is stored in Supabase so all devices agree. Run `supabase/door-events.sql` (read policy + Realtime) and `supabase/home-mode.sql` (mode table) once. Optional email alerts for every door change while away: follow the steps in `supabase/door-notifications.sql` (a database trigger sends mail through Resend; the API key lives in Supabase Vault, never in this app). Optional email alerts for motion while away: run `supabase/motion-notifications.sql` (same Resend setup and Vault secrets as the door alerts). It emails the first detection of a burst (5-minute cooldown) and ignores the first 60 seconds after switching to Away; both are settings at the top of the script. Sensors are registered in `src/lib/security/sensors.ts`.

**Lighting:** the "Bedroom Lights" card switches an ESP32-controlled LED strip through `public.device_controls` (device `bedroom-led-01`). The toggle writes `desired_state` + `updated_at`; the card shows the device-confirmed `reported_state`, a pending indicator while the two differ, and online/offline based on `last_seen` (offline after 90 s). It re-syncs every 2 s. The browser only uses the signed-in user's session; run `supabase/device-controls.sql` once to allow it to read the row and write just those two columns.

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · Supabase (`@supabase/supabase-js`, `@supabase/ssr`) · Recharts.

## Setup

Requirements: Node.js 20.9+ (Node 22+ recommended — Supabase's client is dropping Node 20 support) and npm.

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local`:

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase **publishable** key (Project Settings → API) |
| `NEXT_PUBLIC_DEVICE_ID` | Optional. Defaults to `room-monitor-01` |
| `NEXT_PUBLIC_DOOR_DEVICE_ID` | Optional. Door sensor `device_id`. Defaults to `door-01` |
| `NEXT_PUBLIC_LIGHT_DEVICE_ID` | Optional. Light `device_id` in `device_controls`. Defaults to `bedroom-led-01` |

Then run:

```bash
npm run dev      # http://localhost:3000
```

Sign in with your existing Supabase user. There is no sign-up page by design.

## Scripts

```bash
npm run dev      # development server
npm run build    # production build
npm run start    # serve the production build
npm run lint     # ESLint
npx tsc --noEmit # type check
```

## Security notes

- Only the publishable key is used, always together with the signed-in user's session. Never add a `service_role`/secret key to this project.
- `.env.local` is git-ignored; only `.env.example` is committed.
- Access control lives in Supabase Row Level Security. `src/proxy.ts` only refreshes the session and redirects signed-out visitors to `/login`.
- The app is read-only: it never writes to the database.

## Project structure

```
src/
  proxy.ts                 Session refresh + redirect to /login
  app/                     Routes: / (dashboard) and /login
  components/              Dashboard, cards, charts, status badge, login form
  hooks/                   Polling, latest reading, history loading
  lib/
    supabase/              Browser client, proxy helper, env validation
    measurements.ts        Queries (paginated) and merge logic
    chart-data.ts          Time bucketing and axis ticks
    co2.ts, format.ts      CO₂ levels and formatting
    config.ts              Device ID, refresh interval, ranges, offline threshold
```

## How it works

- **Refresh:** the latest reading and the history are re-queried every 60 s (and when the tab becomes visible again).
- **Pagination:** Supabase returns at most 1000 rows per request, so history is fetched in pages. After the first load, refreshes only fetch rows newer than the last one, so the 7-day view stays cheap.
- **Charts:** 24 h and 7 d readings are averaged into 5- and 30-minute buckets for readability; 1 h shows every point.
- **Online/offline:** the sensor is "offline" when its last reading is older than 3 minutes (`OFFLINE_AFTER_MS` in `src/lib/config.ts`).
- **CO₂ levels:** Good < 800 ppm · Moderate 800–1199 · Poor 1200–1999 · Unhealthy ≥ 2000.

## Deploying (later)

Set the same environment variables in Vercel, and add the deployed URL to Supabase → Authentication → URL Configuration if you later add redirect-based auth flows.
