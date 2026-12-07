#include <Wire.h>
#include <SensirionI2cScd4x.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include <time.h>

#include "secrets.h"
#include "certificates.h"

// ==========================================
// CONFIGURATION
// ==========================================

const unsigned long SENSOR_INTERVAL = 5000;
const unsigned long UPLOAD_INTERVAL = 60000;
const unsigned long RECONNECT_INTERVAL = 15000;

constexpr uint8_t PIR_PIN = 27;
constexpr unsigned long PIR_WARMUP_MS = 60000;
constexpr unsigned long MODE_POLL_MS = 10000;

const char* DEVICE_ID = "room-monitor-01";

SensirionI2cScd4x sensor;
WebServer server(80);

// ==========================================
// STATE
// ==========================================

uint16_t co2 = 0;
float temperature = 0;
float humidity = 0;

unsigned long pirStartedAt = 0;
bool pirReady = false;
bool motionDetected = false;
bool modeKnown = false;
bool awayMode = false;
bool pirSawClear = false;
unsigned long lastModePoll = 0;

bool hasReading = false;
bool cloudConnected = false;

unsigned long lastReading = 0;
unsigned long lastValidReading = 0;
unsigned long lastUpload = 0;
unsigned long lastSuccessfulUpload = 0;
unsigned long lastReconnect = 0;

String accessToken = "";
unsigned long tokenIssuedAt = 0;
unsigned long tokenLifetime = 0;

// ==========================================
// WIFI
// ==========================================

bool connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(1000);

  WiFi.setAutoReconnect(true);
  WiFi.begin(ssid, password);

  Serial.print("Connecting to WiFi");

  int attempts = 0;

  while (WiFi.status() != WL_CONNECTED &&
         attempts < 40) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  Serial.println();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi connection failed.");
    return false;
  }

  Serial.println("WiFi connected!");

  Serial.print("Dashboard: http://");
  Serial.println(WiFi.localIP());

  return true;
}

// ==========================================
// CLOCK SYNCHRONIZATION
// ==========================================

bool clockReady() {
  return time(nullptr) > 1700000000;
}

void synchronizeClock() {
  Serial.println("Synchronizing clock...");

  configTime(0, 0,
             "pool.ntp.org",
             "time.google.com");

  int attempts = 0;

  while (!clockReady() && attempts < 30) {
    delay(500);
    attempts++;
  }

  if (clockReady()) {
    Serial.println("Clock synchronized!");
  } else {
    Serial.println("Clock sync pending.");
  }
}

// ==========================================
// SUPABASE AUTHENTICATION
// ==========================================

bool authenticate() {
  if (WiFi.status() != WL_CONNECTED ||
      !clockReady()) {
    return false;
  }

  accessToken = "";

  WiFiClientSecure client;
  client.setCACert(ROOT_CA);

  HTTPClient http;

  String url = String(SUPABASE_URL)
      + "/auth/v1/token?grant_type=password";

  if (!http.begin(client, url)) {
    return false;
  }

  http.setTimeout(10000);
  http.setConnectTimeout(5000);

  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");

  JsonDocument credentials;

  credentials["email"] = DEVICE_EMAIL;
  credentials["password"] = DEVICE_PASSWORD;

  String body;
  serializeJson(credentials, body);

  int status = http.POST(body);

  Serial.print("Authentication status: ");
  Serial.println(status);

  if (status == 200) {
    JsonDocument response;

    DeserializationError error =
        deserializeJson(response, http.getString());

    if (!error) {
      accessToken =
          response["access_token"].as<String>();

      unsigned long expiresIn =
          response["expires_in"] | 3600UL;

      tokenIssuedAt = millis();

      tokenLifetime =
          (expiresIn > 60
              ? expiresIn - 60
              : expiresIn / 2) * 1000UL;
    }
  } else if (status < 0) {
    Serial.println(HTTPClient::errorToString(status));
  }

  http.end();

  if (accessToken.length() > 0) {
    Serial.println("Supabase authenticated!");
    return true;
  }

  Serial.println("Authentication failed.");
  return false;
}

bool ensureAuthenticated() {
  if (accessToken.length() == 0 ||
      millis() - tokenIssuedAt >= tokenLifetime) {
    return authenticate();
  }

  return true;
}

// ==========================================
// SENSOR
// ==========================================

void readSensor() {
  uint16_t newCo2 = 0;
  float newTemp = 0;
  float newHumidity = 0;

  uint16_t error = sensor.readMeasurement(
      newCo2,
      newTemp,
      newHumidity
  );

  if (error != 0 || newCo2 == 0) {
    Serial.println("Sensor reading not ready.");
    return;
  }

  co2 = newCo2;
  temperature = newTemp;
  humidity = newHumidity;

  hasReading = true;
  lastValidReading = millis();

  Serial.print("CO2: ");
  Serial.print(co2);
  Serial.print(" ppm | Temperature: ");
  Serial.print(temperature, 1);
  Serial.print(" C | Humidity: ");
  Serial.print(humidity, 1);
  Serial.println("%");
}

