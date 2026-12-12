# ARCHITECTURE.md — Lasenggo 3000

## System Diagram
```mermaid
flowchart LR
    subgraph Phone["Android App (React + Tailwind, Capacitor APK)"]
        UI[Turn Manager UI<br/>Pour / Pass buttons]
        BLE_C[BLE Client<br/>bluetooth-le plugin]
        DB[(Local SQLite<br/>source of truth)]
        UI --> BLE_C
        UI --> DB
    end

    subgraph ESP32["Lasenggo3000 (ESP32, BLE Peripheral)"]
        BLE_P[BLE GATT Service<br/>COMMAND / STATUS]
        FSM[Cup State Machine<br/>NO_CUP / CUP_DETECTED / HAS_DRINK / EMPTY]
        PUMP[385 Diaphragm Pump<br/>via relay]
        LOADCELL[Load Cell + HX711]
        LED[WS2812B LED Ring]
        BLE_P --> FSM
        FSM --> PUMP
        LOADCELL --> FSM
        FSM --> LED
    end

    subgraph Cloud["Supabase (online-optional)"]
        AUTH[Anonymous Auth]
        PG[(Postgres:<br/>sessions / participants / events)]
    end

    BLE_C <-->|BLE: COMMAND write /<br/>STATUS notify| BLE_P
    DB -->|sync when online| PG
    DB -.->|anonymous device id| AUTH
```

## Tech Stack Decisions

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Tailwind | Team familiarity; fast UI iteration |
| Native wrapper | Capacitor → Android APK | Avoids Web Bluetooth's unreliability/iOS lockout; ships as installable app |
| Bluetooth | `@capacitor-community/bluetooth-le` (native BLE) | No internet dependency (rural/outdoor use case); more reliable than browser Web Bluetooth |
| Local storage | SQLite (`@capacitor-community/sqlite`) | Offline-first source of truth; schema maps directly to Supabase/Postgres, so sync is a straight row copy, not a transform |
| Cloud sync | Supabase (Postgres + anonymous auth) | Online-optional; zero-login UX fits casual party use; Postgres gives real querying for future stats |
| Firmware target | ESP32 | Built-in BLE, enough GPIO/ADC for pump + load cell + LED, no separate Arduino needed |

## Key Design Patterns
- **Hardware stays "dumb"**: turn order and participant logic live entirely in the app.
  The ESP32 only executes `POUR`/`TARE`/`STOP` and reports sensor state — it has no
  concept of "whose turn it is." Keeps firmware simple and keeps all business logic in
  one place (the app) for easier iteration.
- **Delta-based sensing, not fixed thresholds**: cup presence/liquid detection compares
  weight *before* vs *after* a pour rather than relying on fixed absolute weight bands.
  This makes the system agnostic to whatever cup/glass shape someone brings to the
  circle — a core requirement given how tagayan is actually used.
- **Offline-first, sync-second**: every write goes to local SQLite first and always
  succeeds. Supabase sync is a best-effort background process; the app's core loop
  (list → pour/pass → confirm) never blocks on network state.
- **Event log, not aggregate-only**: the data model stores individual pour/pass events,
  not just summary counts. Summaries are derived via query; the reverse is impossible.
  This keeps the door open for future stats features without a schema migration.

## Data Models / Schema

