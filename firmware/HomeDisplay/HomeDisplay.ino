#include <Arduino_GFX_Library.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include "secrets.h"

// Reuse the OverheadFlights display and wiring: DC=9, CS=10, SCL=12, SDA=11, RST=8.
Arduino_ESP32SPI bus(9, 10, 12, 11, -1);
Arduino_ST7796 screen(&bus, 8, 1);

constexpr uint8_t BUTTON_PIN = 4;
constexpr uint32_t DEBOUNCE_MS = 30;
constexpr uint32_t POLL_MS = 15000;
constexpr float STALE_SECONDS = 300;
constexpr uint16_t BG = 0x0841;
constexpr uint16_t INK = 0xFFFF;
constexpr uint16_t MUTED = 0xBDF7;
constexpr uint16_t GREEN = 0x07E0;
constexpr uint16_t ORANGE = 0xFD20;

bool displayReady = false;
uint32_t lastPoll = 0;
bool lastButtonReading = HIGH;
bool stableButtonState = HIGH;
uint32_t buttonChangedAt = 0;

void line(int y, const char *text, uint8_t size, uint16_t color) {
  screen.setCursor(18, y);
  screen.setTextSize(size);
  screen.setTextColor(color);
  screen.print(text);
}

void header(const char *mode, uint16_t color) {
  screen.fillScreen(BG);
  line(16, "HOME MONITOR", 3, INK);
  line(51, mode, 2, color);
  screen.drawFastHLine(18, 76, screen.width() - 36, MUTED);
}

void message(const char *detail) {
  if (!displayReady) return;
  header("STATUS UNAVAILABLE", ORANGE);
  line(96, detail, 2, INK);
}

void render(const JsonDocument &snapshot) {
  const JsonVariantConst away = snapshot["away"];
  const JsonVariantConst room = snapshot["room"];
  const JsonVariantConst door = snapshot["door_open"];
  header(away.is<bool>() ? (away.as<bool>() ? "AWAY" : "HOME") : "MODE UNKNOWN", MUTED);

  char text[48];
  if (room["temperature"].is<float>()) {
    snprintf(text, sizeof(text), "Temp   %.1f C", room["temperature"].as<float>());
  } else {
    snprintf(text, sizeof(text), "Temp   --");
  }
  line(92, text, 3, INK);
  if (room["co2"].is<float>()) {
    snprintf(text, sizeof(text), "CO2    %.0f ppm", room["co2"].as<float>());
  } else {
    snprintf(text, sizeof(text), "CO2    --");
  }
  line(128, text, 3, INK);
  if (room["humidity"].is<float>()) {
    snprintf(text, sizeof(text), "RH     %.0f%%", room["humidity"].as<float>());
  } else {
    snprintf(text, sizeof(text), "RH     --");
  }
  line(164, text, 3, INK);
  if (room.isNull()) {
    line(205, "No room readings", 2, ORANGE);
  } else if ((room["age_seconds"] | 0.0f) > STALE_SECONDS) {
    line(205, "Room readings are old", 2, ORANGE);
  }

  if (away.is<bool>() && away.as<bool>()) {
    if (!door.is<bool>()) {
      line(245, "Door: unknown", 3, MUTED);
    } else if (door.as<bool>()) {
      line(245, "Door: OPEN", 3, ORANGE);
    } else {
      line(245, "Door: CLOSED", 3, GREEN);
    }
  }
}

void refreshDisplay(bool toggleMode) {
  if (WiFi.status() != WL_CONNECTED) {
    message("Waiting for Wi-Fi");
    return;
  }
  if (time(nullptr) < 1700000000) {
    message("Syncing clock");
    return;
  }

  WiFiClientSecure tls;
  tls.setCACert(SUPABASE_ROOT_CA);
  tls.setHandshakeTimeout(8);
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  const char *rpc = toggleMode ? "lcd_toggle_home_mode" : "lcd_snapshot";
  if (!http.begin(tls, String(SUPABASE_URL) + "/rest/v1/rpc/" + rpc)) {
    message("Check Supabase URL");
    return;
  }
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");

  JsonDocument request;
  request["display_token"] = DISPLAY_TOKEN;
  String payload;
  serializeJson(request, payload);
  int status = http.POST(payload);

  JsonDocument snapshot;
  bool valid = false;
  if (status == HTTP_CODE_OK) {
    valid = !deserializeJson(snapshot, http.getString()) &&
            snapshot.is<JsonObject>() && (!toggleMode || snapshot["away"].is<bool>());
  }
  http.end();

  if (valid) {
    render(snapshot);
  } else {
    Serial.printf("%s request failed (HTTP %d)\n", rpc, status);
    if (status == 401 || status == 403 || (toggleMode && status == 404)) {
      message("Check display setup");
    } else {
      message(toggleMode ? "Mode update unconfirmed" : "Cannot load readings");
    }
  }
}

void checkButton() {
  const uint32_t now = millis();
  const bool reading = digitalRead(BUTTON_PIN);
  if (reading != lastButtonReading) {
    lastButtonReading = reading;
    buttonChangedAt = now;
  }
  if (reading == stableButtonState || now - buttonChangedAt < DEBOUNCE_MS) return;

  stableButtonState = reading;
  if (stableButtonState == LOW) {
    refreshDisplay(true);
    lastPoll = millis();
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  lastButtonReading = stableButtonState = digitalRead(BUTTON_PIN);
  displayReady = screen.begin(10000000);
  if (!displayReady) {
    Serial.println("TFT initialization failed");
    return;
  }
  screen.setTextWrap(false);
  message("Waiting for Wi-Fi");
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  lastPoll = millis() - POLL_MS;
}

void loop() {
  if (displayReady) {
    checkButton();
    // Leave time to debounce a press before starting a blocking network poll.
    if (lastButtonReading == stableButtonState && millis() - lastPoll >= POLL_MS) {
      refreshDisplay(false);
      lastPoll = millis();
    }
  }
  delay(5);
}