// ==========================================
// CLOUD UPLOAD
// ==========================================

bool uploadMeasurement() {
  if (!hasReading ||
      millis() - lastValidReading > 15000 ||
      WiFi.status() != WL_CONNECTED ||
      !clockReady()) {
    return false;
  }

  if (!ensureAuthenticated()) {
    return false;
  }

  WiFiClientSecure client;
  client.setCACert(ROOT_CA);

  HTTPClient http;

  String url = String(SUPABASE_URL)
      + "/rest/v1/measurements";

  if (!http.begin(client, url)) {
    return false;
  }

  http.setTimeout(10000);
  http.setConnectTimeout(5000);

  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Authorization",
                 "Bearer " + accessToken);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Prefer", "return=minimal");

  JsonDocument measurement;

  measurement["device_id"] = DEVICE_ID;
  measurement["co2"] = co2;
  measurement["temperature"] = temperature;
  measurement["humidity"] = humidity;

  String body;
  serializeJson(measurement, body);

  int status = http.POST(body);

  Serial.print("Cloud upload status: ");
  Serial.println(status);

  if (status == 201) {
    lastSuccessfulUpload = millis();
    Serial.println("Measurement saved to Supabase!");
  } else {
    if (status == 401) {
      accessToken = "";
    }

    if (status < 0) {
      Serial.println(HTTPClient::errorToString(status));
    } else {
      Serial.println(http.getString());
    }
  }

  http.end();

  return status == 201;
}

// ==========================================
// AWAY MOTION MONITORING
// ==========================================

bool motionRequest(const char* path, const String* body, JsonDocument& response) {
  if (WiFi.status() != WL_CONNECTED || !clockReady() || !ensureAuthenticated()) {
    return false;
  }

  WiFiClientSecure client;
  client.setCACert(ROOT_CA);
  HTTPClient http;
  if (!http.begin(client, String(SUPABASE_URL) + path)) {
    return false;
  }
  http.setConnectTimeout(2000);
  http.setTimeout(2000);
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Authorization", "Bearer " + accessToken);
  if (body) {
    http.addHeader("Content-Type", "application/json");
  }

  int status = body ? http.POST(*body) : http.GET();
  bool ok = status == 200 && !deserializeJson(response, http.getString());
  if (status == 401) {
    accessToken = "";
  }
  http.end();
  return ok;
}

void refreshMotionMode(unsigned long now) {
  if (now - lastModePoll < MODE_POLL_MS) {
    return;
  }
  lastModePoll = now;

  JsonDocument response;
  modeKnown = motionRequest("/rest/v1/home_mode?id=eq.true&select=away",
                            nullptr, response) &&
              response[0]["away"].is<bool>();
  awayMode = modeKnown && response[0]["away"].as<bool>();
}

void updateMotion(unsigned long now) {
  if (!pirReady) {
    if (now - pirStartedAt < PIR_WARMUP_MS) {
      return;
    }
    pirReady = true;
  }

  if (WiFi.status() != WL_CONNECTED) {
    modeKnown = false;
    awayMode = false;
  } else {
    refreshMotionMode(now);
  }

  if (!awayMode) {
    pirSawClear = false;
    motionDetected = false;
    return;
  }

  if (digitalRead(PIR_PIN) == LOW) {
    pirSawClear = true;
    motionDetected = false;
    return;
  }
  if (!pirSawClear || motionDetected) {
    return;
  }

  motionDetected = true;
  JsonDocument event;
  event["p_device_id"] = DEVICE_ID;
  String body;
  serializeJson(event, body);

  JsonDocument response;
  if (!motionRequest("/rest/v1/rpc/record_motion", &body, response) ||
      !response.is<bool>()) {
    modeKnown = false;
    awayMode = false;
    motionDetected = false;
    pirSawClear = false;
    Serial.println("Motion upload could not be confirmed");
  } else if (response.as<bool>()) {
    Serial.println("Motion recorded");
  } else {
    modeKnown = false;
    awayMode = false;
    motionDetected = false;
    pirSawClear = false;
  }
}