```sql
-- One row per tagayan session (a "party"/gathering)
sessions (
  id uuid primary key,
  device_id text,            -- anonymous auth user id
  name text,                 -- optional custom title (app/session-naming);
                              -- null falls back to showing started_at in the UI
  started_at timestamptz,
  ended_at timestamptz,
  mode text,                 -- 'manual' (logged by hand) | 'hardware' (ran with
                              -- the Lasenggo 3000 device); default 'manual'
  synced_at timestamptz      -- null until successfully pushed to Supabase
)

-- One row per participant per session
participants (
  id uuid primary key,
  session_id uuid references sessions(id),
  name text,
  person_id uuid references people(id)  -- nullable; links forward to a roster
                                          -- entry (app/people-roster). This row
                                          -- keeps its own independent `name` copy
                                          -- regardless, so an old session never
                                          -- changes if a roster name is renamed
                                          -- or the roster entry is deleted later.
  seat integer               -- place in the turn order, 0 = first
                              -- (app/reorder-mid-session). Set at Start
                              -- session and on every Manage participants
                              -- reorder; null on older rows, which keep
                              -- insertion order (rowid).
)

-- A recurring "who comes to tagayan" roster, separate from any one session's
-- participants rows. Powers name-autocomplete at session start and is the
-- forward-looking anchor for a future cross-session leaderboard (Tagay
-- King/Queen, part B — see TASKS.md backlog). Entries are created implicitly
-- the first time a name is typed at session start (findOrCreatePerson,
-- case-insensitive match) — there's no separate "add to roster" control.
people (
  id uuid primary key,
  name text,
  created_at timestamptz,
  last_used_at timestamptz,  -- bumped on every reuse; drives
                              -- most-recently-used ordering in the
                              -- autocomplete list
  hidden_at timestamptz       -- app/hide-person: when the person was hidden
                              -- from People and name suggestions; null =
                              -- visible. Nothing is deleted: History leaves
                              -- them out of past sessions' lists and logs
                              -- (5 taps on the title shows them), drink
                              -- totals still count their pours. Typing their
                              -- name at session start unhides them.
)

-- One row per pour/pass/pause/resume event
events (
  id uuid primary key,
  session_id uuid references sessions(id),
  participant_id uuid references participants(id),
  type text,                 -- 'POUR' | 'PASS' | 'PAUSE' | 'RESUME' | 'TIMEOUT'
                               -- (TIMEOUT: turn timer ran out; note = '30s')
  volume text,                -- 'light' | 'standard' | 'heavy', POUR only, else null
                               -- ('custom' allowed for rows logged while a
                               -- Custom portion existed during app/custom-portions)
  ml integer,                 -- POUR only: exact mL poured, from the glass's
                               -- own portion size (app/custom-portions); null on
                               -- older rows, read as 15/30/50 by volume
  note text,                  -- pause reason (Drunk/Went home/Run away/Emergency/
                               -- Other), PAUSE only, else null
  outcome text,               -- POUR only: 'finished' | 'partial' | 'tapon';
                               -- null = never recorded (app/drink-outcome)
  left_ml integer,            -- POUR only: estimated mL left in the cup
                               -- (0 finished, whole pour for tapon)
  pour_kind text,             -- POUR (PASS for 'welcome'): 'salo' (drank someone else's turn
                               -- for them) | 'extra' (extra shot while someone
                               -- else's turn waited) | 'welcome' (handed to
                               -- someone who just arrived); null = own turn
                               -- (app/stand-in-drink, app/welcome-drink)
  for_participant_id uuid references participants(id),
                               -- whose turn it was, for salo/extra; else null
                               -- (null for welcome)
  timestamp timestamptz
)

-- app/saved-drinks: remembered drinks for tap-to-fill (the drinks
-- counterpart of `people`); one row per name + bottle size. Filled
-- automatically whenever a drink is logged. Not referenced by `drinks`:
-- editing a saved drink never changes past sessions.
saved_drinks (
  id uuid primary key,
  device_id uuid,            -- RLS: device_id = auth.uid()
  name text,
  volume_ml integer,
  created_at timestamptz,
  last_used_at timestamptz   -- sort order: most recently used first
)
```
Local SQLite mirrors this exactly, plus a `synced boolean` flag per row used by the sync
job to find unsynced records. `volume`, `note`, and `participants.person_id` were all
added after their tables' initial creation via idempotent `ALTER TABLE ... ADD COLUMN`
migrations in `db.js` (`migrateAddEventVolume`, `migrateAddEventNote`,
`migrateAddParticipantPersonId`), same pattern as `sessions.name`. Each migration checks
`PRAGMA table_info` first and only runs the `ALTER TABLE` if the column is actually
missing, rather than firing it unconditionally and swallowing a "duplicate column"
error — the swallow-based version worked, but on web (`jeep-sqlite`) the swallowed
rejection still surfaced as a confusing "Uncaught (in promise)" console error on every
dev-mode remount. `people` syncs to Supabase too (`backend/supabase-resume-catchup`),
device-scoped the same way `sessions` is (a `device_id` column + an
`device_id = auth.uid()` RLS policy, since a person isn't tied to one session the
way participants/events are) rather than through the EXISTS-subquery pattern
`participants`/`events` use. Supabase's `events.type` CHECK constraint, and
`events.volume`/`events.note`, both lagged behind local SQLite for a while — added
locally for `app/pause-reason-tag`/the pour-volume breakdown while the Supabase
project was paused, and only caught up once it was resumed. See TASKS.md for the
full catch-up notes if a future schema change needs this history.

