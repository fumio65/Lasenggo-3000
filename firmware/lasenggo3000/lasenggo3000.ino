/*
  Lasenggo 3000 — ESP32 pour station firmware (Arduino IDE)

  The ESP32 is the "dumb" half of the system (doc/DECISIONS.md): it pours,
  senses the cup and reports what happened. Turn order lives in the app.

  Bluetooth contract (doc/ARCHITECTURE.md -> "BLE API"; app side in
  src/features/ble/protocol.js — keep all three in step):

    Service  16eecd18-b969-480d-a96d-670f5652d189, advertised as "Lasenggo3000"
    COMMAND  0d367ea4-a557-4f1d-893f-be7de1d401ea  (write, app -> ESP32)
             POUR:<ml>        pour <ml> millilitres (needs a cup if the scale is on)
             TARE             re-zero the scale (empty platform)
             STOP             stop a pour or a clean cycle right now
             CLEAN:<seconds>  run the pump to rinse the hose with water
    STATUS   7dd618a1-113a-45d0-bac6-d5cd88991276  (read + notify, ESP32 -> app)
             READY CUP_DETECTED NO_CUP POURING POURED STOPPED
             HAS_DRINK EMPTY CLEANING CLEANED

  Libraries (Arduino IDE -> Library Manager), only needed for parts you turn on:
    - "HX711 Arduino Library" by Bogdan Necula   (USE_SCALE)
    - "Adafruit NeoPixel" by Adafruit            (USE_LED_RING)
  Board: ESP32 Dev Module (esp32 by Espressif, core 2.x or 3.x).

  Serial monitor (115200 baud) accepts the same commands, plus bench helpers:
    RUN:<ms>     run the pump for <ms> (flow calibration, see firmware/README.md)
    RAW          print the current weight
    CAL:<grams>  after TARE, put a known weight on and send its grams -> prints SCALE_FACTOR
    INFO         print settings and state
*/

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// ===================== Settings: change these for your build =====================

// Parts that are wired up. Leave a part off until it is connected.
#define USE_SCALE     1   // load cell + HX711
#define USE_LED_RING  0   // WS2812B ring

// Pins (ESP32 DevKit "Dxx" labels = GPIO numbers)
const int RELAY_PIN    = 26;  // relay module IN
const int HX711_DT_PIN = 16;  // HX711 DT  (DOUT)
const int HX711_SCK_PIN = 4;  // HX711 SCK
const int LED_PIN      = 27;  // LED ring DIN
const int LED_COUNT    = 8;

// Most 1-channel relay modules switch ON when IN is pulled LOW. If the pump
// runs the moment the ESP32 boots and stops on POUR, flip this to false.
const bool RELAY_ACTIVE_LOW = true;

// Pump flow rate (firmware/README.md -> Calibrate the pump). Measured
// 2026-12-08 with water on the 385 12V diaphragm pump, hose already full:
// RUN:1000 -> 30 mL, RUN:2000 -> 60 mL, so 30 mL/s with no fixed overshoot
// (matches its rated 1.8 L/min). Re-measure if the hose, pump, battery or
// drink changes. Prime the hose first: air in it makes the first pour short.
// 2026-12-09: POUR 100 gave 113 mL, so raised to 30 x 113 / 100 = 33.9.
// 2026-12-10: hose shortened; POUR 90 gave ~80 mL, so 33.9 x 80 / 90 = 30.1.
// Then POUR 90 gave ~88 mL, so 30.1 x 88 / 90 = 29.4.
// Keep PUMP_ML_PER_SEC in src/features/pour/pourFeedback.js equal to this:
// the app ends its pour sound on it.
float ML_PER_SEC = 29.4f;

// Safety limits
const int  MAX_POUR_ML      = 250;
const unsigned long MAX_PUMP_MS = 180000UL;  // never run the pump longer than 3 min

// Scale settings (grams). Calibrate SCALE_FACTOR with the CAL command.
float SCALE_FACTOR = 420.0f;  // sign depends on how the load cell is mounted; mounted 2026-12-10, a cup reads positive with +. Replace with the CAL result.
const float CUP_MIN_G      = 5.0f;   // anything lighter counts as "no cup"
const float LIQUID_MIN_G   = 5.0f;   // a pour must add at least this much
const float EMPTY_TOL_G    = 4.0f;   // within this of the empty cup = emptied
const unsigned long STABLE_MS  = 400; // a reading must hold this long to count
const unsigned long SETTLE_MS  = 1200; // wait after the pump stops before weighing

