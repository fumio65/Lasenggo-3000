# Lasenggo 3000 firmware (ESP32)

One Arduino sketch: `lasenggo3000/lasenggo3000.ino`. It pours, senses the cup
and reports over Bluetooth. Turn order and everything else lives in the app.
The Bluetooth commands and statuses are the contract in
`doc/ARCHITECTURE.md` → "BLE API"; the app's copy is
`src/features/ble/protocol.js`. Change all three together.

## Flash it (Arduino IDE)

1. **Board support:** File → Preferences → Additional boards manager URLs, add
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`.
   Then Tools → Board → Boards Manager → install **esp32 by Espressif**.
2. **Board:** Tools → Board → ESP32 Arduino → **ESP32 Dev Module**. Pick the
   COM port that appears when the USB cable is plugged in.
3. **Libraries** (Sketch → Include Library → Manage Libraries), only for the
   parts you turn on:
   - `HX711 Arduino Library` by Bogdan Necula (load cell, `USE_SCALE 1`)
   - `Adafruit NeoPixel` by Adafruit (LED ring, `USE_LED_RING 1`)
4. Open `lasenggo3000/lasenggo3000.ino`, click **Upload**. If it hangs on
   "Connecting…", hold the board's **BOOT** button until the upload starts.
5. Tools → Serial Monitor, **115200** baud, line ending "Newline". You should
   see `Advertising as Lasenggo3000`.

## Wiring

| From | To (ESP32 DevKit) | Notes |
|---|---|---|
| Relay `IN` | `D26` | `RELAY_PIN` |
| Relay `VCC` | `VIN` (5V from USB) | not 3V3: the relay coil needs 5V |
| Relay `GND` | `GND` | |
| Pump `+` | Relay `NO`, with 12V `+` on relay `COM` | use **NO**, so the pump is off whenever the relay is off |
| Pump `−` | 12V `−` | |
| HX711 `VCC` | `3V3` | `USE_SCALE 1` once wired |
| HX711 `GND` | `GND` | |
| HX711 `DT` | `D16` (RX2) | `HX711_DT_PIN` |
| HX711 `SCK` | `D4` | `HX711_SCK_PIN` |
| Load cell red / black / white / green | HX711 `E+` / `E−` / `A−` / `A+` | already done |
| LED ring `DIN` | `D27` | `USE_LED_RING 1` once wired |
| LED ring `5V` / `GND` | `VIN` / `GND` | |

The 12V battery only feeds the pump through the relay. Its `−` and the
ESP32's `GND` don't need to be joined for a relay module (the relay contacts
are isolated). They **do** if you ever swap the relay for a MOSFET.

Different pins? Change the numbers in the Settings block at the top of the
sketch. Avoid GPIO 6–11 (flash), and GPIO 34–39 for outputs (input only).

## First test (relay + pump only)

1. Flash with `USE_SCALE 0` and `USE_LED_RING 0` (the defaults).
2. **Pump stays off at boot?** If it runs right away, set
   `RELAY_ACTIVE_LOW = false` and flash again.
3. In the Serial Monitor type `POUR:30`. The relay clicks, the pump runs about
   1 s at the starting flow rate, and you see `STATUS POURING` then
   `STATUS POURED`. `STOP` ends it early (`STATUS STOPPED`).
4. In the app (Android build, or Chrome on a laptop with Bluetooth), tap the
   big Connect circle. A pour from the session screen does the same thing.

Without the scale, the ESP32 can't see the cup, so it always pours. The app
still waits for `POURED` before logging the drink.

## Calibrate the pump (do this before trusting the amounts)

1. Put the hose in water and the nozzle over a measuring cup.
2. Serial Monitor: `RUN:3000` (pump on for 3 s; the 385 diaphragm pump moves
   up to ~30 mL/s, so use a cup that holds at least 150 mL).
3. Measure the mL that came out. `ML_PER_SEC` = that number ÷ 3.
   Example: 75 mL in 3 s → `ML_PER_SEC = 25.0f`.
4. Change it in the sketch, flash again, check with `POUR:30`. A pour this
   short lasts about a second, so the motor's spin-up matters: if small pours
   come out short but big ones are right, tell Claude — a start-up offset
   fixes that.
   Thicker drinks (syrupy liquor) flow slower than water; calibrate with
   what you'll actually pour.

## Turn on the scale (load cell + HX711)

1. Wire it as in the table, set `#define USE_SCALE 1`, flash with the
   platform **empty** (it zeroes itself on boot).
2. `RAW` prints the weight. Put an object with a known weight on it
   (a ₱5 coin is 7.4 g; a full 355 mL can, or something weighed on a kitchen
   scale, is better), then send `CAL:<grams>`, for example `CAL:100`.
3. Copy the printed `SCALE_FACTOR` into the sketch and flash again.
4. Now: no cup → `NO_CUP` (pour refused). Cup placed → `CUP_DETECTED`.
   After a pour → `POURED` then `HAS_DRINK`. Cup lifted, drunk and put back
   at its empty weight → `EMPTY`. Lifting the cup mid-pour stops the pump
   (`STOPPED`).

`CUP_MIN_G`, `LIQUID_MIN_G` and `EMPTY_TOL_G` are starting guesses; adjust
them after trying your real cups.

## Turn on the LED ring

Wire it, set `#define USE_LED_RING 1`, flash. Orange spin while pouring,
solid orange while there's a drink in the cup, blue spin while cleaning,
red blink on `NO_CUP`, off otherwise.

## Safety built in

- The relay is set to off before anything else at boot.
- The pump never runs longer than 3 minutes (`MAX_PUMP_MS`), and one pour is
  capped at 250 mL (`MAX_POUR_ML`).
- If Bluetooth disconnects mid-pour or mid-clean, the pump stops.