**Reset all data (app/reset-all-data):** wipes every local table and
deletes this device's Supabase rows created before the reset (children
first: events, drinks, participants, sessions, then people,
saved_drinks). If that online delete can't complete, the localStorage
key `lasenggo.remoteResetPending` (`{ resetAt }`) stays set and
`pullSessions` retries it before pulling, pulling nothing until it
succeeds (see `src/features/sync/remoteReset.js`).

## BLE API (App ↔ ESP32)

Custom GATT service, advertised as `"Lasenggo3000"` (name in the advert, service UUID
in the scan response). Commands and statuses are plain UTF-8 text.

| | UUID |
|---|---|
| Service | `16eecd18-b969-480d-a96d-670f5652d189` |
| COMMAND characteristic (write / write without response) | `0d367ea4-a557-4f1d-893f-be7de1d401ea` |
| STATUS characteristic (read + notify) | `7dd618a1-113a-45d0-bac6-d5cd88991276` |

Copies of this contract live in `src/features/ble/protocol.js` (app) and at the top of
`firmware/lasenggo3000/lasenggo3000.ino` (firmware).

**COMMAND characteristic (Write, App → ESP32):**
| Command | Meaning |
|---|---|
| `POUR:<ml>` | Pour `<ml>` millilitres (whole number, 1–250) for the current person. The app sends the exact mL of the selected portion (`events.ml`); the firmware turns it into pump time with its calibrated `ML_PER_SEC`. Refused with `NO_CUP` when the scale is fitted and no cup is on it; with no scale fitted it always pours |
| `TARE` | Re-zero the load cell |
| `STOP` | Emergency stop pump mid-pour, or end a `CLEAN` cycle early |
| `CLEAN:<seconds>` | Run the pump continuously for `<seconds>` to rinse the pump and hose with water (app/clean-pump; the app offers 10 or 20 since the switch to the faster diaphragm pump). Ignores pour volume and cup-state rules: the user has put the intake in water and a container under the nozzle |

**STATUS characteristic (Notify, ESP32 → App):**
| Status | Meaning |
|---|---|
| `READY` | Idle, no cup |
| `CUP_DETECTED` | Cup placed, empty |
| `NO_CUP` | Pour attempted, no cup — rejected |
| `POURING` | Pump active |
| `POURED` | Pour completed — the app logs the POUR only on this |
| `STOPPED` | Pour stopped early (`STOP`, the cup lifted mid-pour, or Bluetooth dropped) — the app logs nothing |
| `HAS_DRINK` | Liquid confirmed (LED on) |
| `EMPTY` | Cup emptied/removed (LED off) |
| `CLEANING` | Clean cycle running (pump on) |
| `CLEANED` | Clean cycle finished or stopped |

Any change to this command/status vocabulary must be reflected here and in firmware +
app code in the same PR — this table is the contract between the two codebases.

**Drink outcome (app/drink-outcome):** after `POURED`, the app holds the turn on the
drinker until the pour's outcome is recorded. Today that's a manual tap (Finished /
Left some / Tapon). With hardware, `HAS_DRINK` → cup lifted → cup returned at roughly
its pre-pour weight can record `finished` automatically, and a heavier return weight
can record `partial` with `left_ml` from the weight difference. The scale cannot tell
drinking apart from pouring the drink out, so `finished` means "the cup came back
empty", not proof it was drunk. No new COMMAND/STATUS values are needed for this.

## Feature-Based Architecture (app folder structure)
Scaffolded and live as of `app/project-scaffold` (2026-10-05) — React + Tailwind v4 +
Capacitor project with this structure in place under `src/`, confirmed running via
`npm run dev`:
```
src/
  features/
    session/        # participant list, turn manager, session lifecycle
    pour/            # pour volume setting, pour/pass actions, BLE command dispatch
    ble/             # BLE connection, scan, characteristic read/write/subscribe
    storage/         # SQLite schema, local read/write, sync queue
    sync/            # Supabase client, anonymous auth, push/pull sync job
    history/         # past-session browsing (list/detail), added in app/history-list —
                      # not in the original proposal, reads via storage/sessionQueries.js
  shared/
    components/      # shared UI (buttons, status indicators)
    hooks/
    types/
```
Each feature folder owns its own state/logic; cross-feature calls go through a small
explicit interface rather than reaching into another feature's internals. Scaffolded and
live as of `app/project-scaffold`; most folders now have real code (see `TASKS.md` for
per-task status) — `ble/` and `sync/` are still empty, pending their tasks.

## References
- Full original decision log/rationale: see `DECISIONS.md`
- Sensor/component list: see `PRD.md`
- Task breakdown: see `TASKS.md`