// ===================== Bluetooth IDs (the contract — don't edit alone) =====================

#define DEVICE_NAME          "Lasenggo3000"
#define SERVICE_UUID         "16eecd18-b969-480d-a96d-670f5652d189"
#define COMMAND_CHAR_UUID    "0d367ea4-a557-4f1d-893f-be7de1d401ea"
#define STATUS_CHAR_UUID     "7dd618a1-113a-45d0-bac6-d5cd88991276"

// ==========================================================================================

#if USE_SCALE
#include <HX711.h>
HX711 scale;
#endif

#if USE_LED_RING
#include <Adafruit_NeoPixel.h>
Adafruit_NeoPixel ring(LED_COUNT, LED_PIN, NEO_GRB + NEO_KHZ800);
#endif

enum State { IDLE_EMPTY, IDLE_CUP, POURING, SETTLING, DRINK, CLEANING };
State state = IDLE_EMPTY;

BLECharacteristic *statusChar = nullptr;
bool bleConnected = false;
QueueHandle_t commandQueue;
const int CMD_LEN = 24;

unsigned long pumpStartMs = 0;
unsigned long pumpDurationMs = 0;
unsigned long settleStartMs = 0;
unsigned long noCupFlashUntil = 0;

// Scale readings
float weight = 0;          // smoothed grams
bool weightValid = false;
float preWeight = 0;       // weight right before the pour
float emptyCupWeight = 0;  // cup weight before the drink went in
bool lastPresent = false;
unsigned long presentSinceMs = 0;
bool cupPresentStable = false;

// ---------------------------------------------------------------- pump

void pumpOn()  { digitalWrite(RELAY_PIN, RELAY_ACTIVE_LOW ? LOW : HIGH); }
void pumpOff() { digitalWrite(RELAY_PIN, RELAY_ACTIVE_LOW ? HIGH : LOW); }

void startPump(unsigned long ms) {
  pumpDurationMs = min(ms, MAX_PUMP_MS);
  pumpStartMs = millis();
  pumpOn();
}

// ---------------------------------------------------------------- status

void sendStatus(const char *status) {
  Serial.print("STATUS ");
  Serial.println(status);
  if (!statusChar) return;
  statusChar->setValue((uint8_t *)status, strlen(status));
  if (bleConnected) statusChar->notify();
}

void sendIdleStatus() {
  sendStatus(state == IDLE_CUP ? "CUP_DETECTED" : "READY");
}

// ---------------------------------------------------------------- scale

State idleState() {
#if USE_SCALE
  return cupPresentStable ? IDLE_CUP : IDLE_EMPTY;
#else
  return IDLE_EMPTY;
#endif
}

bool cupPresent() {
#if USE_SCALE
  return cupPresentStable;
#else
  return true;  // no scale: trust the user to put a cup down
#endif
}

void updateScale() {
#if USE_SCALE
  if (!scale.is_ready()) return;
  float g = scale.get_units(1);
  if (!weightValid) { weight = g; weightValid = true; }
  else weight = weight * 0.7f + g * 0.3f;  // moving average

  bool present = weight > CUP_MIN_G;
  if (present != lastPresent) { lastPresent = present; presentSinceMs = millis(); }
  if (millis() - presentSinceMs >= STABLE_MS) cupPresentStable = present;
#endif
}

void updateCupState() {
#if USE_SCALE
  switch (state) {
    case IDLE_EMPTY:
      if (cupPresentStable) { state = IDLE_CUP; sendStatus("CUP_DETECTED"); }
      break;
    case IDLE_CUP:
      if (!cupPresentStable) { state = IDLE_EMPTY; sendStatus("READY"); }
      break;
    case DRINK:
      // Cup lifted = someone is drinking: nothing to report until it's
      // back on the platform at (about) its empty weight.
      if (cupPresentStable && weight <= emptyCupWeight + EMPTY_TOL_G) {
        sendStatus("EMPTY");
        state = IDLE_CUP;
      }
      break;
    default:
      break;
  }
#endif
}

// ---------------------------------------------------------------- LED ring