void handleRoot() {
  String html = R"rawliteral(
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport"
        content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="5">
  <title>Room Monitor</title>

  <style>
    body {
      font-family: -apple-system, Arial, sans-serif;
      background: #f1f5f9;
      color: #172033;
      padding: 20px;
      max-width: 500px;
      margin: auto;
    }

    .card {
      background: white;
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 16px;
    }

    .label {
      color: #64748b;
      font-size: 16px;
    }

    .value {
      font-size: 38px;
      font-weight: bold;
      margin-top: 8px;
    }

    .status {
      font-size: 14px;
      margin-top: 10px;
    }

    .footer {
      color: #64748b;
      font-size: 13px;
    }
  </style>
</head>

<body>
  <h1>Room Monitor</h1>
  <p>Indoor environmental sensor</p>
)rawliteral";

  if (!hasReading) {
    html += "<p>Waiting for sensor readings...</p>";
  } else {

    String color = co2 < 800 ? "#16a34a" :
                   co2 < 1200 ? "#d97706" :
                   "#dc2626";

    String quality = co2 < 800 ? "Good" :
                     co2 < 1200 ? "Elevated" :
                     "High - consider ventilation";

    // Temperature

    html += "<div class='card'>";
    html += "<div class='label'>Temperature</div>";
    html += "<div class='value'>";
    html += String(temperature, 1);
    html += " &deg;C</div>";
    html += String(temperature * 1.8 + 32, 1);
    html += " &deg;F</div>";

    // CO2

    html += "<div class='card'>";
    html += "<div class='label'>CO2 Concentration</div>";
    html += "<div class='value' style='color:";
    html += color + "'>";
    html += String(co2);
    html += " ppm</div>";
    html += quality;
    html += "</div>";

    // Humidity

    html += "<div class='card'>";
    html += "<div class='label'>Humidity</div>";
    html += "<div class='value'>";
    html += String(humidity, 1);
    html += "%</div></div>";

    if (millis() - lastValidReading > 15000) {
      html += "<p>Warning: sensor readings are stale.</p>";
    }
  }

  html += "<div class='card'><div class='label'>Motion</div>";
  html += "<div class='status'>";
  if (!pirReady) {
    html += "PIR warming up";
  } else if (!modeKnown) {
    html += "Paused: checking Home/Away";
  } else if (!awayMode) {
    html += "Paused: Home mode";
  } else {
    html += motionDetected ? "Motion detected" : "No motion";
  }
  html += "</div></div>";

  // Cloud status

  html += "<div class='card'>";
  html += "<div class='label'>Cloud synchronization</div>";

  if (cloudConnected &&
      WiFi.status() == WL_CONNECTED &&
      millis() - lastSuccessfulUpload < 120000) {

    html += "<div class='status' style='color:#16a34a'>";
    html += "Supabase connected</div>";

    html += "<p>Last upload: ";
    html += String(
        (millis() - lastSuccessfulUpload) / 1000
    );
    html += " seconds ago</p>";

  } else {
    html += "<div class='status' style='color:#d97706'>";
    html += "Waiting for cloud synchronization</div>";
  }

  html += "</div>";

  html += "<p class='footer'>";
  html += "Sensor refresh: 5 seconds<br>";
  html += "Cloud upload: 60 seconds";
  html += "</p>";

  html += "</body></html>";

  server.send(200, "text/html", html);
}

// ==========================================
// SETUP
// ==========================================

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  pirStartedAt = millis();
  delay(2000);

  Serial.println();
  Serial.println("==============================");
  Serial.println("ROOM MONITOR - AWAY PIR V2");
  Serial.println("==============================");

  // Initialize sensor

  Wire.begin(21, 22);

  sensor.begin(Wire, 0x62);
  sensor.stopPeriodicMeasurement();

  delay(500);

  uint16_t sensorError =
      sensor.startPeriodicMeasurement();

  if (sensorError == 0) {
    Serial.println("SCD40 sensor started!");
  } else {
    Serial.println("Sensor initialization failed.");
  }

  // Connect WiFi

  if (connectWiFi()) {
    synchronizeClock();
  }

  // Start local web server

  server.on("/", handleRoot);
  server.begin();

  Serial.println("Local web server started!");

  lastReading = millis();
  lastUpload = millis();
}

// ==========================================
// MAIN LOOP
// ==========================================

void loop() {

  server.handleClient();

  unsigned long now = millis();
  updateMotion(now);

  // Reconnect WiFi if necessary

  if (WiFi.status() != WL_CONNECTED) {
    cloudConnected = false;

    if (now - lastReconnect >= RECONNECT_INTERVAL) {
      lastReconnect = now;

      Serial.println("Reconnecting WiFi...");
      WiFi.reconnect();
    }
  }

  // Ensure clock synchronization

  if (WiFi.status() == WL_CONNECTED &&
      !clockReady()) {

    static unsigned long lastClockAttempt = 0;

    if (now - lastClockAttempt >= 30000) {
      lastClockAttempt = now;

      configTime(0, 0,
                 "pool.ntp.org",
                 "time.google.com");
    }
  }

  // Read sensor every 5 seconds

  if (now - lastReading >= SENSOR_INTERVAL) {
    lastReading = now;
    readSensor();
  }

  // Upload to cloud every 60 seconds

  if (now - lastUpload >= UPLOAD_INTERVAL) {
    lastUpload = now;
    cloudConnected = uploadMeasurement();
  }

  delay(5);
}
