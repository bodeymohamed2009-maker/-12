#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include <Wire.h>
#include <time.h>

#define WIFI_SSID "doza"
#define WIFI_PASSWORD "27120101"

#define DEVICE_ID "device_001"
#define CHILD_ID "child_001"

#define LM35_PIN 2
#define BATTERY_PIN 10
#define PULSE_PIN 3

#define TEMP_THRESHOLD 38.0
#define HEART_RATE_HIGH 140
#define HEART_RATE_LOW 50

WebServer server(80);

unsigned long lastRead = 0;

int threshold = 550;
unsigned long lastBeatTime = 0;
int BPM = 0;

float lastTemp = 0;
float lastBattery = 0;
int lastBPM = 0;

bool highTempAlert = false;
bool abnormalHRAlert = false;

static void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Access-Control-Max-Age", "86400");
}

static void handleOptions() {
  sendCorsHeaders();
  server.send(204);
}

void connectWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
  }
}

float readTemperature() {
  int val = analogRead(LM35_PIN);
  float voltage = val * (5 / 4095.0);
  return voltage * 100.0;
}

float readBattery() {
  int val = analogRead(BATTERY_PIN);
  return (val / 4095.0) * 100.0;
}

int smoothSignal() {
  int sum = 0;
  for (int i = 0; i < 10; i++) {
    sum += analogRead(PULSE_PIN);
    delay(2);
  }
  return sum / 10;
}

int readHeartRate() {
  int signal = smoothSignal();
  unsigned long currentTime = millis();

  if (signal > threshold) {
    if (currentTime - lastBeatTime > 300) {
      unsigned long delta = currentTime - lastBeatTime;
      lastBeatTime = currentTime;
      BPM = 60000 / delta;
    }
  }
  return BPM;
}

void updateReadings() {
  lastTemp = readTemperature();
  lastBattery = readBattery();
  lastBPM = readHeartRate();

  highTempAlert = (lastTemp >= TEMP_THRESHOLD);
  abnormalHRAlert = (lastBPM > HEART_RATE_HIGH || lastBPM < HEART_RATE_LOW);
}

void handleData() {
  updateReadings();

  sendCorsHeaders();
  String json = "{";
  json += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  json += "\"child_id\":\"" + String(CHILD_ID) + "\",";
  json += "\"temperature\":" + String(lastTemp, 2) + ",";
  json += "\"battery\":" + String(lastBattery, 2) + ",";
  json += "\"heart_rate\":" + String(lastBPM) + ",";
  json += "\"timestamp\":" + String(time(nullptr));
  json += "}";

  server.send(200, "application/json", json);
}

void handleAlerts() {
  sendCorsHeaders();
  String json = "{";
  json += "\"high_temperature\":" + String(highTempAlert ? "true" : "false") + ",";
  json += "\"abnormal_heart_rate\":" + String(abnormalHRAlert ? "true" : "false");
  json += "}";

  server.send(200, "application/json", json);
}

void handleInfo() {
  sendCorsHeaders();
  String json = "{";
  json += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  json += "\"child_id\":\"" + String(CHILD_ID) + "\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"rssi\":" + String(WiFi.RSSI()) + ",";
  json += "\"timestamp\":" + String(time(nullptr));
  json += "}";
  server.send(200, "application/json", json);
}

void setup() {
  Serial.begin(115200);

  connectWiFi();

  if (MDNS.begin("esp32")) {
    Serial.println("mDNS started: http://esp32.local");
  }

  configTime(0, 0, "pool.ntp.org");

  pinMode(PULSE_PIN, INPUT);

  server.on("/data", HTTP_OPTIONS, handleOptions);
  server.on("/data", handleData);
  server.on("/alerts", HTTP_OPTIONS, handleOptions);
  server.on("/alerts", handleAlerts);
  server.on("/info", HTTP_OPTIONS, handleOptions);
  server.on("/info", handleInfo);

  server.onNotFound([]() {
    sendCorsHeaders();
    server.send(404, "application/json", "{\"error\":\"not_found\"}");
  });

  server.begin();
}

void loop() {
  server.handleClient();
}