void updateLeds() {
#if USE_LED_RING
  unsigned long now = millis();
  ring.clear();
  if (now < noCupFlashUntil) {
    if ((now / 150) % 2 == 0) for (int i = 0; i < LED_COUNT; i++) ring.setPixelColor(i, ring.Color(180, 0, 0));
  } else if (state == POURING) {
    int head = (now / 90) % LED_COUNT;
    for (int i = 0; i < 3; i++) ring.setPixelColor((head + LED_COUNT - i) % LED_COUNT, ring.Color(233 / (i + 1), 138 / (i + 1), 46 / (i + 1)));
  } else if (state == CLEANING) {
    int head = (now / 90) % LED_COUNT;
    for (int i = 0; i < 3; i++) ring.setPixelColor((head + LED_COUNT - i) % LED_COUNT, ring.Color(0, 90 / (i + 1), 200 / (i + 1)));
  } else if (state == DRINK && cupPresent()) {
    for (int i = 0; i < LED_COUNT; i++) ring.setPixelColor(i, ring.Color(233, 138, 46));
  }
  ring.show();
#endif
}

// ---------------------------------------------------------------- commands

bool busy() { return state == POURING || state == SETTLING || state == CLEANING; }

void finishPour(bool stoppedEarly) {
  pumpOff();
  if (stoppedEarly) {
    sendStatus("STOPPED");
    state = idleState();
    sendIdleStatus();
    return;
  }
  // Tell the app right away, so its pour sound stops with the pump. The
  // weigh-in below only adds HAS_DRINK afterwards.
  sendStatus("POURED");
#if USE_SCALE
  state = SETTLING;          // weigh the cup once the drip settles
  settleStartMs = millis();
#else
  state = IDLE_EMPTY;
  sendIdleStatus();
#endif
}

void handleCommand(String cmd) {
  cmd.trim();
  cmd.toUpperCase();
  if (cmd.length() == 0) return;
  Serial.print("CMD ");
  Serial.println(cmd);

  if (cmd.startsWith("POUR")) {
    // POURED goes out before the weigh-in, so the app may send the next
    // pour while it's still settling: skip the weigh-in instead of ignoring it.
    if (state == SETTLING) state = idleState();
    if (busy()) { Serial.println("  ignored: busy"); return; }
    int ml = cmd.indexOf(':') > 0 ? cmd.substring(cmd.indexOf(':') + 1).toInt() : 30;
    if (ml <= 0) { Serial.println("  ignored: bad amount"); return; }
    ml = min(ml, MAX_POUR_ML);
    if (!cupPresent()) {
      noCupFlashUntil = millis() + 900;
      sendStatus("NO_CUP");
      sendIdleStatus();
      return;
    }
    preWeight = weight;
    state = POURING;
    sendStatus("POURING");
    startPump((unsigned long)(ml / ML_PER_SEC * 1000.0f));
    Serial.printf("  pumping %d mL for %lu ms\n", ml, pumpDurationMs);

  } else if (cmd == "STOP") {
    if (state == POURING) finishPour(true);
    else if (state == CLEANING) { pumpOff(); state = idleState(); sendStatus("CLEANED"); sendIdleStatus(); }

  } else if (cmd.startsWith("CLEAN")) {
    if (state == SETTLING) state = idleState();  // same as POUR above
    if (busy()) { Serial.println("  ignored: busy"); return; }
    int secs = cmd.indexOf(':') > 0 ? cmd.substring(cmd.indexOf(':') + 1).toInt() : 30;
    secs = constrain(secs, 1, 120);
    state = CLEANING;
    sendStatus("CLEANING");
    startPump((unsigned long)secs * 1000UL);

  } else if (cmd == "TARE") {
    if (busy()) { Serial.println("  ignored: busy"); return; }
#if USE_SCALE
    scale.tare(10);
    weight = 0;
    Serial.println("  scale zeroed");
#endif
    sendIdleStatus();

  // ---- serial-only bench helpers (harmless over Bluetooth too)
  } else if (cmd.startsWith("RUN:")) {
    if (busy()) return;
    unsigned long ms = cmd.substring(4).toInt();
    Serial.printf("  pump on for %lu ms — measure the mL that comes out\n", ms);
    state = CLEANING;
    startPump(ms);
  } else if (cmd == "RAW") {
    Serial.printf("  weight %.1f g (cup %s)\n", weight, cupPresent() ? "present" : "absent");
  } else if (cmd.startsWith("CAL:")) {
#if USE_SCALE
    float grams = cmd.substring(4).toFloat();
    if (grams > 0) {
      scale.set_scale(1.0f);
      float raw = scale.get_units(15);
      SCALE_FACTOR = raw / grams;
      scale.set_scale(SCALE_FACTOR);
      Serial.printf("  SCALE_FACTOR = %.2f  <- put this in the sketch\n", SCALE_FACTOR);
    }
#else
    Serial.println("  scale is off (USE_SCALE 0)");
#endif
  } else if (cmd == "INFO") {
    Serial.printf("  scale %s, LED ring %s, relay GPIO %d (%s), %.2f mL/s, state %d, BLE %s\n",
                  USE_SCALE ? "on" : "off", USE_LED_RING ? "on" : "off", RELAY_PIN,
                  RELAY_ACTIVE_LOW ? "active LOW" : "active HIGH", ML_PER_SEC, state,
                  bleConnected ? "connected" : "advertising");
  } else {
    Serial.println("  unknown command");
  }
}

