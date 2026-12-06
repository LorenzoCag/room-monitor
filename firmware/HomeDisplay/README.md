# ESP32 home display

Flash this sketch onto the ESP32 that currently runs OverheadFlights. It uses the same ST7796 screen and pins. Keep your original flight sketch so you can switch back.

The screen refreshes every 15 seconds. Temperature, CO₂ and humidity are shown in both modes. In Away mode, it also shows the latest recorded door state. Press the button wired to GPIO 4 (active low) to toggle the same Home/Away setting the dashboard uses. The LCD displays the state returned by Supabase.

## Supabase setup

1. In the Supabase SQL editor, apply [lcd-display.sql](../../supabase/lcd-display.sql) after the existing Home/Away setup. If the display already works, rerun this script to add the button function and keep the existing token. The button uses the existing `public.home_mode` table.
2. Generate a display token locally with `openssl rand -hex 32`. Substitute the result for `YOUR_TOKEN` below and run the statement in the Supabase SQL editor. Change the device IDs if your dashboard uses different IDs.

   ```sql
   insert into lcd_private.display_settings (token_hash, room_device_id, door_device_id)
   values (sha256(convert_to('YOUR_TOKEN', 'UTF8')), 'room-monitor-01', 'door-01')
   on conflict (singleton) do update set
     token_hash = excluded.token_hash,
     room_device_id = excluded.room_device_id,
     door_device_id = excluded.door_device_id;
   ```

   The display token authorizes reading the LCD snapshot and toggling Home/Away. Rerunning this statement with a new token revokes the old one.

## Arduino setup

1. Copy `secrets.example.h` to `secrets.h` beside the sketch. Fill in your Wi-Fi settings, Supabase project URL (no trailing slash), publishable API key, and display token. For TLS, use the trusted root CA PEM for your Supabase project hostname. If your existing Supabase ESP32 sketch already validates that same hostname with a root CA, reuse its root CA PEM here.
2. Open `HomeDisplay.ino` in Arduino IDE. Use the same board and upload settings as OverheadFlights, with Arduino_GFX and ArduinoJson installed.
3. Upload to the display ESP32. Confirm the room readings appear, then press the button and check that the LCD changes mode. Reload the dashboard to verify it shows the same mode. Press again to restore the original mode.

Serial Monitor at 115200 reports the HTTP status if the request fails. Check the project URL, CA, SQL setup and display token. The sketch hides the previous snapshot when a refresh fails.
