# CONTEXT.md — Lasenggo 3000

## Project-Specific Terminology
| Term | Meaning |
|---|---|
| **Tagayan** | The Filipino group-drinking ritual this project automates — one shared glass passed around a circle, refilled each round |
| **Tagay** | A single round/shot in the tagayan sequence |
| **Lasenggo 3000** | Project/product name (the physical device + app system) — also the BLE advertised device name (`Lasenggo3000`, no space) |
| **Pulutan** | Food/snacks shared during drinking — not modeled in this system, mentioned for cultural context only |
| **Pour** | App action: sends a BLE command to physically dispense a drink via the pump |
| **Pass** | App action: skips a person's turn, local-only, no hardware/BLE interaction |
| **Station** | One physical pump + load cell + LED unit (MVP = single station; see scalability roadmap for multi-station) |

## Important Conventions
- **Naming**: BLE commands and statuses are UPPERCASE_SNAKE_CASE (`POUR`, `NO_CUP`,
  `HAS_DRINK`) — do not introduce new casing styles for new commands.
- **File/folder structure**: app code follows feature-based architecture (see
  `ARCHITECTURE.md` → Feature-Based Architecture) — don't add a generic `utils/` dumping
  ground; put logic in its owning feature folder.
- **Branches**: one branch per task, named `area/short-description` (e.g.
  `fw/cup-state-machine`, `app/ble-connect`) — matches the task list in `TASKS.md`.
- **Data model changes**: any change to the `sessions` / `participants` / `events`
  schema must update local SQLite schema, the Supabase migration, and
  `ARCHITECTURE.md` together — these three must never drift out of sync.
- **BLE contract changes**: any new/changed COMMAND or STATUS value must be updated in
  `ARCHITECTURE.md`'s BLE API table in the same PR that changes firmware or app BLE code.

## External Resources
- Capacitor BLE plugin: `@capacitor-community/bluetooth-le` (check npm/GitHub for current docs)
- Capacitor SQLite plugin: `@capacitor-community/sqlite`
- Supabase docs: supabase.com/docs (anonymous auth, Postgres, client libraries)
- ESP32 BLE reference: espressif.com (Arduino-ESP32 BLE library docs; the firmware
  uses the Arduino framework)

## Current Project Status / Phase
- **Phase** (as of 2026-12-09): app built, firmware and hardware in bring-up
- App: the full session flow, history, People/Drinks profiles, theming, offline SQLite
  with Supabase sync, and the Bluetooth link to the ESP32 (real Pour, Stop, Clean pump,
  reconnect) are built. Many recent features wait on the user's own test before being
  checked off in `TASKS.md`
- Firmware: one Arduino sketch (`firmware/lasenggo3000/`) handles `POUR:<ml>`, `STOP`,
  `TARE`, `CLEAN:<s>` and the status notifications; scale and LED ring code is switched
  off (`USE_SCALE` / `USE_LED_RING`) until those parts are wired
- Hardware: relay + 385 diaphragm pump wired and calibrated (30 mL/s); load cell wired
  to the HX711 but not yet to the ESP32; LED ring, cup platform and load-cell
  calibration not started
- Project name finalized: **Lasenggo 3000**

## Known Issues / Blockers
- **Firmware framework**: decided 2026-12-08 — Arduino framework, flashed from the
  Arduino IDE (`firmware/README.md`); see `DECISIONS.md`
- **Pump flow is calibrated** with water (`ML_PER_SEC = 30`); re-check with real liquor.
  The hose drains back when idle, so the first pour after a pause comes up short unless
  it's primed (a check valve on the intake would fix this)
- **Cup threshold constants are estimates** until the load cell is wired and calibrated;
  without the scale the ESP32 can't see the cup and always pours
- **Pump isn't food-grade**: the 385 diaphragm pump breaks the PRD's food-safety
  constraint (see `DECISIONS.md`, "Pump swapped")
- **Android-only for now** — iOS is explicitly out of scope for MVP; don't accept
  iOS-related bug reports/requests without a scope discussion first