void updatePump() {
  if (state == POURING) {
#if USE_SCALE
    if (!cupPresentStable) { Serial.println("  cup removed mid-pour"); finishPour(true); return; }
#endif
    if (millis() - pumpStartMs >= pumpDurationMs) finishPour(false);
  } else if (state == CLEANING) {
    if (millis() - pumpStartMs >= pumpDurationMs) {
      pumpOff();
      state = idleState();
      sendStatus("CLEANED");
      sendIdleStatus();
    }
  } else if (state == SETTLING) {
#if USE_SCALE
    if (millis() - settleStartMs >= SETTLE_MS) {
      if (weight - preWeight >= LIQUID_MIN_G) {
        emptyCupWeight = preWeight;
        state = DRINK;
        sendStatus("HAS_DRINK");
      } else {
        // Pump ran but the cup barely got heavier: the bottle may be empty.
        Serial.println("  pour added almost nothing — check the bottle/hose");
        state = idleState();
        sendIdleStatus();
      }
    }
#endif
  }
}

// ---------------------------------------------------------------- BLE

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *) override {
    bleConnected = true;
    Serial.println("BLE connected");
  }
  void onDisconnect(BLEServer *) override {
    bleConnected = false;
    Serial.println("BLE disconnected — advertising again");
    // Safety: never leave the pump running without the app.
    char stop[CMD_LEN] = "STOP";
    xQueueSend(commandQueue, stop, 0);
    BLEDevice::startAdvertising();
  }
};

class CommandCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    auto value = c->getValue();
    char buf[CMD_LEN] = {0};
    strncpy(buf, value.c_str(), CMD_LEN - 1);
    xQueueSend(commandQueue, buf, 0);  // handled in loop(), not in the BLE task
  }
};

void setupBle() {
  BLEDevice::init(DEVICE_NAME);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());

  BLEService *service = server->createService(SERVICE_UUID);
  BLECharacteristic *commandChar = service->createCharacteristic(
      COMMAND_CHAR_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  commandChar->setCallbacks(new CommandCallbacks());

  statusChar = service->createCharacteristic(
      STATUS_CHAR_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  statusChar->addDescriptor(new BLE2902());
  statusChar->setValue((uint8_t *)"READY", 5);
  service->start();

  // Name in the advert (the app searches by name), service ID in the scan
  // response — both together don't fit in one 31-byte advert.
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  BLEAdvertisementData advData;
  advData.setFlags(0x06);
  advData.setName(DEVICE_NAME);
  BLEAdvertisementData scanData;
  scanData.setCompleteServices(BLEUUID(SERVICE_UUID));
  adv->setAdvertisementData(advData);
  adv->setScanResponseData(scanData);
  BLEDevice::startAdvertising();
  Serial.println("Advertising as " DEVICE_NAME);
}

// ---------------------------------------------------------------- main

void setup() {
  // Relay off before anything else, so the pump never twitches on boot.
  pinMode(RELAY_PIN, OUTPUT);
  pumpOff();

  Serial.begin(115200);
  delay(200);
  Serial.println("\nLasenggo 3000 firmware");

  commandQueue = xQueueCreate(6, CMD_LEN);

#if USE_SCALE
  scale.begin(HX711_DT_PIN, HX711_SCK_PIN);
  scale.set_scale(SCALE_FACTOR);
  scale.tare(10);  // platform must be empty at power-on
  Serial.println("Scale zeroed (keep the platform empty while booting)");
#endif

#if USE_LED_RING
  ring.begin();
  ring.setBrightness(60);
  ring.show();
#endif

  setupBle();
  sendIdleStatus();
}

void loop() {
  char buf[CMD_LEN];
  while (xQueueReceive(commandQueue, buf, 0) == pdTRUE) handleCommand(String(buf));

  static String serialLine;
  while (Serial.available()) {
    char ch = Serial.read();
    if (ch == '\n' || ch == '\r') { handleCommand(serialLine); serialLine = ""; }
    else if (serialLine.length() < CMD_LEN) serialLine += ch;
  }

  updateScale();
  updatePump();
  updateCupState();
  updateLeds();
  delay(10);
}
