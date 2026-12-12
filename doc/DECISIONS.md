# DECISIONS.md — Lasenggo 3000

Log of key technical decisions and why, so settled questions don't get re-litigated.
Add new entries at the top (most recent first).

---

### Glass is confirmed at Start session, not just defaulted
**Decision** (2026-12-08): every session starts on the Shot glass, and Start session
always shows "Which glass tonight?" with each glass's portions; tapping a glass starts
the session. The glass in use is pre-highlighted (one tap for the usual case).
**Why**: the glass sets how many mL the pump pours. A silently wrong glass (e.g. Double
shot portions, Heavy = 50 mL, poured into a 30 mL shot glass) overflows on the table. A
default alone hides that mistake; a one-tap check at the start makes the group look at
it. Pre-highlighting (rather than forcing a fresh pick) keeps it fast; switch to "nothing
selected" if mix-ups still happen.

---

### Drink timer: on by default at 3 minutes, remembered
**Decision** (2026-12-08): the drink timer starts on at 3:00 for every session instead
of off; the last choice (on Who's joining or mid-session) becomes the default. Presets
are 1/2/3/5 min + Custom + Off (replacing 10/15/30/60 s). It ticks only in the last 10
seconds and gives one gentle heads-up at 30 seconds left before the alarm.
**Why**: with the timer off, a drinker could forget their drink and the round stalled
on the outcome card. 3 minutes is a relaxed drinking pace, not a race; groups that
want faster or no timer set it once and it sticks. Ticking every second suited 15-second
timers but would be grating for 3 minutes, so it now only builds tension at the end;
the 30-second heads-up gives a polite warning before the loud repeating alarm.

---

### Bluetooth drop: retry, then ask (not silent switch to manual)
**Decision** (2026-12-08, `ble/esp32-link`): when the Lasenggo 3000 drops in device
mode, the app stays in device mode, pauses Pour, and shows a dialog while it retries the
same device for ~20s. If that fails it asks: Try again, or Continue by hand. Only the
latter switches to manual. This replaces the earlier agreed behavior (a drop silently
switched the app to manual). Also: auto-connect to the last device on launch (Android),
a live connection pill, a reconnect toast + vibration, and a Disconnect menu item.
**Why**: the user asked for better connect/disconnect UX and picked this option. A
silent switch made Pour change meaning mid-round (from a real pour to a hand-logged
one) without anyone choosing it, and there was no way back to the device short of
leaving the session. Most drops at a table are brief (phone pocketed, someone walks
off), so a short automatic retry usually fixes it with no decision needed. The drop
message lives in the dialog, not a toast, at the user's request.

---

### Pump swapped: 385 12V diaphragm pump instead of the peristaltic one
**Decision** (recorded 2026-12-08): the build now uses a "385" 12V DC diaphragm water
pump (rated 1.8 L/min, 0.25 A, 1 m lift) in place of the INTLLAB peristaltic pump.
**Why**: the team's hardware choice; recorded so the firmware's flow rate and the
earlier peristaltic entry below aren't read as current.
**Impact**:
- Flow is ~25× faster (≈30 mL/s vs ≈1.2 mL/s), so a 30 mL pour is about one
  second of pump time. `ML_PER_SEC` must be calibrated with this pump, and very
  short pours are sensitive to motor spin-up.
- **Food safety is no longer guaranteed by the design.** In a diaphragm pump the
  drink touches the pump's own diaphragm and valves, not just silicone tubing, and
  this one is sold for showers, fish tanks and plant watering, with no food-grade or
  alcohol rating. This reverses the "Pump type: peristaltic" entry's reasoning and
  `PRD.md`'s "no metal-liquid contact in the pump" constraint. Open question for the
  team: keep it for prototyping only, or go back to a food-safe pump for real use.
- Clean pump rinse options cut from 30/60 s to 10/20 s (a 10 s rinse is ~300 mL).
- A diaphragm pump can let liquid siphon through when it's off if the bottle sits
  above the outlet; keep the bottle lower than the spout.

---

### ESP32 link: Arduino IDE firmware, `POUR:<ml>`, and log only on `POURED`
**Decision** (2026-12-08, `ble/esp32-link`):
- Firmware is one Arduino-framework sketch (`firmware/lasenggo3000/`), flashed from the
  Arduino IDE, using the ESP32 core's built-in BLE library plus HX711 (Bogdan Necula)
  and Adafruit NeoPixel. Parts not wired yet are switched off with `USE_SCALE` /
  `USE_LED_RING`, so the relay + pump work alone.
- `POUR` carries the amount: `POUR:<ml>`. The firmware turns mL into pump time with its
  own calibrated `ML_PER_SEC`.
- New status `STOPPED` for a pour that ended early (Stop button, cup lifted, Bluetooth
  dropped).
- The app logs a POUR only when the device answers `POURED`. `NO_CUP`, `STOPPED`, no
  answer, or a dropped connection log nothing and keep the turn where it is.
- Without a scale, the ESP32 can't see the cup, so it always pours.

**Why**:
- Arduino over ESP-IDF: the user picked the Arduino IDE; one sketch and two libraries is
  the least setup for a single-station device, and the BLE needs here are small.
- `POUR:<ml>`: since `app/custom-portions` every pour has its own exact mL per glass,
  not three fixed sizes, so a bare `POUR` "at the configured volume" would need a
  second command to set the volume first. Putting the mL in the command keeps it one
  write, and keeps calibration on the device, where the pump is.
- Logging only on `POURED`: the event log should record drinks that actually went into
  the cup. A refused or stopped pour isn't a drink.
- `STOPPED` as its own status: otherwise a stopped pour would look like `POURED` and be
  logged with an amount that was never poured.

---

### Hardware component sourcing: specific product picks (Shopee)
**Decision**: Locked in exact product/variant picks for the remaining hardware on the
`PRD.md` components table:
- **Pump**: INTLLAB 12V 5W Peristaltic Liquid Pump (silicone tubing, 19-100 mL/min)
- **Relay module**: "5V, 1 Channel" variant of a multi-channel relay listing — NOT the
  12V-rated variant
- **Load cell + HX711**: "HX711 & 1kg" bundle variant — NOT 3kg/5kg/10kg/20kg
- **LED ring**: "8 Bit (Circle)" variant of a WS2812B breakout listing
- **Battery**: 18650 Li-ion pack with BMS, 12V (11.1-12.6V, 3S), 4500mAh variant
- **Jumper wires**: Female-Female, 20cm

**Why these specific variants** (not just "a relay module" or "a load cell"):
- **Relay 5V vs 12V**: both variants switch the 12V pump fine on their output contacts
  (COM/NO/NC), but their *trigger/coil* side differs — the 12V variant's input
  optocoupler is sized for a ~12V trigger signal, and ESP32's GPIO only outputs 3.3V.
  The 5V variant's input is sized for 3.3V-5V logic, which is the standard
  ESP32/Arduino/Raspberry Pi pairing (the listing itself calls this out). The 12V
  variant would likely fail to switch reliably off ESP32 GPIO.
- **Load cell 1kg vs higher capacities**: actual measured weights here are small (empty
  cup ~20-50g, +15-50g of liquid per pour, so well under 150g total on the platform). A
  load cell's resolution scales with its rated range, so a 1kg cell gives much finer
  sensitivity to these small deltas than a 10kg/20kg cell would — this matters directly
  for the NO_CUP/CUP_DETECTED/HAS_DRINK/EMPTY state thresholds in `ARCHITECTURE.md`.
- **LED ring 8-bit vs 12/16-bit**: more pixels generally means a physically larger ring;
  8-bit keeps it compact enough to fit around a small cup/shot-glass base while still
  giving enough individually addressable pixels for a glow + optional fill animation.
- **Battery 4500mAh vs 6800mAh**: the pump only runs in short bursts per pour (low duty
  cycle), so 4500mAh comfortably covers a full session with margin; 6800mAh only buys
  longer time between recharges, not a functional requirement.
- **Jumper wires F-F, not M-M/M-F**: ESP32, the HX711 module, the relay module, and the
  WS2812 ring all ship with male pin headers already soldered on. Connecting two
  male-header devices directly (no breadboard in this build) requires Female-Female
  jumpers on both ends.

**Impact**: `PRD.md`'s hardware table now carries a "Sourced Pick" column with these
exact variants and their Shopee links. Full purchase tracking (cost, have-it/need-to-buy
status) lives in the `Lasenggo3000_Components.xlsx` spreadsheet, not in these docs — this
entry exists so the *why* behind each variant choice isn't lost or re-debated later.
**Also confirmed**: the battery pack outputs 11.1-12.6V only — it does not power the
ESP32 or LED ring directly. Those still need a separate 5V source (USB for ESP32, as
already planned) or a 12V-to-5V buck converter if consolidating onto one battery later.

---

### sql.js pinned to exactly 1.11.0 for web SQLite testing
**Decision**: `sql.js` is pinned at exactly `1.11.0` (`--save-exact`), not a `^`
range, and `public/assets/sql-wasm.wasm` is copied from that exact package
version.
**Why**: `jeep-sqlite` (the web backing store for `@capacitor-community/sqlite`,
used so SQLite can be tested in a browser without Android Studio) ships
precompiled JS glue built against `sql.js@1.11.0`'s wasm ABI. A newer `sql.js`
(1.14.2, which still satisfies jeep-sqlite's own `^1.11.0` dependency range)
throws `WebAssembly.instantiate(): LinkError: ... function import requires a
callable` at runtime — a silent-looking hang, not an obvious error, until you
check the browser console.
**Impact**: Don't `npm update sql.js` or let it float to a newer version without
re-verifying the `db: ready` badge in the browser (see `app/sqlite-schema` in
`TASKS.md`). This only affects the web dev/test path — native Android builds use
the platform's real SQLite via the Capacitor plugin, not this wasm build.

### Project name: "Lasenggo 3000"
**Decision**: Renamed from working title "TagayBox" to "Lasenggo 3000."
**Why**: Purely a naming preference — funnier, more memorable. "Lasenggo" (drunkard) +
mock sci-fi product numbering ("3000") plays up the joke of over-engineering a simple
drinking ritual.
**Impact**: BLE advertised device name updated to `"Lasenggo3000"` (no space). All docs
updated. No functional/architecture impact.

---

### Communication: Bluetooth (BLE), not WiFi/MQTT
**Decision**: Use Bluetooth Low Energy between app and ESP32, not WiFi/MQTT.
**Why**: Many actual tagayan locations (rural areas, outdoor fiestas, backyard inuman)
have no WiFi or mobile data. A WiFi/cloud-dependent design would simply not work in the
primary use case.
**Alternatives considered**: WiFi + local MQTT broker — rejected due to internet
dependency; Bluetooth Classic (SPP) — rejected in favor of BLE for better battery
efficiency on a portable, likely battery-powered device.

---

### Native BLE (Capacitor plugin) over Web Bluetooth API
**Decision**: Use `@capacitor-community/bluetooth-le` inside a Capacitor-wrapped APK,
not the browser Web Bluetooth API.
**Why**: Web Bluetooth is unsupported on iOS Safari entirely, and is generally less
reliable than native BLE access. Since the app is being distributed as an installable
APK anyway (not a hosted web page), native BLE access is the better fit.

---

### Cup/liquid detection: load cell + HX711, not IR/ultrasonic/capacitive
**Decision**: Use a load cell + HX711 amplifier under the cup platform, with delta-based
weight detection (compare before/after pour), rather than IR break-beam, ultrasonic, or
capacitive liquid-level sensing.
**Why**: Tagayan uses whatever vessel is on hand — shot glass, plastic cup, improvised
container. A weight-based, delta-driven approach is agnostic to cup shape/material,
where IR/capacitive sensors would need per-cup-type calibration or a fixed vessel.
**Trade-off accepted**: needs a stable, flat mounting surface and tare/calibration step;
more sensitive to table bumps than a presence-only sensor, mitigated with debounce/
moving-average smoothing in firmware.

---

### Pump type: peristaltic, not impeller/submersible
**Decision**: Use a 12V peristaltic pump with food-grade silicone tubing.
**Why**: Liquid only contacts the tubing, never the pump's internal gears/motor — safer
for alcohol contact and easier to keep clean over repeated use. Impeller/submersible
pumps risk corrosion and contamination unless explicitly food-safe rated, and are a
worse default choice for this use case.

---

### Pour volume: configurable, not fixed
**Decision**: Expose Light (~15mL) / Standard (~30mL, default) / Heavy (~50mL) as a
setting, rather than hardcoding one pour amount.
**Why**: Real tagayan has no fixed pour size — it varies by drink type (beer vs. hard
liquor) and host preference. A fixed amount would misrepresent how the ritual actually
works. Pump duration is computed from calibrated mL/sec × selected volume, so this adds
no hardware complexity.

---

### Data model: per-event log, not summary-only
**Decision**: Store individual pour/pass events (`events` table) rather than only
aggregated per-person counts.
**Why**: Summaries can always be derived from event logs via query; the reverse is not
possible. Event-level data costs negligible extra storage and unlocks future stats
(pacing, streaks, busiest times) without a schema change later.

---

### Auth: anonymous device-based, no login/signup
**Decision**: Use Supabase Anonymous Auth (`signInAnonymously()`) as the sync identity,
with no email/password login flow.
**Why**: This is a casual party-use app — login friction is actively undesirable when
people are mid-session. Anonymous auth still gives a stable per-device identity for
sync/history, with a theoretical upgrade path to a real account later if cross-device
history is ever wanted (not needed now).

---

### Local storage: SQLite, not key-value storage
**Decision**: Use SQLite (`@capacitor-community/sqlite`) as the offline-first local
store, not a simple key-value store (`@capacitor/preferences`).
**Why**: SQLite's relational structure maps directly onto the Supabase/Postgres schema,
making sync a straightforward row copy rather than a data transform. It also supports
richer querying for stats features planned post-MVP.

---

### Sync model: offline-first, Supabase is optional
**Decision**: All writes go to local SQLite first and always succeed; Supabase sync
happens opportunistically when online and is never a blocking dependency for using the
app.
**Why**: Matches the core constraint that the app must be fully usable with zero
internet for an entire session — sync is a bonus, not a requirement.

---

### Hardware stays "dumb" — all turn logic lives in the app
**Decision**: ESP32 firmware only executes `POUR`/`TARE`/`STOP` and reports sensor
state. It has no concept of participant order or whose turn it is.
**Why**: Keeps firmware simple and keeps all business logic (turn order, pass handling,
stats) in one place — the app — where it's easier to iterate without touching embedded
code.

---

### Pass button: local-only, no BLE command
**Decision**: Tapping "Pass" advances the turn in app state immediately, with no
hardware/BLE interaction at all.
**Why**: Passing a turn has no physical action associated with it — sending a BLE round
trip for a no-op hardware action would just add latency and failure surface for no
benefit.

---

### Multi-station support deferred to v2
**Decision**: MVP supports exactly one pour station (one ESP32, one pump/sensor/LED
set). Multi-station support is documented as a roadmap item, not built now.
**Why**: Avoids scope creep on MVP; the single-station architecture needs to be proven
reliable before adding the complexity of either multi-channel firmware or multi-peripheral
BLE connection management in the app.

---

### UI theme: "Night Market Circuit"
**Decision**: Redesigned the app's visual identity around the sensory world of an
actual tagayan night — warm lamplight, charcoal-dark surroundings, a drink passed hand
to hand — rather than a generic dark-mode SaaS look. Palette: near-black warm ink
background (`#191310`), ember-orange accent (`#e98a2e`) for the active/primary action,
warm paper off-white for text, with bamboo-green and maroon as earned status colors
(success/sync, warning/over-limit) rather than default red/green. Typography: Space
Grotesk for display/headings (geometric, a little mechanical — nods to the ESP32/BLE
hardware side), Plus Jakarta Sans for body text. The one deliberate animated moment is
the `TurnRing` on the active session screen: participants arranged in a literal circle,
the current turn rendered as a glowing dot that hands off to the next position with a
500ms ease-out transition when the turn advances — the ring *is* the turn order, not
decorative chrome, echoing the physical act of passing a drink around a circle.
Everything else (buttons, lists, badges) gets calm, functional feedback only (tap-scale,
color change) — no scattered hover/reveal animation.
**Why**: The user asked for a "modern" UI with animation; a generic dark-mode palette
with a stock accent color would have looked like any other app and ignored the app's
actual subject matter (a Filipino drinking-circle ritual). Grounding the palette and the
one signature animation in that subject gives the redesign a point of view instead of
template chrome, per the house design process (plan reviewed against generic-AI-design
tells before building).

---

### Pour simulated ahead of real BLE hardware
**Decision**: `ActiveSessionScreen`'s Pour button is enabled now, backed by a fixed
~900ms simulated delay (`handlePour` → `setTimeout` → `onPourConfirmed()`) instead of
staying disabled until `app/ble-commands`/`app/ble-status-subscription` exist. The
status pill reads "Simulated — no hardware connected" rather than faking a connection.
**Why**: None of Sprint 1's hardware/firmware/BLE tasks have started (TASKS.md), and
leaving Pour disabled meant the turn-manager → event-logging → undo → session-log →
history path for POUR — otherwise complete — had never been exercised end to end.
Simulating the confirmation is a stopgap that calls the exact same `onPourConfirmed()`
real hardware will call later; nothing downstream needs to change when the real BLE
round-trip replaces the `setTimeout`. A prior attempt at this same problem (a separate
"simulate pour (dev)" button, noted in TASKS.md's Tagay King/Queen backlog entry) was
tried and discarded as not worth keeping as a standalone dev-only control — enabling
Pour itself, honestly labeled as simulated, was preferred over a second parallel button.

---

### Volume breakdown shown as colored dots, not spelled-out labels
**Decision**: Each participant's Light/Standard/Heavy pour composition is shown as
small colored-dot + count chips (e.g. a pale-gold dot + "1", an ember dot + "1", a
deep-orange dot + "1"), reusing the same `VOLUME_COLOR`s as the stacked bar and the
shared `VolumeLegend`, instead of spelling the volume names out in text.
**Why**: A first pass wrote it out in words ("1 Light · 1 Standard · 1 Heavy poured")
and it read poorly — a dense sentence that wrapped awkwardly in the 280px session-log
panel and just repeated in words what the colored bar directly below it already showed.
Color already carries this information once (the bar, the legend); adding word labels
on top was redundant rather than clarifying. The full label stays one hover/tap away
via each chip's `title`, same as the bar segments always had.

---

### Exit confirm: staged overlay, not a native dialog
**Decision**: Leaving an in-progress session (the "Back" button) goes through two
confirm stages — Back expands in place into "Keep going" (auto-focused, the safe
default) vs. a plain-link "⚠ End session" warning, then a second "End for good?" stage
before the session actually ends — all as an animated absolute-overlay expansion, never
a native `confirm()` dialog. A separate "view Session History without ending" path was
added alongside it.
**Why**: Back used to end the session immediately on a single tap — an easy accidental
tap mid-round with no way back into that session afterward. A native dialog would have
stopped the accident but broken the app's visual language (per the Night Market theme
decision above) and didn't address the second real need surfaced during testing:
checking Session History mid-round without wanting to end the round at all.
**Superseded (2026-12-01, `app/end-session-sheet`)**: the in-header staged
bar was replaced by an "End this session?" bottom sheet with one confirm —
see the entry of that name at the end of this file. Still never a native
`confirm()`, and History is still reachable mid-round without ending.

---

### Pausing a participant requires a reason; resuming doesn't
**Decision**: Pausing someone mid-session (drunk, went home, snuck off — "Run away" —
or an emergency) requires picking a reason chip before it takes effect. Resuming needs
no reason. Both are persisted as real `PAUSE`/`RESUME` rows in `events` (not just an
in-memory flag), carrying the reason in a new `events.note` column.
**Why**: In the realistic case, a paused participant never comes back — someone who
went home or snuck off isn't returning to tap "Resume" — so if the reason only lived in
memory it would vanish the moment the session ends, right when it's most useful (in
History, explaining a flat line in someone's stats). Requiring the reason at pause time,
not after, means it's captured even if this is the last anyone hears from them tonight.
Resuming is the "they're back, nothing more to say" case and doesn't need the same
friction.

---

### Participant roster clears after a session ends
**Decision**: Ending a session clears the "Who's joining" roster completely
(`clearParticipants()`), rather than keeping the names in place for a quick restart.
**Why**: `participants.id` is a SQLite primary key, and the in-memory roster reused the
same client-generated ids across session start/end cycles. Starting a second session
without retyping names reused those ids for a fresh `participants` INSERT and threw
`UNIQUE constraint failed: participants.id`, reproduced and confirmed live before
fixing. Keeping the names but minting fresh ids on restart was considered (lets people
re-run a session with the same group without retyping); clearing outright was chosen
instead as the simpler, safer default — picking the group back up each time also
matches how a tagayan actually restarts (people come and go between rounds).

---

### Web SQLite: autoSave enabled on the jeep-sqlite store
**Decision**: `jeepSqliteEl.autoSave = true` is set in `main.jsx` before the
`<jeep-sqlite>` element connects.
**Why**: `jeep-sqlite` (the IndexedDB-backed wasm sqlite engine used only on web —
native Android uses the real platform SQLite) defaults `autoSave` to `false`. With it
off, every write lands in the in-memory wasm database and nothing is ever flushed to
IndexedDB unless `saveToStore()` is called manually, which nothing in this app did. The
app appeared offline-first within a single page load (every write "succeeded"
instantly) but a browser refresh silently lost everything, since there was never
anything in IndexedDB to reload from. Caught via a user report, reproduced, and
root-caused by reading jeep-sqlite's own source rather than guessing. `autoSave: true`
was chosen over manually calling `saveToStore()` after every write site, since it's a
one-line fix at the single point the store is created, instead of touching every
write call in `sessionQueries.js`.

---

### Session history reads local SQLite before attempting a Supabase pull
**Decision**: `useSessionHistory` now reads and renders local SQLite rows first,
unconditionally, and only runs the Supabase background pull (`app/history-sync-fallback`)
afterward — a second render happens only if that pull actually finds sessions missing
locally.
**Why**: The previous order awaited the pull before the local read, so the loading
skeleton stayed up for however long that (optional, best-effort) network call took —
visibly "syncing" before showing data that was already sitting on the device the whole
time, reported directly by the user while offline. `navigator.onLine` being true doesn't
guarantee real connectivity, so the early-exit in `pullSessions()` isn't a complete fix
for this on its own; the fix belongs in the read order, not the network check.

---

### `people` scoped on Supabase directly by `device_id`, like `sessions` — not via `participants`
**Decision**: The Supabase `people` table has its own `device_id` column and RLS policy
(`device_id = auth.uid()`), the same shape as `sessions`, rather than being scoped
indirectly the way `participants`/`events` are (an `EXISTS` subquery joining back to
`sessions.device_id`).
**Why**: A roster person isn't owned by any one session the way a participant or event
row is — the whole point of the roster is that it outlives any single session. Scoping
it through a session would make no sense structurally (which session would own it?) and
would break the moment the roster is useful across sessions, which is its entire reason
for existing.

---

### Supabase catch-up applied directly as one migration, not re-run from scratch
**Decision**: When the paused `lasenggo-3000` Supabase project came back, the missing
`events.volume`/`events.note`, the widened `events.type` CHECK, the new `people` table,
and `participants.person_id` were applied as a single new migration
(`catch_up_pause_volume_and_people_roster`) against the live schema, rather than trying
to replay each local migration's history as separate Supabase migrations in order.
**Why**: Local SQLite's migration history (one `ALTER TABLE` per feature, applied over
several days) is a record of *how the local schema got here*, not a script that needs
replaying verbatim elsewhere — Supabase only needs to end up at the same *shape*. A
single catch-up migration gets there in one step and is easier to review as "what
changed" than several migrations whose original dates no longer mean anything once
applied together, in one sitting, after the fact.

---

### Participant name autocomplete: hand-built combobox, not native `<datalist>`
**Decision**: Reversed the earlier native-`<datalist>` decision below. The name input's
suggestions are now a small custom `<ul>`/`<button>` dropdown, styled with the app's own
`ink`/`smoke`/`ember` tokens, positioned under the input with CSS instead of opened by
the browser.
**Why**: User caught this live — the native version's dropdown arrow and its suggestion
popup are browser chrome and can't be restyled, and looked dated against the rest of
this screen the moment real data was in it. The zero-dependency argument for `<datalist>`
stands on its own, but a visibly out-of-place control fails the brief worse than a few
dozen lines of hand-built markup costs. Kept the behavior equivalent: filtered as you
type, arrow keys + Enter to pick, click/tap too, same most-recently-used ordering.
While rebuilding it, also found the `getPeople()` load could silently lose a startup
race against `initDatabase()` and leave the list empty for the rest of the session
(no retry) — fixed with a `dbReady` prop gating that effect, independent of which
dropdown implementation sits on top of it.

---

### People roster entries are resolved at Start session, not when added to the list
**Decision**: Adding a name to "Who's joining" no longer touches the `people` table at
all. Roster resolution (`findOrCreatePerson` for every participant) happens once, in
`App.jsx`'s `handleStartSession`, right before `createSession` — the one point the list
is actually committed to.
**Why**: User caught this live — typing a name into "Who's joining" wrote it to the
roster immediately, before Start session was ever clicked. Someone added by mistake and
then removed again, or a screen abandoned without starting, still left a roster entry
behind. The list on `ParticipantList` is provisional until Start session; the roster
write should be too. Mid-session "add someone who just joined" (`ActiveSessionScreen`)
was deliberately left resolving immediately, since that add has no separate "start"
step of its own — it already inserts a real `participants` row the moment it happens.

---

### People roster: a separate recurring table, not reuse of `participants`
**Decision**: New `people` table (id, name, created_at, last_used_at), linked from
`participants.person_id` (nullable). A `participants` row keeps its own independent
`name` copy regardless of `person_id`.
**Why**: `participants` rows are scoped to one session and already get fresh ids every
time (see the roster-clearing decision above) — reusing them as the cross-session
identity would mean either resurrecting old rows or losing the "every session starts
clean" property that fix just established. A separate table also means renaming or
deleting someone in the roster later never rewrites a past session's record, since
`participants.name` is its own copy — `person_id` is purely a forward-looking link for
autocomplete and the future Tagay King/Queen all-time leaderboard (TASKS.md backlog).

---

### People roster entries are created implicitly, never through an explicit "add"
**Decision**: The only way a `people` row is created is `findOrCreatePerson(name)`,
called when a name is typed and submitted at session start (or added mid-session). The
People management screen has rename and delete, but no "add" control.
**Why**: Matches the original backlog design note and keeps the roster from ever
drifting out of sync with who's actually been typed in — there's no second path that
could create a roster entry nobody's actually tagayed with. `findOrCreatePerson` matches
case-insensitively so "teng" and "Teng" resolve to the same person rather than forking
into two roster entries.

---

### Participant name autocomplete uses a native `<datalist>`, not a custom dropdown
**Decision**: The existing participant-name `<input>` gets a `list` attribute pointing
at a `<datalist>` populated from `getPeople()`, instead of a hand-built suggestion
dropdown component.
**Why**: Zero new dependencies, and the browser/WebView handles keyboard navigation,
touch, and screen-reader semantics for free — matches this app's general "simple, works
everywhere" bias (see e.g. local React state over a router in EXAMPLES.md). A custom
dropdown would need all of that re-implemented for a feature that's genuinely just
"suggest a previously-typed string."

---

### SQLite migrations check `PRAGMA table_info` before altering, instead of swallowing errors
**Decision**: All four `db.js` column migrations (`migrateAddSessionName`,
`migrateAddEventVolume`, `migrateAddEventNote`, `migrateAddParticipantPersonId`) now
call a shared `columnExists(table, column)` helper (`PRAGMA table_info`) and skip the
`ALTER TABLE` entirely when the column's already there, rather than firing it
unconditionally and catching/swallowing the resulting "duplicate column" error.
**Why**: Found while testing `app/people-roster`: the swallow-based version worked
correctly (the error was genuinely caught), but on web `jeep-sqlite`'s rejection for
that same error still surfaced in the browser console as an "Uncaught (in promise)"
error on every dev-mode remount (React StrictMode re-runs `initDatabase()` on mount),
which looked alarming and made real errors harder to spot in the noise. Checking first
means the `ALTER TABLE` only ever actually runs once per install, so there's nothing
left to throw or swallow. Purely a dev-console clarity fix — behavior was already
correct either way, including on native Android (which never hit this at all, since it
uses the platform's real SQLite, not jeep-sqlite).

---

### Existing roster names are backfilled as first-name-only, not split on space
**Decision**: `migrateAddPersonNameParts`'s backfill sets `first_name = name`,
`last_name` left `NULL`, for every `people` row that predates the first/last split —
never attempts to split an existing single `name` string on its first space.
**Why**: Decided with the user rather than guessed. A space-split looks appealing
("Juan Dela Cruz" → first "Juan", last "Dela Cruz") but silently mis-splits any
existing name that happens to contain a space without being a first+last pair (a
nickname with a space, a name typed with a middle name, etc.), and there's no way to
tell those apart automatically. Leaving last name blank is always correct — it's
exactly what "this person was only ever given one name" already meant before this
task — and the person can fill in a last name later from the People screen if they
want to, with full control over where the split actually falls.

---

### A person's name is always displayed as "First Last" combined, never shown split
**Decision**: Turn order, the session log, and history all keep reading and showing
a single `name` string (now a derived "First Last" cache on `people`, computed by
`findOrCreatePerson`/`renamePerson`) — first/last is only how a name is entered and
stored, never a second display mode anywhere else in the app.
**Why**: Decided with the user up front, before writing any code. Keeping `name` as
the one thing every other read site already expects meant this stayed a pure
data-entry improvement — zero changes needed to `ActiveSessionScreen`, `SessionLog`,
`HistoryList`/`HistoryDetail`, `useTurnManager`, or the Supabase schema/sync code,
all of which just keep seeing a (possibly longer) string exactly as before.

---

### Last name is optional everywhere; duplicate participants are blocked by case-insensitive name match
**Decision**: First name is the only required field when adding or renaming someone
(roster or a session's own list) — last name can be left blank and filled in later.
Adding someone already on the current session's "Who's joining"/participant list
(same full name, case-insensitive) is rejected rather than silently allowed.
**Why**: Both decided with the user. Optional last name matches how the roster
already worked before this task (a single name was always enough) and avoids forcing
two fields for a fast mid-session add. The duplicate check piggybacks on the existing
"`null` return means nothing was added" contract (`useParticipants.addParticipant`
already returned `null` for a blank name) so every caller's existing `if (id && ...)`
guard handles it with no further plumbing — "Who's joining" additionally surfaces an
inline message, since silently doing nothing there would look like a bug rather than
a rejection.

---

### Drink tracking is a manual log, not a depletion calculator
**Decision**: Logging what's being served (name + mL) and logging a change ("ran
out, same drink" or "ran out, different drink") are both deliberately manual taps —
the app never tries to infer remaining volume from the pour volumes already being
logged (Light/Standard/Heavy) against the stated mL.
**Why**: Decided with the user up front, as the first of three clarifying questions
before writing any code. Real pour volumes are rough presets, not a true flow
measurement (no hardware meters it yet), so a computed "X mL left" readout would be
confidently wrong more often than it'd be useful. Keeping it a log — what was served,
and when someone says it changed — stays honest about what the app actually knows,
and is also simply what was asked for ("I can log what is the next drink").

---

### Drink log syncs to Supabase and shows in session history, like the rest of a session's data
**Decision**: The `drinks` table follows the exact same sync shape as `participants`/
`events` — no `device_id` column on the table itself, RLS scoped by an `EXISTS`
subquery joining back to `sessions.device_id` — rather than staying local-only.
**Why**: Decided with the user (second of the three questions) specifically so a
past session's drink log survives a reinstall/new-device pull (`pull.js`) and shows
up on `HistoryDetail`, the same as everything else that happened that night. Local-
only would have been simpler to ship but would silently vanish on exactly the
devices/situations sync already exists to protect against.

---

### "Now serving" lives on ActiveSessionScreen itself, not inside "Manage participants"
**Decision**: The current drink + Switch control is a row near the top of
`ActiveSessionScreen`, directly below the session name — not a field inside the
`ParticipantManagerSheet` (which only ever dealt with people, not what's being
poured).
**Why**: Decided with the user (third of the three questions). What's being served
is read far more often than it's changed, and it's relevant to everyone at the table,
not just whoever happens to open the participants sheet — so it's placed where
everyone already looks (right under the session name), rather than one tap deeper
inside a sheet about a different kind of thing (people, not drinks).

---

### Drink tracking gained auto-depletion after all — the earlier "manual log only" decision was reversed
**Decision**: `ActiveSessionScreen`'s "Now serving" row now shows a live remaining
volume ("Red Horse · 970mL left"), computed as the current drink's declared
`volume_ml` minus every POUR event logged since that drink's `started_at` (mapped
through `POUR_VOLUMES`' Light/Standard/Heavy mL presets). This directly reverses
"Drink tracking is a manual log, not a depletion calculator" above.
**Why**: The user asked for it explicitly in a follow-up ("is there possible that
the drink content reduce when pour... based on how many ml has been pour"), after
confirming they understood the trade-off. The original decision's concern — that
Light/Standard/Heavy are rough presets, not a true flow measurement — still holds,
so this is framed to the user as an estimate, not a precise reading, but a rough
live number was judged more useful than none now that it's explicitly wanted.
Nothing is written to the `drinks` table to support this — `remainingMl` is derived
client-side on every render from the existing `events` list already being fetched
for the session log, so there's no new migration and no risk of the derived number
drifting from its inputs.

---

### Drink volume is a number + unit toggle (mL/L), not free text
**Decision**: The drink volume field pairs a numeric input with an mL/L segmented
toggle (`VolumeInput`, `volumeUnits.js`) rather than accepting arbitrary text like
"1 jug". The unit conversion happens at input time; only a plain integer mL value
is ever stored in `drinks.volume_ml` or compared against pour totals.
**Why**: The user's original ask was two-part — allow non-numeric input *and* make
pours deplete the volume. Those two are in tension: depletion math needs a real
number to subtract from, and "1 jug" has no defined mL. Asked directly, the user
picked "number required, with a unit toggle" over free text, which satisfies the
spirit of "let me type more than a bare mL count" (you can now type "1" + "L" for a
1L bottle) without breaking the arithmetic the same request also asked for.

---

### Remaining drink volume is allowed to go negative
**Decision**: Once a drink's remaining volume reaches 0, further pours keep
subtracting — the UI shows a deficit ("-45mL") rather than clamping the display
at 0.
**Why**: Asked directly; the user picked allowing negative over clamping. Light/
Standard/Heavy are approximations (see above), so the pour that empties the bottle
will almost never land exactly on 0 — clamping would quietly hide that the last
pour(s) technically exceeded what was declared, where showing the overshoot is
closer to what actually happened. At exactly/below 0 the row also switches to the
ember accent color as a passive visual cue; nothing interrupts the session or
forces a decision — the user separately chose "no popup" when asked, so it's the
existing "Switch" button that remains how a drink change gets logged.

---

### "Up next" is a passive queue, never an automatic switch
**Decision**: Staging a drink ahead of time ("Queue next drink") never changes
what's being served by itself. "Now serving" keeps showing the current drink,
with its remaining volume continuing to go negative past 0 if pours keep
happening, until the user taps "Switch now" on the "Up next" row.
**Why**: Asked directly, after confirming understanding of the request (a
two-part ask: a visual depletion bar, and a way to pre-stage the next drink
rather than typing it from scratch the moment the current one runs out). The
user picked "prompt to confirm, one tap" over switching automatically —
consistent with the earlier "no popup, passive" decision on auto-depletion
itself: nothing about serving a different drink should happen without someone
at the table actually doing it, even once the data says the bottle's empty.
"Up next" is visible (and cancelable) the whole time a drink is queued, not
just once the current one hits 0 — the only thing that changes at 0 is its
styling (quiet smoke tone → maroon, with wording that makes the empty state
explicit), which is purely a visual nudge toward the button that was already
there.

---

### Queued drinks live in the same `drinks` table, as a `status` column
**Decision**: A staged-but-not-yet-served drink is a row in the existing
`drinks` table with `status = 'queued'`, rather than a separate table or
purely client-side (React-state-only) concept. `getCurrentDrink` and
`getSessionDrinks` both filter to `status = 'serving'`; `getQueuedDrink` filters
to `'queued'`; `promoteQueuedDrink` just flips the status and resets
`started_at` (so depletion math starts counting the newly-current drink's
pours from the moment it actually took over, not from whenever it was staged).
**Why**: A session can run for hours and the app can be backgrounded or
reloaded mid-session (web especially); keeping the queue in memory only would
silently lose it on a refresh — the same reasoning that already applies to
everything else in this session. Reusing the one `drinks` table (new column,
not a new table) keeps "what was served" and "what's coming up" as two states
of the same kind of row, so the existing sync shape (syncJob.js/pull.js) only
needed the one extra column added, not a second sync path.

---

### Switch drink is a modal dialog, always mounted and class-toggled for animation
**Decision**: The "switch now" / "queue next" forms now live in a proper dialog
(backdrop + panel, bottom sheet on phone width via `items-end`, centered on
larger screens via `sm:items-center` — same responsive convention
`ParticipantManagerSheet` already uses) instead of an inline-expanding
section. The dialog element is always in the DOM; `switching` toggles CSS
classes (opacity/transform) rather than mounting/unmounting it, with `inert`
gating keyboard/screen-reader access while closed.
**Why**: User-requested, specifically asking for a dialog, mobile
responsiveness, and a smooth animation in and out. A conditionally-rendered
element (`{switching && (...)}`, the previous approach) can't animate its own
*exit* — React removes it from the DOM the instant the condition flips, before
any CSS transition has a chance to run. Keeping it always mounted and driving
visibility through classes is the same technique this screen's exit-confirm
bar already uses, so this isn't a new pattern for the codebase. `inert` (one
attribute on the outer container) was chosen over manually gating `tabIndex`
on every field — the dialog has two multi-field forms including `VolumeInput`
internals, and `inert` covers all of it, including focus, in one line.

---

### Switching back to a past drink resumes its exact remaining volume, via per-pour tagging
**Decision**: Every POUR event is now tagged with exactly which drink was
being served at that moment (`events.drink_id`), and remaining volume for
*any* drink — current or past — is computed as "declared volume minus every
pour tagged with its id". This replaced the earlier "every pour since this
drink row's `started_at`" approach.
**Why**: The earlier approach broke the moment a session needed to switch
back to an earlier drink (requested by the user: "there's still alcohol on
it, I want to switch back"). Pours made against a different drink while the
original was inactive would still land after its `started_at` and get
wrongly counted against it on return. Tagging each pour with the exact drink
it was poured against sidesteps the problem entirely, however many times a
session switches back and forth, and keeps the computation (not re-fetched
per drink, derived client-side from the same `events` list already in state)
consistent for the live "Now serving" number and every row in the new
"switch back to a past drink" picker.

---

### Switching back to a past drink: pick from a list, auto-requeue only if the slot is free
**Decision**: "Switch back" works for any drink this session has actually
served, picked from a list — not just the single most-recently-switched-away-
from one. Switching away from the current drink auto-requeues it as the new
"Up next" only when that slot isn't already occupied by something else;
otherwise it just becomes ordinary history (`status = 'served'`), still fully
reachable from the same picker with its correct remaining volume.
**Why**: Both decided with the user up front. The list (not just "the last
one") matches how an actual tagayan session plays out — more than two drinks
in rotation is normal. The "only if free" rule was added after live testing
surfaced the alternative (always clearing the existing queued slot) silently
deleting a drink the user had deliberately staged, the moment a third drink
entered the rotation — there's still only one "Up next" slot by design, and
a slot someone already claimed should never be bumped by an unrelated
switch. "Served" isn't a dead end either way: the picker surfaces every
`'serving'`/`'served'` row regardless, so a drink that lost the "Up next"
spotlight is exactly as reachable as one that never had it.

---

### The "switch back" picker includes the currently-queued ("Up next") drink too
**Decision**: The picker inside the Switch dialog now merges in whatever
drink is currently staged as "Up next" (`queuedDrink`), not just the plain
history rows `getSessionDrinkHistory` returns (`status IN ('serving',
'served')` — a `'queued'` row was never included there to begin with).
**Why**: User-reported: typing into "Different drink" while the current
drink still had volume switched correctly and auto-staged the old drink as
"Up next" — but that banner lives on the main screen, and the Switch dialog
is a full-screen overlay that sits in front of it. Once the dialog was open
there was no way back to that drink without closing the dialog first, even
though the picker looked like it should be the complete answer to "switch
back to anything." Folding the queued drink into the same list (tagged
"· Up next" inline) makes the picker self-contained.

---

### Drink volume is required once a drink name is given
**Decision**: Typing a drink name without a volume no longer lets you
proceed — Start Session, the mid-session "different drink" switch, and
"queue next drink" are all disabled with an inline message until a volume
is filled in too (or the name is cleared). The Drink section as a whole is
still fully optional — this only applies once a name has been typed.
**Why**: User-reported: a name with no volume used to be accepted silently,
and the session would start with nothing for the depletion bar/remaining-mL
readout to measure against — read as a bug rather than the field being
intentionally optional. Requiring volume the moment a name exists keeps the
"skip drink tracking entirely" path available while closing the
half-filled-in gap.

---

### "Up next" is a real multi-item queue, not a single contested slot
**Decision**: `drinks.status = 'queued'` is no longer a single slot — any
number of rows can hold that status at once. `getQueuedDrinks` returns all
of them, oldest-staged first (`ORDER BY started_at ASC`); the UI renders
each as its own row with independent Switch now / Edit / Delete controls,
and only the oldest one gets the urgent "switch to?" styling once the
current drink is empty. `updateQueuedDrink(drinkId, name, volumeMl)` lets a
queued row's name/volume be corrected in place without cancelling and
re-adding it. **This supersedes the earlier "auto-requeue only if the slot
is free, else mark served" decision** — that logic existed only because a
second queued drink had nowhere to go; with no slot to contend over,
`demoteCurrentDrink` now unconditionally re-queues a drink that still has
volume (or marks it `'served'` if it doesn't), full stop.
**Why**: User-reported: with a drink already staged as "Up next," switching
away from the current drink a second time didn't add to the queue — it
silently replaced whatever was already staged, with no indication anything
was lost. Given three options (keep one slot but warn before replacing;
turn it into a real multi-item queue; leave as-is), the user chose the
multi-item queue, plus asked that each item support edit and delete
individually rather than only cancel.

---

### Queued-drink rows use icon buttons and a two-tap delete confirm
**Decision**: The "Up next" list was rebuilt from centered flex-wrapped
pills into left-aligned, full-width stacked cards. Switch now/Edit/Delete
are icon buttons (new `EditIcon`/`TrashIcon`/`SwitchIcon`, matching the
existing `BackIcon`/`HistoryIcon` stroke convention) instead of plain text
buttons. Deleting a row is now a two-tap confirm — tapping the trash icon
arms that row's "Delete?" state (Yes/No) in place; a second tap is needed
to actually delete. Switch now, Edit, or arming a different row's confirm
all disarm it, so at most one row is ever armed.
**Why**: User-reported: the delete button had no confirmation at all (a
single mistaken tap permanently removed a queued drink, with no undo —
unlike Pour/Pass, which do have one), and the row styling itself hadn't
held up once more than one item was queued — a centered pill of wrapped
text and text-buttons read fine for a single row but became cramped and
hard to scan once several were stacked. The confirm stays inline rather
than a popup/dialog, consistent with the rest of this list.

---

### "Now serving" can be edited in place too, not just queued drinks
**Decision**: The edit affordance added for "Up next" rows now also
applies to the current drink — a small Edit icon next to "Now serving"
opens the same inline name+volume form in place. The backing query,
renamed from `updateQueuedDrink` to `updateDrink`, is scoped to
`status IN ('queued', 'serving')` rather than `'queued'` only; a drink
that's already been demoted to `'served'` stays fixed, since it's past
history and may already have real pours tagged against its id.
**Why**: User-reported: there was no way to fix a misspelled drink name or
a mistyped mL on the drink actually being served — only queued ("Up next")
drinks could be corrected. Switching away and back just to fix a typo
would also wrongly re-queue/re-serve the drink and disturb its
started_at, so this needed to be a true in-place edit, not a workaround
through Switch.

---

### Only the first queued row says "Up next" — later rows show their position
**Decision**: Every row in the queue list used to say "Up next" regardless
of position. Only the oldest-staged row (`nextQueuedDrink`) says "Up next"
now; rows behind it show `#2 in queue`, `#3 in queue`, and so on by index.
**Why**: User-reported having two drinks waiting and both rows labeled
"Up next" — which is genuinely ambiguous about which one actually comes
next. The queue is already ordered oldest-first; the label just wasn't
reflecting that order.

---

### A long queue collapses behind a "+N more queued" toggle
**Decision**: Only the single most-urgent queued row (the oldest-staged
one) renders by default now. Once a second drink is queued, a "+N more
queued" pill appears below it; tapping it expands the rest in place
("Hide" to collapse again). Given three options (cap the list at a fixed
height and let it scroll; collapse to a count and expand on tap; move the
whole queue into its own separate view), the user picked collapse-and-
expand.
**Why**: Raised proactively — with the queue no longer limited to one
slot (see the multi-item-queue entry above), stacking every row inline
without bound would grow the "Now serving" card unpredictably and push
the rest of the screen down as more drinks get queued. The oldest row is
the only one that's an immediate concern anyway; everything behind it is
"later," so it doesn't need to occupy space until someone actually asks
to see it.

---

### The expanded queue floats as a dropdown instead of pushing layout
**Decision**: The "+N more queued" expanded list is now absolutely
positioned (`absolute top-full z-20`, anchored to a `relative` wrapper
around the toggle) instead of sitting inline in document flow, floating
over whatever's below it rather than displacing it. Capped at `max-h-64`
with scroll as a safety net for a long enough queue.
**Why**: User-reported: opening the expanded queue pushed TurnRing (the
turn-order circle, rendered further down the same column) down the page
every time it opened. Floating the dropdown over the rest of the screen
instead of inserting it into the flow keeps everything else's position
fixed regardless of how many rows are expanded.

---

### The "Switch" button is now labeled "Switch / Queue"
**Decision**: The trigger button next to "Now serving" and the dialog it
opens were both just "Switch", even though the dialog has always had two
separate sections — switch immediately, or queue a drink for later. Both
now read "Switch / Queue".
**Why**: User-reported the "Switch" label was misleading given the
dialog's queuing feature. Asked which exact wording to use; the user
said to just pick one rather than choose between options, so this went
with the most literal, unambiguous label rather than a shorter one that
would still require the dialog's subtext to disambiguate.

---

### The live session log shows which drink each participant poured, and every drink the session has touched
**Decision**: Two additions to the live "Session log" panel:
1. Each participant's stat row now lists the actual drink name(s) they've
   poured from this session (deduped, first-poured order), not just their
   Light/Standard/Heavy pour-size breakdown. Backed by widening
   `getSessionEvents` to `LEFT JOIN drinks` and selecting `d.name AS
   drink_name`, then collecting a per-participant `Set` of names from POUR
   events in `SessionLog.jsx`'s `buildStats`.
2. A new "Drinks" section lists every drink the session has touched —
   "Now serving", everything still queued, and anything already switched
   away from — not just the subset `getSessionDrinkHistory` exposes for
   the switch-back picker. Built client-side by merging `drinkHistory`
   and `queuedDrinks` (already both in state) rather than a new query.
   Each drink's volume is shown via a new `formatVolumeMl` helper, which
   switches to L at >= 1000mL (`1500` -> `"1.5L"`) instead of always
   showing a raw mL number.
**Why**: User-reported the app never logged which alcohol each person was
actually drinking, and the session log didn't account for alcohol that
was current or queued — only completed history. Both gaps come from the
same root cause: the data already existed (drink_id on every pour; status
on every drink row) but was never surfaced in the live session's own log.

---

### A participant's mL is split per drink, not lumped into one combined number
**Decision**: `SessionLog.jsx`'s `buildStats` now keeps a running mL total
*per drink name* per participant (`drinkTotalsByName`), not a single
combined total. `ParticipantStatBar` renders each drink the person poured
with its own `~mL`/`L` line; the single combined `~totalMl` line (now via
`formatVolumeMl`) stays below it as the grand total across every drink.
**Why**: User-reported: pouring everyone the current drink, then
switching to a different one, showed each participant's updated mL as one
combined number — no way to tell how much came from the drink before the
switch vs. the one after. This was the previous entry's `drinkNames` list
(names only, no amounts) not actually solving the problem it was meant
to — separating *how much*, not just listing *which*.

---

### Each participant's per-drink line also shows its own pour-size counts
**Decision**: Each drink in a participant's breakdown now shows its own
Light/Standard/Heavy dot-counts (same colored-dot convention the overall
per-participant bar already uses), not just its mL total. A drink's
`drinkTotalsByName` bucket keeps a `byVolume` count alongside its `ml`
running total, built the exact same way the participant-wide `byVolume`
already was.
**Why**: Asked directly whether this was worth adding, now that mL is
already split per drink — agreed it is: pour-size composition is
genuinely different information from the amount itself (a mL total alone
doesn't say whether it came from a few Heavy pours or many Light ones),
and once a participant has had more than one drink, that composition is
exactly the kind of thing that stops being obvious from the aggregate
bar above. Folded into the same per-drink line rather than a second
stacked bar, to avoid piling on more UI chrome per drink.

---

### A participant's drink list collapses behind a "+N more drinks" toggle too
**Decision**: Only the most recently poured drink shows by default in a
participant's breakdown now. Once they've had a second drink, a
"+N more drinks" toggle appears below it (local to that participant's
row); tapping it expands the rest, most-recent-of-the-earlier-ones first
("Hide" to collapse again). Given the same three options as the earlier
queue-list decision (cap-and-scroll; collapse-to-count; show only the
top 2 by volume), the user again picked collapse-to-count, for
consistency with the queue.
**Why**: Raised proactively — with mL and pour-size now broken out per
drink (two prior entries), a participant who'd had several different
drinks would stack an increasingly tall block in an already-compact,
height-capped panel. The same fix already proven for the queue list
applied directly here.

---

### Fix: the default-shown drink was the first one poured, not the current one
**Decision**: `ParticipantStatBar`'s default-shown drink (before the
previous entry's "+N more drinks" toggle is expanded) is now
`stat.drinkTotals[0]`, not `stat.drinkTotals[stat.drinkTotals.length - 1]`.
**Why**: User-reported the collapsed view showed the drink they'd poured
*first* all session, not whichever they were *currently* on. Root cause:
`getSessionEvents` orders events newest-first (`ORDER BY timestamp DESC`),
so when `buildStats` iterates that list, a drink's name is inserted into
`drinkTotalsByName` on its *most recent* pour, not its earliest — a plain
object's insertion order therefore comes out newest-drink-first, not
first-poured as the comments (now corrected) had assumed. Taking the
*last* array entry as "the current drink" was picking the oldest one
instead.

---

### The Activity log now names which drink was poured
**Decision**: `ActivityFeed.jsx`'s POUR line gained `· <drink name>` when
`event.drink_name` is present, appended after the pour-size label (e.g.
"Juan poured (Standard) · Tanduay"). Omitted entirely for a session that
never used drink tracking (`drink_name` is null), so no row grows a
stray " · " for nothing.
**Why**: User-reported the Activity log "didn't even log it properly" —
every other part of the session log (per-participant breakdown, the
Drinks section) now names drinks and splits mL/pour-counts per drink, but
the raw chronological Activity feed, shared between the live session and
HistoryDetail's past-session view, still only ever said "poured
(Standard)" with no way to tell which drink that pour came from.

---

### Fix: a re-queued drink silently vanished from Session History
**Decision**: `getSessionDrinks` no longer filters by status at all —
every drink row the session ever created is included in a past session's
"Drinks" log now, regardless of what status it ended in. `HistoryDetail`
labels each one by what actually happened to it (`drinkStatusLabel`):
"Serving when ended", "Served", "Served, then re-queued" (status
`'queued'` with real POUR events against it), or "Queued, never served"
(status `'queued'`, no pours at all) — and shows each drink's remaining
volume (`remainingForDrink`, the same declared-minus-poured formula the
live session uses, computed from the already-loaded past-session
`events`) alongside its declared volume, both through `formatVolumeMl`.
**Why**: User-reported Session History "didn't record all the drinks
from current to queue... it just records the last alcohol drink." Root
cause: `getSessionDrinks` filtered to `status IN ('serving', 'served')`
on the old assumption that `'queued'` only ever meant "staged, never
touched." That assumption broke once `demoteCurrentDrink` started
re-queuing (not serving) a drink switched away from while it still had
volume left (app/drink-switchback) — a drink genuinely poured from
earlier in the session could land back in `'queued'` and then silently
disappear from history the moment the session ended before it was
promoted again.

---

### History's Drinks section becomes a small-multiples bar chart
**Decision**: Each drink with a declared volume now gets a thin
horizontal bar — poured mL filled left-to-right against the declared
volume as the baseline — stacked oldest-first (small multiples, one bar
per drink, read top-to-bottom as reading forward through the session).
Reuses the live session's own depletion-bar convention exactly (same
track/fill markup, same ember = "has volume left" / maroon = "empty"
coloring from ActiveSessionScreen) rather than inventing a new visual
language for history. Every figure (poured, declared, remaining) stays
as a direct text label alongside the bar — color is never the only way
to read the amount. A drink with no declared volume has no baseline to
bar against, so it falls back to the plain status line with no
poured/declared figure.
**Why**: User-reported the Drinks section's UI/UX "doesn't look good"
and asked for a graph, since it's a history view. A small-multiples bar
chart is the right form here — magnitude comparison (poured vs.
declared) across a set of categorical rows (drinks), not a trend over
time or a single headline number — and reusing the live view's existing
color/track convention keeps history visually consistent with the live
session instead of introducing a second, unrelated chart language.

---

### Fix: History's drink bar should drain (remaining), not fill (poured)
**Decision**: The just-added History bar now fills with *remaining*
volume and drains as more gets poured — `widthPct = remaining / declared`
— instead of filling up with the poured amount. Matches the live
session's own "Now serving" depletion bar exactly (`barWidthPct =
remainingMl / declared` in ActiveSessionScreen).
**Why**: Asked directly which direction was more user-friendly. The
first version filled up with poured amount, which was consistent with
nothing — not the live bar, which already drains. A draining gauge is
also the more familiar convention on its own (fuel/battery indicators
drain, not fill, as they're used up), and "how much is left" is closer
to the question a drink log actually answers than "how much is done".
Matching the live bar's direction means a drink's bar behaves the same
way whether the session is happening now or being looked back on,
instead of requiring a different mental model for each.

---

### The Back button on Session History pages is sticky now
**Decision**: `HistoryList` and `HistoryDetail` both pull their Back
button into its own `sticky top-0 z-10` bar, bled to the page's real
edges (`-mx-6 -mt-6`, re-padded) and painted with a solid `bg-ink` so
scrolling content doesn't show through underneath it. The big title
stays in normal flow below it (not also sticky) — a compact pinned
button reads as the familiar mobile pattern, and keeping the title
scrolling avoids permanently reserving extra vertical space just to
keep one button in view.
**Why**: User-reported that on a long session list (or a session with a
lot of Drinks/Activity-log entries), scrolling made the Back button
disappear along with the rest of the header — both screens are a single
unbounded scrolling page with no separate scroll container, so there
was previously nothing keeping the button in view.

---

### Optional, mid-session-settable turn timer with a buzzer
**Decision**: A new per-turn countdown, off by default, toggled on and
set via a small control right next to TurnRing (not at Start Session —
the user explicitly wanted it settable mid-session too). Presets only
(10s/15s/30s/60s/Off), no free-form input. On expiry: a synthesized
two-beep buzzer (Web Audio, no audio asset) plus the control itself
flashing maroon with "Time's up!" — nothing is forced; Pass and Pour
both keep working exactly as before and after expiry. The preset picker
is an absolute-positioned dropdown (same floating-over-rather-than-
pushing-layout pattern as the queue's own "+N more queued" dropdown),
so opening it never nudges TurnRing. Given explicit options via
AskUserQuestion, the user chose buzzer+flash-only over auto-Pass,
presets over free input, and a new control near the turn ring over
folding it into the participant manager sheet.
**Why**: User-asked-for, framed as wanting the session to "look more
intense," not as a real house rule to enforce — so this follows the
same soft-signal, never-force philosophy already established for the
pass-limit house rule (see useTurnManager's doc comment) rather than
auto-advancing the turn.

## mL/L display: manual toggle instead of per-value auto-switching
`formatVolumeMl` used to decide mL vs L for itself per value (>= 1000mL became L),
so a list of several drinks could show some rows in mL and others in L with no way
for the person to pick one and have it stick. User feedback: "I think it would be
best if you turn the mL and L into a toggle for better UX."

Replaced the auto-switching with an explicit `unit` param (`formatVolumeMl(ml, unit)`)
and a small shared toggle (`VolumeUnitToggle`, mL/L pill) backed by a tiny
localStorage-persisted store (`useVolumeDisplayUnit` in volumeUnits.js) — not React
context, since the point is one switch every volume display reads from, without
threading a prop through App.jsx and multiple layers of children. Flipping it in one
place (live SessionLog's Drinks header, or History's Drinks header) updates every
other mounted screen immediately, and the choice survives a reload via localStorage.

"L" mode always converts, even for small values (e.g. 150mL -> "0.15L"), rather than
only kicking in above 1000 — the point of switching to L view is consistency across
the whole list, not just hiding big numbers. Wired into the three places a drink's
volume appears: live SessionLog's Drinks list, ParticipantStatBar's per-drink/total
mL, and HistoryDetail's Drinks bar chart labels.

Verified: rolldound syntax check on all 5 touched files, full `vite build` (8.06s),
grepped the built bundle for the new localStorage key, "Volume unit" aria-label, and
aria-pressed attribute to confirm it shipped, and hand-traced `formatVolumeMl` in an
isolated node script for both units across small/large/round values.

## mL/L toggle: fix narrow-viewport overflow
User report: "when I'm using the phone view the toggle overflow it's not
responsive." The "Drinks" heading + VolumeUnitToggle row used `flex
items-center justify-between`, no wrap — on a narrow phone width, with
this row nested inside several layers of horizontal padding (the screen's
own padding plus the Drinks section's own p-4), the combined width of the
heading text and the non-shrinking toggle pill could exceed the available
width, and a non-wrapping flex row doesn't shrink text below its content
size by default, so it overflowed the container instead of adapting.

Fix: added `flex-wrap` (plus `gap-x-3 gap-y-1.5` replacing the single
`gap-3`) to both header rows (SessionLog's live Drinks header,
HistoryDetail's past-session Drinks header) — on a width too narrow for
both items on one line, the toggle now drops to its own line below the
heading instead of forcing horizontal overflow/scroll.

Verified: rolldown syntax check on both touched files, full `vite build`,
grepped the built CSS for the `flex-wrap` utility to confirm it shipped.
Actual phone-width rendering still not independently confirmed (no live
browser this session) — worth a quick look on the user's device.

## Fix: Start Session "Drink" row overflow on phone width (mL/L input toggle)
User's screenshot showed this is a different control than the display
toggle fixed above — it's the pre-existing mL/L *input*-unit picker
(`VolumeInput`) next to the drink name field on Start Session, clipped
off the right edge of the phone screen. Root cause: the row (`drink name`
flex-1 input + `VolumeInput`'s fixed-width number field and toggle) used
a plain `flex gap-2` with no wrap — on a narrow phone the combined
minimum width exceeded the available space and nothing in the row was
allowed to drop to a second line, so it just overflowed past the screen
edge.

Fix: `flex gap-2` -> `flex flex-wrap gap-2`, name input given
`min-w-[140px]` (a sane floor instead of shrinking arbitrarily small),
`VolumeInput` given `shrink-0` so it moves to its own line as one unit
rather than squeezing. Applied to the same spot on Start Session
(ParticipantList.jsx) and, as a consistency/safety pass, the two
matching but not-yet-reported rows in ActiveSessionScreen's switch/queue
dialogs (switch-drink-volume + Log button, queue-drink-volume + Queue
button) — same `flex gap-2`-without-wrap pattern, same risk on a narrow
phone, fixed the same way before they got reported too.

Verified: rolldown syntax check on both touched files, full `vite build`.
Still unconfirmed on an actual phone — the original report came from the
user's own screenshot, so a follow-up screenshot/confirmation is the real
verification here.

## Remove the mL/L toggle button from the live session; keep History's
User: "I want you to remove the toggle at the mid-session that's not what
I mean." The mL/L display toggle added earlier had been placed in two
spots — live SessionLog's Drinks header and HistoryDetail's Drinks
header — but the user only wanted one. Removed the visible
`VolumeUnitToggle` button from the live/mid-session Drinks panel;
HistoryDetail keeps its toggle.

The live panel still renders every volume in whatever unit the toggle in
History is currently set to (it still reads `useVolumeDisplayUnit`'s
shared value) — it just no longer offers its own control to change it
mid-session. Switching it from History affects both screens, same as
before.

Verified: rolldown syntax check, full `vite build`.

## Fix: turn timer buzzed immediately on first enable
User report: "I noticed the bug on the timer when I turn it on for the
first time of the session it ring right away."

Root cause: `useTurnTimer`'s ticking effect decided "expired" with
`secondsLeft <= 0`. The moment the timer is turned on (durationSeconds:
null -> e.g. 30), React re-renders with the new durationSeconds but
`secondsLeft` still holds its previous value — `null`, since the timer
had been off. The ticking effect reruns on that same render (durationSeconds
is one of its deps) *before* the separate reset effect has applied the
real starting value, so it evaluated `null <= 0`, which JS coerces to
`0 <= 0` — true — and called `setExpired(true)` (-> buzzer) before any
actual counting happened. Same race applies turning the timer off and
back on mid-session, not just the very first time, since turning it off
resets secondsLeft back to null too.

Fix: added `|| secondsLeft == null` to the ticking effect's early-return
guard, so a not-yet-initialized countdown is treated as "not ready" rather
than "expired". The reset effect's own update then makes the ticking
effect rerun with the real value.

Verified: hand-traced the exact transition (secondsLeft=null,
durationSeconds=30) in an isolated node script confirming the old code
produced EXPIRE and the fixed code produces "skip (not ready)", plus the
normal cases (mid-countdown, real zero, fully off) still behave
correctly. rolldown syntax check + full vite build.

## Mid-session "Start tracking a drink" (gap found via user testing)
User: "when I'm at the Mid-session and I forgot to enter a drink at the
start what should I do?" Until now there was genuinely no way — every
drink-tracking UI ("Now serving", Switch/Queue, the Drinks log) is gated
behind `currentDrink`, which only ever gets set from Start Session's
optional Drink field. Skipping it meant no way back in short of ending
the session and starting a new one (losing turn history).

Added a small form, shown only when `currentDrink` is still null (i.e.
exactly the gap case), in the same spot the "Now serving" panel would
otherwise occupy: a drink name + VolumeInput (mL/L), same "name without
a volume stays blank" validation every other optional drink field in
this app already uses. Submits through a new `handleStartDrinkSubmit`,
which calls the existing `addDrink(sessionId, name, volumeMl)` — already
defaults to status `'serving'` and already no-ops its
`demoteCurrentDrink` call when there's nothing to demote — so the new
drink becomes "Now serving" immediately, and the rest of the app (Drinks
log, per-participant breakdown, History) picks it up with zero other
changes, since none of that code cared *how* a drink became current,
only that it did.

Verified: rolldown syntax check, full `vite build`, grepped the built
bundle for the new form's copy to confirm it shipped. Read
`demoteCurrentDrink`'s source directly to confirm its `if (!current)
return` guard makes it a safe no-op in this exact case (no current drink
yet) rather than assuming.

## Fix: pours made before "Start tracking a drink" didn't count against it
User: "...when I enter the drink the bar is still complete eventhough I
already pour the drink and the portion of the alcohol has already
reduced." A real follow-on from the gap fixed above: a POUR logged while
`currentDrink` was still null gets `drink_id = NULL` (see `logEvent`'s
`drinkId` param / `currentDrinkIdRef.current` in ActiveSessionScreen).
`remainingForDrink`'s formula is "declared volume minus every POUR
tagged with this drink's id", so once a drink was declared after the
fact, those earlier untagged pours had nothing to attach to and the new
drink's bar/remaining showed completely full, ignoring real pours that
had already happened.

Those pre-existing untagged pours *were* this drink — there was only one
thing being poured all along, the person just hadn't told the app its
name/volume yet — so this is backfilling when something was logged, not
rewriting what happened. Added `backfillUntaggedPours(sessionId, drinkId)`
in sessionQueries.js: `UPDATE events SET drink_id = ? WHERE session_id = ?
AND type = 'POUR' AND drink_id IS NULL`. Wired into
`handleStartDrinkSubmit` right after `addDrink` resolves (using the new
drink's id), followed by `refreshEvents()` so the client-side `events`
state ActiveSessionScreen's own `remainingForDrink` reads picks up the
retagged rows immediately.

Scoped to `session_id` + still-NULL `drink_id` only, so it can never
touch a pour that was already correctly tagged against an earlier
(switched-away-from) drink — only genuinely orphaned pours from before
any drink existed get claimed.

Verified: rolldound syntax check on both touched files, full `vite
build`, grepped the built bundle for the backfill SQL fragment to
confirm it shipped, and hand-traced the exact before/after scenario in
an isolated node script (remaining stuck at full pre-backfill, correctly
dropped to declared-minus-poured after).

## Revert: mL/L manual toggle removed entirely
User: "let's move to the Session History I noticed the toggle is still
there I want you to remove it." After already pulling it from the live
session on the prior request, this removes the last remaining instance
(History's Drinks header) too — meaning no control is left anywhere, so
rather than leave a dead `useVolumeDisplayUnit`/localStorage store with
nothing to drive it, this reverts the feature entirely back to its
original pre-toggle behavior.

`formatVolumeMl` is back to its original single-argument, auto-switching
form (>= 1000mL displays as L, otherwise mL — no `unit` param). Deleted
`VolumeUnitToggle.jsx` and the `useVolumeDisplayUnit`/localStorage store
from `volumeUnits.js` entirely (dead code with its toggle button gone
from every screen). Reverted the three call sites back to their
pre-toggle form: HistoryDetail.jsx, SessionLog.jsx, ParticipantStatBar.jsx.

Verified: rolldown syntax check on all 4 touched/removed files, full
`vite build`, grepped the built bundle to confirm no trace of the old
toggle (localStorage key, "Volume unit" aria-label) remains.

## History list: icon tile for unnamed sessions
User: "...I noticed a lot session history is listed and all I saw is a
text of the date and the time and the participants but ... it doesn't
look good on UI & UX I think it would be cleaner to use an icon when the
session has no name right?"

Most sessions skip naming, so a long history list was mostly rows of
near-identical date/time text with nothing to anchor the eye per row — a
named session doesn't have this problem since the name itself is what
catches the eye scanning down the list. Added a small round icon tile
(reusing `HistoryIcon`, already this app's "a past session" glyph — the
empty state and the History nav button both use it) as a leading element,
shown only on rows where `s.name` is falsy, so named sessions are
untouched.

Verified: rolldown syntax check, full `vite build`.

## History list: separate date/time icons, smaller "modern" row
User follow-up: "I think it would be best if there is a date and a time
icon on it and reduce the font size make it modern."

Split the single combined `formatDate` into `formatDateOnly`/
`formatTimeOnly` and built a small `SessionDateTime` component: a
CalendarIcon next to the date, HistoryIcon's existing clock face next to
the time (reused rather than drawing a near-duplicate clock glyph), both
at `text-[11px]` — smaller than the old plain date string. Always
rendered now (previously only shown as a subline for named sessions,
folded into the primary text for unnamed ones) — a name, when present,
stays the bold primary line; the date/time row sits underneath it either
way, so both named and unnamed rows now share the same compact
icon+text treatment instead of one looking "modern" and the other
looking like plain text.

Added `CalendarIcon.jsx` (new), reused the existing `HistoryIcon` for
the time half rather than adding a redundant clock glyph.

Verified: rolldown syntax check on both touched/new files, full `vite
build`, grepped the built CSS for the new `11px` font-size utility to
confirm it shipped.

## History list: drop the per-row icon badge, icon instead of "participants"
User follow-up: "remove the big time icon at the right side and put a
icon to the participants remove the 'participants' and put an icon on
it." (Confirmed via a quick clarifying question which icon was meant:
the round clock-icon badge added for unnamed sessions, not the small
clock inside the date/time line.)

Two changes to the History row:
- Removed the `h-9 w-9` round HistoryIcon badge that showed on unnamed
  sessions — the per-row date/time line (added last change) already
  carries its own small clock icon, so the bigger badge was now
  redundant on top of it.
- Replaced the "`N` participant(s)" text label with a `PeopleIcon` +
  bare count (reused the existing PeopleIcon already used elsewhere in
  this app, e.g. the People nav button) — matches the icon-led style the
  date/time row already established, and takes less width.

Verified: rolldown syntax check, full `vite build`.

## History list: bump the date/time text back up
User: "Now I think the font is too small." The prior pass went to
`text-[11px]`, which read as too small in practice. Bumped the
date/time line to `text-xs` (12px, Tailwind's smallest named step
rather than another arbitrary value) and its two icons from `h-3 w-3` to
`h-3.5 w-3.5` to match — keeps the icon-to-text proportion from the
previous pass instead of getting text-heavy relative to tiny icons.

Verified: rolldown syntax check, full `vite build`.

## History list: date/time text bumped to text-sm; confirmed name already shows
User: "make it big and also if the session has a name put a name on it."
Bumped the date/time line again, this time to `text-sm` (14px, same size
already used for the participant count and the Back button) with its
icons up to `h-4 w-4` (the app's default icon size everywhere else) —
now matches the rest of this row's secondary text/icons instead of
introducing its own smaller scale.

The "put a name on it" half was already true going into this change — a
named session's `s.name` has always been queried (`getSessionHistory`'s
SQL selects `s.name`) and rendered as the bold primary line above the
date/time subline since the first icon-tile pass. No code change needed
there; left as-is after re-checking both the query and the render path.

Verified: rolldound syntax check, full `vite build`. Confirmed via code
read (not assumption) that getSessionHistory already selects `s.name`
and HistoryList already conditionally renders it.

## History list: icon next to the session name
User: "at the name of the session put an icon also do you think it would
look modern?" Added a new `TagIcon` (price-tag/label glyph) in front of
a named session's title — matches the icon-led pattern the rest of the
row already has (CalendarIcon+date, HistoryIcon+time, PeopleIcon+count),
so every piece of info in a History row now has its own icon instead of
the name being the one plain-text holdout.

Verified: rolldown syntax check on both touched/new files, full `vite
build`.

## History list: swap the name icon (price-tag -> bookmark)
User: "change the icon of the name session it doesn't feel right." The
price-tag-shaped `TagIcon` likely read as commerce-coded for what's just
"this session has a title". Replaced with a `BookmarkIcon` (ribbon
shape) — the more familiar "this one's been named/marked" symbol —
deleted `TagIcon.jsx` since it had no other callers.

Verified: rolldown syntax check on all touched/new/removed files, full
`vite build`, grepped for stray `TagIcon` references (only the removal
note in BookmarkIcon's own comment, no code references left).

## History list: swap the name icon again (bookmark -> sparkle)
User: "change the icon again" (no specific reason given this time).
Swapped `BookmarkIcon` for a new `SparkleIcon` (four-point star) — a
flourish next to a title rather than a functional "filed/marked" symbol,
closer to what a session's own chosen name actually is. Deleted
`BookmarkIcon.jsx` since it had no other callers.

If this one still isn't right, worth asking what specifically feels off
(too playful, too small, wrong metaphor entirely) rather than swapping
blind a third time.

Verified: rolldound syntax check on all touched/new/removed files, full
`vite build`, grepped for stray `BookmarkIcon` references (only the
removal note in SparkleIcon's own comment).

## History list: swap the name icon again (sparkle -> party popper)
Third icon swap on this spot. This time asked instead of guessing blind
again: first what was wrong (answer: "wrong meaning/metaphor"), then
what concept it should actually be (answer: "a celebration/party vibe",
matching how sessions actually get named in practice). Replaced
`SparkleIcon` with a new `PartyIcon` (party popper/confetti). Deleted
`SparkleIcon.jsx` since it had no other callers.

Verified: rolldound syntax check on all touched/new/removed files, full
`vite build`, grepped for stray `SparkleIcon` references (only the
removal note in PartyIcon's own comment).

## History list: party icon sizing (concept was already right)
User: "change again" — asked what specifically was wrong this time
rather than swapping the icon blind again. Answer: not the concept, not
rendering — just "too small / hard to see". Bumped `PartyIcon` from
`h-4 w-4` to `h-5 w-5`, keeping CalendarIcon/HistoryIcon/PeopleIcon at
their existing sizes since those weren't flagged.

Verified: rolldown syntax check, full `vite build`.

## History list: name icon goes mood-neutral (party popper -> quote mark)
User: "sometimes the session is not a party it's just a chill drinking
session." The party-popper concept picked two turns ago assumed every
named session is a celebration — a fair miss, since a session can be
named anything ("Jojo's Birthday", but just as easily "Friday chill",
"Office night out", etc). Swapped `PartyIcon` for a new `QuoteIcon`
(small quotation marks) — mood-neutral, reads as "this is a title
someone gave it" without implying what kind of occasion it was. Deleted
`PartyIcon.jsx` since it had no other callers.

This closes the loop on four icon swaps at this one spot (TagIcon ->
BookmarkIcon -> SparkleIcon -> PartyIcon -> QuoteIcon) — each time asking
what was actually wrong once "just change it" stopped being specific
enough to act on confidently.

Verified: rolldound syntax check on all touched/new/removed files, full
`vite build`, grepped for stray `PartyIcon` references (only the removal
note in QuoteIcon's own comment).

## History list: name icon, 5th swap (quote mark -> hashtag)
User: "It doesn't fill [feel] like it thought." Asked what to do next
rather than guess again; answer: "I think a tag would do but not the
common tag" — a tag concept, but explicitly not the first attempt's
price-tag/ticket shape. Swapped `QuoteIcon` for a new `HashtagIcon` (#)
— the other common meaning of "tag" in modern UI (social-media labels),
without the price-tag's commerce read. Deleted `QuoteIcon.jsx`.

## History detail header: icon-led, matching the list
User: "now let's move to the preview of the history put an icon on it" —
the HistoryDetail screen (what you land on tapping a session in the
list) still had a plain-text header (title, date subline, participant
subline) while the list it's reached from now has calendar/clock/
people/hashtag icons for the same three pieces of info. Brought the
detail header up to the same treatment: HashtagIcon before a session
name, CalendarIcon before the date subline, PeopleIcon before the
participant count (also dropped the "participant(s)" word here too, same
as the list's own change, for consistency between the two screens).

Verified: rolldown syntax check, full `vite build`.

## History detail: fixed the gap where an unnamed session's title had no icon
User: "I noticed you only put an icon to those session that has name
what if that session has no name?" Correct catch — the h1's icon was
gated on `detail.session.name` existing, but when there's no name the
h1 falls back to showing the date itself, and that fallback got no icon
at all. Now picks HashtagIcon when a name is actually shown, CalendarIcon
when the date fallback is what's shown instead — the icon always matches
what the h1 is actually displaying.

Verified: rolldound syntax check, full `vite build`.

## History detail: separate time icon alongside the date icon
User: "you didn't put the time icon on it." `formatDate` bundled date+time
into one string, so only one icon (CalendarIcon) could reasonably go in
front of it — the time half had nothing of its own, unlike HistoryList's
rows, which already split date and time with separate icons.

Split `formatDate` into `formatDateOnly`/`formatTimeOnly` (same as
HistoryList) and built a local `HistoryDateTime` component pairing each
with its own icon (CalendarIcon / HistoryIcon's clock face). Used for:
the named-session subline (now both date and time get icons, not just
date), and the unnamed-session h1 itself, which now *is* the icon-led
date/time line (at title size) instead of one calendar icon in front of
a combined string.

Verified: rolldown syntax check, full `vite build`. Confirmed `formatDate`
(the combined version) is still used elsewhere in this file (the
per-drink Drinks list rows) so it was kept, not removed.

## New: swipe-to-delete on History list rows
User request: swipe a session row to reveal a delete button (not an
instant delete on swipe), tapping that button opens a confirm dialog,
and the swipe itself should animate smoothly.

**Storage**: added `deleteSession(sessionId)` in sessionQueries.js. No
`ON DELETE CASCADE` exists on these tables (db.js's schema uses plain
`REFERENCES`, foreign_keys pragma never enabled), so it deletes in
dependency order by hand: `events` and `drinks` (both reference
`session_id` directly), then `participants`, then `sessions` itself
last.

**Gesture**: `SwipeableSessionRow` in HistoryList.jsx — raw pointer
events (pointerdown/move/up/cancel), no gesture library (none installed,
and this gesture is simple enough not to need one). The first ~6px of
movement locks an axis: horizontal keeps tracking the drag and clamps it
between 0 and `-SWIPE_REVEAL_PX` (76px, the delete button's width);
vertical abandons the gesture immediately so a normal vertical scroll
through the list is never fought over mid-scroll. Only one row's delete
button can be open at a time (`openSwipeId` lives in the parent list,
not per-row) — opening a new one via drag or confirming/cancelling a
delete closes whichever was open. Releasing a drag snaps to fully open
or fully closed based on whether it crossed the halfway point
(-38px) — verified the snap math and clamping in an isolated node
script before wiring it up. The row's `transform` has no CSS transition
while actively dragging (1:1 finger tracking) and a 240ms
`cubic-bezier(0.22, 1, 0.36, 1)` ease-out transition for the snap once
released — the "smooth animation" the request asked for. A `moved` flag
suppresses the row's own tap-to-open handler right after a drag release,
so releasing a swipe never also opens HistoryDetail.

**Confirm dialog**: swiping only *reveals* delete, never performs it —
tapping the revealed trash icon opens a modal ("Delete this session?
Permanently deletes <name/date> and everything in it — participants,
pours, drinks. This can't be undone.") with Cancel/Delete. Only
`handleConfirmDelete` actually calls `deleteSession`.

**State after delete**: added `removeSession(id)` to useSessionHistory.js
— a local optimistic filter, deliberately separate from `refresh()`,
since `refresh()` flips `loading` back to true for its local-read phase
and would flash the skeleton list back in right after a delete, undoing
the point of a smooth swipe-to-delete interaction.

Verified: rolldown syntax check on all 3 touched/new files, full `vite
build`, grepped the built bundle for the dialog copy, the swipe hint
text, and the exact easing curve string to confirm they shipped, and
hand-traced the drag/snap/clamp math (open/close thresholds, clamping
past the max reveal) in an isolated node script before trusting it.
Actual on-device touch feel (gesture responsiveness, whether `touch-action:
pan-y` fully prevents scroll-fighting on a real phone) is not something I
can verify from here — worth trying on your device before relying on it.

## History detail: delete button in the overview, matching the list
User: "inside the overview of that history session put a delete feature
also" — the swipe-to-delete added to HistoryList only covers the list;
a single session's own detail/overview screen had no way to delete it
without going back to the list first. Added a plain "Delete" button
(TrashIcon + label) to the sticky header bar, next to Back — no swipe
gesture here since this screen shows one session, not a list of rows to
swipe through.

Same confirm-dialog copy and shape as HistoryList's own (deliberately
duplicated inline rather than extracted into a shared component yet —
both are small and this keeps each screen self-contained for now).
Confirming calls the same `deleteSession(sessionId)` and then `onBack()`
— navigates back to the list rather than trying to render a detail view
for a session that no longer exists; the list remounts and re-fetches on
that navigation, so it reflects the deletion immediately with no extra
wiring needed.

Verified: rolldound syntax check, full `vite build`, grepped the built
bundle for the dialog copy to confirm it shipped (now appears twice —
once for each screen's own copy of the dialog).

## Resume a past session from History
User: "What if I want to continue on that session what should I do?" —
there was no way to pick a past session back up; ending a session was
final. Added a "Resume session" button to HistoryDetail's overview,
right below the header, shown whenever that screen is reachable with an
`onResume` handler.

What it does: `getSessionForResume(sessionId)` loads the session row
plus its participants (id, name, person_id) straight from the DB.
`resumeSession(sessionId)` then sets `ended_at = NULL` on that session,
un-ending it. App.jsx's `handleResumeSession` wires the two together:
loads the session's exact participant rows via the new
`loadParticipants()` passthrough in `useParticipants` (a raw
`setParticipants`, deliberately bypassing `addParticipant`/etc. so the
original DB ids and person_id links are preserved rather than
re-created), restores the session's name, points `sessionId` back at the
resumed session, and switches to the session screen — same session,
same participants, continuing where it left off.

Decided without a time limit on which sessions can be resumed (any past
session, however old, can be resumed) — the user confirmed building the
feature but didn't weigh in on a cutoff, and a hard age limit felt like
an arbitrary restriction to bake in without being asked for it. Easy to
add later if it turns out stale sessions showing a Resume button is
confusing in practice.

Known limitation: pass limit can never be restored on resume, because it
has never been persisted anywhere — `sessions` has no `pass_limit`
column, it only ever lived in App.jsx's in-memory state. A resumed
session always comes back with no pass limit set (`passLimit: null`),
even if the original session had one. Fixing that would need a schema
migration to add the column; flagging it here rather than quietly
pretending it's handled.

New file: `src/shared/components/PlayIcon.jsx` — solid play-triangle
glyph, same stroke/fill convention as the rest of the icon family.

Verified: rolldown syntax check on all 6 touched/new files
(`sessionQueries.js`, `useParticipants.js`, `App.jsx`,
`HistoryScreen.jsx`, `HistoryDetail.jsx`, `PlayIcon.jsx`), full `vite
build`, grepped the built bundle for the "Resume session" button copy to
confirm it shipped. Not verified: actual on-device feel of resuming
mid-pour, and whether users find a Resume option on very old sessions
useful or confusing — worth watching for real usage before deciding on a
time cutoff.

## People: confirm before removing, and fixed deleted people coming back
User: "I noticed when I tried to delete some participants when I click
the 'x' button there's no warning on it and also I noticed people that I
delete coming back why is that?" — two separate bugs on the roster
screen.

**No confirm dialog.** The ✕ button called `deletePerson` straight away,
no second step — unlike every other destructive action in the app
(session delete on both History screens), which only *arms* on the
first tap and needs a confirm dialog to actually act. Brought People in
line: ✕ now opens the same warning-dialog shape asking "Remove this
person?", and only confirming there calls `deletePerson`.

**Deleted people coming back.** Root cause: `deletePerson` only ever
removed the local SQLite row. The Supabase `people` row (if that person
had synced before, e.g. created on a previous install or pushed earlier
in the session) was untouched. `pullPeople` (pull.js), which runs on
every `pullSessions()` call, re-inserts any remote row whose id isn't
already present locally — so the very next pull saw that same remote
row as "missing" and brought the deleted person right back. This can
fire surprisingly often since `pullSessions` runs wherever History is
opened, not just on first launch.

Fixed with a tombstone: a new local-only `deleted_people(id,
deleted_at)` table (added to db.js's SCHEMA — no migration needed, it's
a brand-new table so `CREATE TABLE IF NOT EXISTS` covers every install).
`deletePerson` now writes a tombstone row for the id *before* anything
async, so the delete sticks even fully offline. `pullPeople` excludes
any tombstoned id from what counts as "missing", so it's never
reinserted again, regardless of whether the remote row still exists.
`deletePerson` also makes a best-effort attempt to delete the row from
Supabase directly (wrapped in try/catch, failure swallowed) — this
isn't what makes the fix work on this device, it's just housekeeping so
a reinstall or another device doesn't see a "deleted" person reappear
either; the tombstone alone is what guarantees this device never
resurrects it.

Deliberately did not add a queued/retry mechanism for the remote delete
(no `people_deletes_pending` push table, say) — a failed one-shot remote
delete just means a stale row lingers in Supabase for a person this
device has already fully forgotten locally; harmless, and adding a
proper delete-sync queue felt like solving a problem nobody's hit yet.
Worth revisiting if multi-device roster sync becomes a real workflow.

Verified: rolldown syntax check on all 4 touched files (`db.js`,
`peopleQueries.js`, `pull.js`, `PeopleScreen.jsx`), full `vite build`,
grepped the built bundle for the new dialog copy and the
`deleted_people` table name to confirm both shipped. Not verified: the
Supabase-delete-fails-silently path (never actually simulated a network
drop mid-delete), and whether the tombstone table should ever be pruned
(right now it only grows — fine at roster scale, but flagging it).

## App display name: "Lasenggo" (dropped "3000")
User: "I think it would be best if you turn..." → eventually "I think
let's name the app Lasenggo" — after discussing why "Lasenggo 3000"
didn't feel right as the *app's* name specifically.

**Scope of this change**: "Lasenggo 3000" stays the project/product name
for the overall system (hardware + app together) — it's still the title
in CONTEXT.md, PRD.md, CLAUDE.md, the repo name, and (per CONTEXT.md's
own terminology table) the BLE advertised device name stays
`Lasenggo3000` with no space, since that's the physical device
identifying itself, not the app. Only the *app's own* display identity —
what someone sees as the app name, the page title, and the in-app
header on the Participants screen — changes to just "Lasenggo." The
mock sci-fi "3000" numbering reads fine for a gadget on the table; on a
phone home screen or app-switcher, it was long and a little silly in a
way that didn't match the rest of the UI's tone.

Changed in four places: `capacitor.config.ts`'s `appName` (what Android
shows as the installed app's name), `index.html`'s `<title>` (browser
tab / PWA title), `android/app/src/main/res/values/strings.xml`'s
`app_name` and `title_activity_main` (Android's own app label and
activity title — these are source files, separate from the generated
`android/app/src/main/assets/...` build output which regenerates on the
next native build, not touched directly), and the big `<h1>` header at
the top of `ParticipantList.jsx` (the first thing anyone sees on
opening the app).

Verified: rolldown syntax check on `ParticipantList.jsx`, full `vite
build`, grepped the built bundle and confirmed zero remaining instances
of "Lasenggo 3000" and exactly the expected "Lasenggo" in the title/
header. Not verified: the native Android app icon label (strings.xml
drives it, but actually seeing it update requires a real Android build,
not just the web `vite build` done here).

## App icon: shot glass in a ring, ink background
User opened the icon topic ("Now let's move to the Icon for this app we
didn't talk about it yet") — the launcher icon, favicon, and adaptive-icon
layers were all still Capacitor/Android Studio's untouched defaults (a
generic teal-grid background, the stock Android robot-face foreground, a
purple Vite-blob favicon) — never customized since the project scaffold.

**Concept, chosen through a few rounds of visual iteration** (mocked up
live in an artifact rather than generating final assets blind, since a
wrong guess means redoing every density): a small shot glass at the
center of a ring of six dots. This is CONTEXT.md's own description of
tagayan drawn directly — "one shared glass passed around a circle" — and
reads clearly even shrunk to a 40px home-screen icon. Earlier passes
tried a fancier glass (open rim ellipse, waisted/flared base, wall
highlight, bubbles) but the user correctly called it out as reading like
"a common cup" rather than a shot glass; a reference image they shared
settled it — a plain rounded taper (wider top, narrower base) with a
thin "cut line" near the bottom marking the foot is instantly
recognizable as a shot glass, and fancier detail was actively hurting
recognizability, not helping it. Final pass also removed the liquid
fill per request — the icon shows an empty glass, not a filled one.

**Background**: ink (`#191310`) with the ember (`#e98a2e`) glass+ring,
not the reverse (ember background, ink subject). Matches the app's own
"Night Market Circuit" dark theme exactly — opening the app feels like
continuing the icon rather than switching color worlds — and a thin
ember line on dark reads as a small glowing accent rather than a flat
block of solid orange across the whole icon.

**What changed, concretely**:
- `public/favicon.svg` — full icon (rounded-square ink background +
  ember glass/ring) replacing the default Vite purple-blob SVG.
- `android/app/src/main/res/values/ic_launcher_background.xml` — adaptive
  icon's background color changed from the Android Studio default
  `#FFFFFF` to `#191310`.
- `android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` —
  `ic_launcher.png` and `ic_launcher_round.png` (legacy pre-API26
  fallback: full ink-background square/round icon, at 48/72/96/144/192px)
  and `ic_launcher_foreground.png` (the adaptive icon's foreground layer:
  transparent background, just the ember glass+ring, at the matching
  108/162/216/324/432px scale — foreground art lives on a 108dp canvas
  per Android's adaptive-icon spec, 2.25x the legacy 48dp icon) — all
  regenerated from a master SVG via `sharp` (no `@capacitor/assets` or
  similar tool installed in this project; rasterized directly).
- Removed `android/app/src/main/res/drawable/ic_launcher_background.xml`
  and `drawable-v24/ic_launcher_foreground.xml` — confirmed unused dead
  weight first (grepped the manifest and both `mipmap-anydpi-v26/*.xml`
  files; the real adaptive-icon definition references `@color/
  ic_launcher_background` and `@mipmap/ic_launcher_foreground`, never
  these `@drawable/` vector versions — they were Android Studio template
  leftovers from project creation, never wired to anything).

Verified: full `vite build` succeeds, checked every generated PNG's
actual pixel dimensions match its density bucket exactly, confirmed
`favicon.svg` is still well-formed XML with its viewBox intact. Not
verified: how the adaptive icon actually looks on a real Android
launcher (circle/squircle/teardrop mask vary by OEM launcher) — only
checked the legacy square/round PNGs and the foreground layer in
isolation, not the composited adaptive-icon result on an actual device.

## Splash screen: same icon, centered on ink
User: "alright let's move to the splash" — right after the launcher
icon, the splash screen (`android/app/src/main/res/drawable*/splash.png`,
wired up via `styles.xml`'s `AppTheme.NoActionBarLaunch` ->
`android:background="@drawable/splash"`) was still the default white
placeholder from the Capacitor/Android Studio scaffold, never touched.

No `@capacitor/splash-screen` plugin is installed in this project — the
native splash shown while the APK's process starts comes straight from
these drawable resources and the theme that points at them, independent
of any JS-side splash-screen plugin (that plugin only controls when the
splash gets dismissed from JS, which this app doesn't use).

Reused the exact same shot-glass+ring artwork from the launcher icon
(`icon-foreground.svg`) rather than inventing separate splash art, and
centered it at ~42% of the screen's shorter edge on a solid ink
(`#191310`) background — same reasoning as the icon's background choice:
one consistent visual identity from the moment the APK launches through
to the app's own UI, instead of a different "splash brand" the user sees
for half a second and then never again.

Regenerated all 11 files Android expects here (1 default + 5 portrait
densities + 5 landscape densities — unlike the launcher icon, Android's
legacy splash mechanism keys off screen density *and* orientation, not
just density) via the same `sharp` compositing approach as the icon: a
solid-color background canvas per exact target resolution, with the
icon artwork rasterized and centered on top.

Verified: checked every regenerated PNG's exact pixel dimensions against
what was already there (so the replacement matches what each density/
orientation bucket expects) and sampled background pixels at multiple
corners per file to confirm a uniform `#191310` fill with no stray
edge/border artifacts from the compositing step. Not rebuilt via `vite
build` for this one — these are native Android drawable resources the
web build doesn't touch, so a web build can't exercise or break them;
verification here was PNG-level instead. Not verified: how it actually
looks full-screen on a real device for the instant between process
start and the web view mounting — only checked in isolation.

## Animated splash: ring of dots lighting up in turn order
User: "let's create a splash screen...with an animation" — the static
splash from the previous task is a single baked-in image and can't be
animated at the native level in any meaningful way. Built the real
two-layer version instead: the native `splash.png` (already in place)
shows for the instant before React has loaded, then hands off to a real
animated screen built inside the app, which fades into the actual UI
once the app is ready.

**Concept, previewed live before touching app code** (same reasoning as
the icon: a wrong guess here means redoing a wired-up React component
and CSS, not just a mockup): the six ring dots fire in sequence around
the circle — "turn order coming alive," since turn order is the app's
actual core mechanic. Iterated twice on the preview: the glass originally
in the center read as too small (the SVG's viewBox was still the full
108-unit icon canvas while only drawing the small glass sub-region,
leaving mostly empty space — not actually a sizing problem, a cropping
one), then by request the glass was dropped entirely and the dots sized
up (22px -> 34px, ring radius widened to match) to be the whole show.

**What got built**:
- Installed `@capacitor/splash-screen` (not previously a dependency —
  the static splash task didn't need it, since a native drawable shows
  itself with no plugin involved; *controlling when it goes away* does
  need it). `capacitor.config.ts` sets `launchAutoHide: false` so
  Capacitor's own default 3s auto-hide timer can't race the handoff —
  the app explicitly calls `SplashScreen.hide()` the instant the React
  splash mounts, so there's exactly one transition (native -> AppSplash),
  never a native-auto-hides-first gap of blank white underneath.
  `backgroundColor: '#191310'` matches `splash.png`'s own fill, in case
  the native layer needs to redraw its background before hide() takes
  effect.
- New `src/shared/components/AppSplash.jsx`: six dots positioned via
  `--dx`/`--dy` custom properties (one shared `@keyframes splash-dot` in
  `index.css` rather than six near-duplicate keyframes), pulsing
  opacity/scale in a staggered loop. Takes a `fading` prop for its own
  300ms opacity transition; owns no timing decisions itself.
- `App.jsx` owns the actual show/hide logic: splash stays up until
  `initDatabase()` settles (ready *or* error — a failed db isn't
  recoverable by waiting longer, so error doesn't block the splash any
  more than ready does) AND a 1600ms minimum has elapsed, whichever is
  later. The minimum exists because local SQLite init is usually fast —
  without it, the ring animation would frequently get cut off
  mid-sequence before even reaching the later dots, which would read as
  broken rather than intentional. Deliberately does NOT wait on
  `ensureAnonymousSession()` — auth is non-blocking everywhere else in
  this app (its own comment says failing it never blocks the session
  flow), so gating the splash on it would contradict that.
- Respects the app's existing global `prefers-reduced-motion` rule in
  `index.css` (all `animation-duration` forced to `0.01ms`,
  `iteration-count` to `1`) automatically, since `splash-dot` is just
  another `@keyframes` under that same blanket rule — no special-casing
  needed.

Verified: rolldown syntax check on `App.jsx`, `AppSplash.jsx`, and
`capacitor.config.ts`; full `vite build`; grepped the built bundle for
the wordmark text, the `splash-dot` keyframe name in the compiled CSS,
and confirmed `SplashScreen` is present in the bundled JS; ran `npx cap
sync android`, which picked up the new plugin (`@capacitor/
splash-screen@8.0.2` now listed alongside the existing sqlite plugin).
Not verified: how the actual handoff feels on a real device — timing
that looks right by reading the code (dots finish their last pulse
around ~1.9s in, minimum is 1600ms, fade is 300ms) can still feel off
in practice; worth watching an actual cold launch once there's a build
to install.

## Splash v2: one-shot reveal with a pour, instead of a looping ring
User, after the first animated splash shipped: it "feels like a loading
screen not a splash." Correct diagnosis: the dots pulsed on an infinite
loop for as long as the app was initializing, which is exactly what a
spinner does. A splash should resolve into a finished brand mark and
then sit still.

Reworked (previewed in an artifact first, then approved) into a single
~2.55s sequence that plays once with `forwards` fill and then holds:
the six ring dots pop in clockwise with a small overshoot, a faint
circle traces in behind them, a shot glass appears at the center, a
stream pours in (stroke-dashoffset draw), the liquid fills to about
two-thirds (scaleY from the bottom, clipped to the glass interior), the
stream's tail drops in, and the wordmark arrives last. The user asked
for the cup and pour specifically; the glass is sized to read clearly
(76x95px) after an earlier preview's glass came out too small.

All timing moved into `.splash-*` classes in `index.css` (replacing the
old `splash-dot` loop keyframe); `AppSplash.jsx` is now just markup.
`MIN_SPLASH_MS` in `App.jsx` went from 1600 to 2600 so a fast SQLite
init can't fade the splash out mid-pour. Added a splash-specific
reduced-motion rule that zeroes `animation-delay` too: the global rule
only shortens durations, which would have left the pieces popping in
one by one over two seconds.

Note for future edits: copying `AppSplash.jsx` to the device through
the file-commit bridge silently wrote a stale cached copy of the old
file (reported success, wrong contents). Caught by grepping the built
bundle for the new class names; rewrote the file directly on the device.

Verified: rolldown syntax check, full `vite build`, grepped the bundle
for every new `splash-*` class and the compiled CSS for the new
keyframes, `npx cap sync android`. Not verified on a real device.

## App icon v2: fits the adaptive-icon safe zone, matches the splash
User: "let's improve the icon of the app." Found a real defect while
reviewing the v1 icon: Android only guarantees the inner 66 of the 108dp
adaptive-icon canvas will be visible (a 33dp radius from center), and
circle-masking launchers crop right around there. v1's dots reached 36dp
from center, so their outer edges got shaved on circle launchers.

Compared three options in an artifact, each shown under a circle mask, a
rounded-square mask, and at home-screen size, next to v1 with the safe
zone drawn on it. User picked option A: the splash's final frame as a
still. A faint linking circle (opacity 0.3) joins the six dots, and a
larger shot glass (the splash's own glass path, scaled 0.42) sits at the
center, poured about two-thirds full. Ring radius 26dp, dot radius 4.5dp,
so the outermost art sits at 30.5dp, inside the 33dp safe radius.

Note this brings the liquid back after v1 deliberately removed it ("just
only a glass"); the user chose the filled version knowingly from the
side-by-side, where option B was the empty-glass equivalent.

Assets regenerated with sharp from one shared SVG:
- `mipmap-*/ic_launcher_foreground.png`: full 108dp canvas, transparent.
- `mipmap-*/ic_launcher.png` and `ic_launcher_round.png` (pre-Android 8):
  now rendered from the inner 72dp visible region, on a rounded-square
  and a circle respectively. v1 rendered the full 108 canvas edge to
  edge, which made the art smaller than on adaptive launchers, and used
  the same square image for the round variant.
- `public/favicon.svg`: same 72dp crop on a rounded square.
- `drawable*/splash.png` (all 11): new art, cropped to its own bounds,
  centered at 42% of the short edge on ink.

Verification note: files copied to the device through the file-commit
bridge come back with different byte checksums (the bridge adds content
metadata), so compared decoded pixel data instead. All 26 PNGs matched
pixel for pixel. Also `vite build` and `npx cap sync android`.

Known, not addressed here: on Android 12+, the system splash shows the
adaptive launcher icon by itself, then the web splash starts its reveal
from an empty screen, so the mark briefly disappears before animating
back in. Fixing that means either starting the web animation from the
same frame the system shows or styling the Android 12 splash
(windowSplashScreenAnimatedIcon); needs testing on a real device.

## Drink outcome: record whether a pour was actually drunk
User: "we have a gap at the Pour feature ... it only records the pour of
the content but we can't verify if that participant really drink it."
Correct: a POUR row proves the drink went into the cup, nothing more.

**Decision**: after every pour, the turn stays on that person until the
pour's outcome is recorded, and only then moves to the next person. The
Pour/Pass buttons are replaced by three choices: **Finished** (big
default, the common case), **Left some** (then "A little" / "About half"
/ "Most of it", stored as 25/50/75% of the pour's approximate mL), and
**Tapon** (thrown out). Stored on the POUR row itself as `events.outcome`
('finished' | 'partial' | 'tapon') and `events.left_ml`; drunk mL is
derived (pour approxMl minus left_ml), never stored.

**Why a gate rather than an optional tag**: in tagayan the next pour
waits for the glass to come back anyway, so holding the turn matches the
real ritual, and an optional tag would mostly go unrecorded. Cost is one
extra tap per pour; "Finished" is made the largest button so the common
case stays one obvious tap.

**What this can't do**: no app or sensor can tell a drink that was
swallowed from one dumped out of sight. "Finished" means the cup came back
empty. The group watching is still the real check. Said so in the code
and in ARCHITECTURE.md rather than overselling it.

**Hardware path**: the planned load cell already reports HAS_DRINK/EMPTY.
Once BLE exists, the cup returning at its pre-pour weight can set
`finished` automatically (and a heavier return, `partial` with a measured
`left_ml`), replacing the tap with no schema change. Noted in
ARCHITECTURE.md next to the STATUS table.

**Details worth knowing**:
- Pending state (`pendingPour`) is in-memory. If the session ends or the
  app closes mid-drink, that pour keeps a NULL outcome. NULL is shown as
  "not confirmed", never guessed as drunk or not drunk. Sessions from
  before this feature have only NULL outcomes, and the new "Drank ~X of
  ~Y" stat line stays hidden for them, so old history looks unchanged.
- `useTurnManager.onPourConfirmed` now takes `{ advance }`; the session
  screen passes `false` and calls the newly exposed `advanceTurn()` after
  the outcome. The undo snapshot is still taken at pour time, so "Undo
  pour" works both while waiting (cancels the wait) and after (deletes the
  POUR row, outcome included).
- If the drinker is paused while the outcome is pending, the turn already
  moved on, so recording the outcome does not advance again (it would
  skip the next person).
- `setPourOutcome` resets `synced = 0`; the POUR row is often already in
  Supabase by then, and `syncEvents` upserts by id, so the second push
  updates it. RLS on `events` is a single ALL policy, so updates are
  allowed. Pull also carries the two new columns.
- Drink depletion ("X mL left" in the bottle) is unchanged: liquid left
  the bottle whether or not it was drunk.
- Shared logic lives in `src/features/pour/drinkOutcome.js`
  (`summarizeOutcomes`, `leftMlFor`, `describeOutcome`), used by both the
  live SessionLog and HistoryDetail so they can't disagree.

**Supabase**: applied migration `add_event_drink_outcome` to the
lasenggo-3000 project (two nullable columns plus CHECK constraints:
outcome in the three values, left_ml >= 0). Verified via
information_schema afterwards.

Verified: rolldown syntax checks on all 12 touched/new files; 12-case
node test of `summarizeOutcomes`/`leftMlFor`/`describeOutcome` (mixed
outcomes, unconfirmed pours, tapon, rounding, left_ml clamped to pour
size), all passing; full `vite build`; grepped the bundle for the new
UI strings and `left_ml`; `npx cap sync android`. Not verified: the flow
on a real device, and a live sync round-trip of an outcome update.

### Follow-up: dropped "Left some"
User: "we don't need the 'Left some' since we can see it on the glass
because the glass will glow if there's still a portion on it." Right per
PRD.md: the LED ring stays lit while the cup holds liquid (HAS_DRINK) and
goes dark when it's empty, so an unfinished cup is visible to the whole
circle and the drinker just keeps going until it's empty. A manual
"how much is left" step added a tap for a case the table can already see.

The outcome panel is now two buttons: Finished (wider, the common case)
and Tapon. The 'partial' value and `left_ml` stay in the schema and in
`summarizeOutcomes`/`describeOutcome`: the load cell can still measure a
cup that comes back heavier than it left, which is real data the app
would want once BLE exists. Only the manual button and its 25/50/75%
picker were removed. Until hardware exists there's no glow, so in the
meantime a pour is simply marked Finished or Tapon.

Verified: syntax check, node test of the outcome math (still passing,
including phrasing a measured partial), `vite build` with the picker's
text confirmed gone from the bundle, `npx cap sync android`.

### Follow-up: confirm before Tapon
User asked for a warning dialog on the outcome step and chose Tapon only
(over Finished, or both). Tapon sits right next to Finished and marks the
drink as thrown out in that person's stats and History, so a stray tap is
costly; Finished is the common case and stays one tap.

Tapping Tapon now opens a confirm dialog ("Mark this drink as tapon?",
naming the person, the pour size and the drink) with Cancel and a maroon
Tapon button. Same dialog shape as History's delete confirm (backdrop tap
cancels). It only renders while a pour is pending, so Undo, which clears
the pending pour, also closes it. Verified with a syntax check, `vite
build` (dialog text present in the bundle), and `npx cap sync android`.

### Follow-up: tapon shown in the graph and as an activity tag
User: tapon "doesn't look good" as text in the Session log, wanted it in
the graph instead, and "tapon didn't even log at 'Activity log'".

The Activity log bug: the outcome *was* saved and fetched, but it was
appended to the end of the pour's text ("poured (Standard) · Gin ·
tapon"), and that span truncates in the narrow session panel, so the
word was cut off. Fixed by showing tapon as its own small "TAPON" tag
outside the truncating text (plus a red dot instead of ember for that
row). `describeOutcome` no longer phrases tapon at all.

Graph: `ParticipantStatBar` now carves tapon pours out of their
Light/Standard/Heavy segment into a Tapon segment (`TAPON_COLOR`,
`bg-maroon-dim`), with a matching count chip, and the shared legend gained
a Tapon entry. Every pour still counts toward the bar's length; only the
color changes. `summarizeOutcomes` tracks `taponByVolume` to make that
split. The "Drank ~X of ~Y" text line keeps only drunk/poured and "not
confirmed"; the "tapon N×" and "left some N×" text was removed.

Verified: syntax checks, node test of the per-size tapon split and the
resulting bar segments, `vite build`, `npx cap sync android`.

### Follow-up: every pour and pass gets an activity tag
User liked the TAPON tag and asked for the same on every row instead of
the "finished" text: "specify how many drink they drank is it Heavy,
Standard, Light, Tapon, and Pass."

`ActivityFeed` now gives each POUR and PASS row exactly one tag, outside
the truncating text: LIGHT / STANDARD / HEAVY (the pour size, in the
stat bar's colors: pour-light, ember, pour-heavy), TAPON (maroon, replaces
the size tag when thrown out), or PASS (neutral). The row dot uses the
same color as its tag. The text is now just "poured · <drink>" or
"passed"; the "(Standard)" and "· finished" wording was removed since the
tag carries both. `describeOutcome` only phrases a measured partial now
(load cell, later). A pour still waiting on its outcome, or from before
outcomes existed, shows its size tag. PAUSE/RESUME rows have no tag.

Verified: syntax checks, `vite build` with all eight new tag color
classes confirmed in the compiled CSS, `npx cap sync android`.

### Follow-up: activity rows wrap instead of truncating
User: on a phone the Activity log "didn't display the whole text", with no
way to read the rest. Each row used `truncate` (one line, ellipsis), and
at phone width the side-by-side tag and time left too little room, so most
pour rows ended in "…" partway through the drink name.

Rows now wrap (`break-words`, top-aligned) instead of truncating, and the
tag and time stack vertically on the right so the text keeps most of the
row's width. Applies to the live session and History (shared
`ActivityFeed`). Checked by rendering both layouts at 360px wide with the
app's compiled CSS (Playwright screenshot): before, four of five sample
rows were cut off; after, all text is visible and wraps to two lines where
needed.

## Turn timer: clock ticking, and timeouts logged to the Activity log
User: when the mid-session timer is on, "sound like the time is clocking",
and when time's up, "log it on 'Activity log' to the current turn".

**Ticking**: `playTick` in `src/shared/playBuzzer.js` plays one short
synthesized click per second (Web Audio, no audio file, offline-safe like
the buzzer). It alternates a higher tick and a lower tock so it reads as
a clock, and gets higher and louder for the last 5 seconds to build
tension; it's quieter than the buzzer so the buzzer still stands out. It
skips 0, where the buzzer plays as before. `primeAudio()` is called from
the timer duration buttons: Android's WebView keeps audio suspended until
a user gesture, and the ticks fire from a timer rather than a tap, so the
tap that turns the timer on is used to unlock sound.

**Timeout log**: when the timer runs out, a new `TIMEOUT` event is logged
for whoever's turn it is (note = the duration, e.g. "30s"). It shows in
the Activity log as "<name> ran out of time (30s)" with a red TIME'S UP
tag. It doesn't change the turn and isn't undoable: the timer stays a
soft signal, same as before. It logs once per expiry because
`useTurnTimer` only flips `expired` once per turn; current person and
duration are read through refs so the effect depends only on the expiry.
Stats, outcome math and History counts only look at POUR/PASS, so
TIMEOUT rows don't affect them. If the timer runs out while someone is
still drinking (outcome pending), it's logged against them, which is
what "taking too long" means there.

**Supabase**: the `events.type` CHECK only allowed POUR/PASS/PAUSE/
RESUME, and sync pushes events in one batch, so one TIMEOUT row would
have failed the whole push. Applied migration `allow_timeout_event_type`
widening the CHECK to include TIMEOUT (verified the new definition
afterwards). Local SQLite has no CHECK on type. ARCHITECTURE.md updated.

Verified: syntax checks, `vite build` (strings present in bundle),
`npx cap sync android`. Not verified: how the ticks sound on a real
phone speaker and whether Android's WebView honors the gesture unlock;
both need a device.

### Follow-up: timeouts merged into their turn's row
User asked to show "ran out of time" on the same Activity log line as the
pour or pass instead of as its own row. Agreed: the timeout is part of
that turn, and two rows read as two separate events.

Display only: TIMEOUT stays its own row in the database (honest record,
syncs as before). `mergeTimeouts` (exported from `ActivityFeed.jsx`)
folds each TIMEOUT into one POUR/PASS row, looking only at POUR/PASS
neighbours (pause/resume rows are skipped over):
- the action just before it, if that's the same person's POUR (time ran
  out while they were still drinking);
- otherwise the action just after it, if that's by the same person (time
  ran out before they poured or passed).
Otherwise it stays a standalone "ran out of time" row: the person hasn't
acted yet (live session), or they were paused / the session ended first.
The merged row keeps its action tag and adds a red "· ran out of time
(30s)" to its text, which now wraps on phones. SessionLog merges before
taking its 12 most recent rows, so a timeout doesn't use up a slot.

Verified: node tests of the merge rules (before acting, while drinking,
not yet acted, paused, pause/resume rows in between, a different
person's action, idempotence, empty list), all passing after correcting
one wrong expectation in the test itself; `vite build`; `npx cap sync
android`.

### Fix: turn timer stops once Pour is pressed
User spotted that the timer kept going after Pour. Caused by the
drink-outcome change: `useTurnTimer` resets when the turn index changes,
and Pour no longer advances the turn until Finished/Tapon, so the timer
kept counting through the drink, ticking, buzzing and logging "ran out
of time" on someone who had already poured.

User chose "stop until next turn" (over restarting it as a drinking
clock). `useTurnTimer` gained a `running` argument that freezes the
countdown in place without resetting it; the session screen passes false
from the moment Pour is pressed (including the simulated "Pouring…"
second) until the outcome is recorded. Advancing the turn then resets
the clock for the next person as before. No ticks play while it's
stopped, since the tick effect only fires when the seconds change. The
badge reads "Ns · paused" meanwhile. Undo during the drink resumes the
same turn's countdown from where it stopped.

Verified: ran the real hook in headless Chromium (Playwright) with a 3s
duration: counts down while running, holds its value with no expiry for
2.3s while stopped, starts fresh at 3 on the next turn, and still
expires normally when not stopped. Plus `vite build` and `npx cap sync
android`.

### Correction: the timer times the drinking, not the decision
The previous entry ("turn timer stops once Pour is pressed") misread the
user. What they meant: "after I click Pour that's when the timer starts."
So the timer is now a drink timer:
- While someone decides Pour/Pass it sits at the full duration, not
  counting (badge: "Drink timer: 30s").
- It starts when their pour lands (pendingPour set) and counts down with
  the ticking sound.
- Finished/Tapon (or Undo) stops it and resets to full for the next pour.
- If it runs out while they're drinking: buzzer, and the TIMEOUT is
  logged against the drinker (not whoever the turn index points at, in
  case they were paused mid-drink). The Activity log merges it onto their
  pour row ("poured · Gin · ran out of time (30s)").

Implementation: `useTurnTimer` is now keyed per pour ('pour-<n>' from a
counter, 'idle' between pours) with `running = Boolean(pendingPour)`.
Ticks only play while running, so the reset back to full is silent.
Label "Turn timer: Off" became "Drink timer: Off".

Bug found and fixed by the browser test: when a countdown that had hit
0 was stopped and reset (Finished after time ran out), the ticking
effect reran in the same commit as the reset with the stale 0 and set
`expired` back to true, leaving "Time's up!" stuck on the next person.
The ticking effect now returns early when not running, before the
expiry check.

Verified: real hook in headless Chromium with a 3s duration: holds at 3
while deciding, counts after pour, resets on Finished, a second pour
starts fresh and expires while drinking, and the outcome after a time-up
clears it (this last step failed before the fix). Plus `vite build` and
`npx cap sync android`.

## Saved drinks: tap a drink you've had before to fill name + size
User: "it records the participants, what if I also record the drinks and
its content so I can just tap the drink if I saw it, just like the
feature when adding a participant." Agreed: groups drink the same few
things session after session, and typing name + bottle size every time
was the slowest part of setup.

**How it works** (mirrors the People roster on purpose):
- `saved_drinks` (local + Supabase), one row per name + bottle size, so
  "Red Horse 500mL" and "Red Horse 1L" are separate one-tap picks. No
  "add" button: `recordSavedDrink` runs inside `createSession`,
  `addDrink` and `updateDrink`, so every way of entering a drink
  (Start Session, start tracking, switch, "same drink", queue, edit)
  feeds the list. Exact match (name ignoring case + same size) only bumps
  `last_used_at`. It never throws, so a failure can't block logging the
  drink itself.
- `DrinkNameInput` replaces the plain drink-name field in all six places.
  Focusing it lists saved drinks (most recent first, filtered as you
  type, same look and keyboard behavior as the "Who's joining"
  suggestions); tapping one fills the name and the size, in L from
  1000mL up (`volumeMlToInput`). It reloads the list on each focus so a
  drink saved a moment ago appears without a reload.
- Drinks screen (button next to People): tap to fix name/size, ✕ to
  remove with the same confirm dialog as People. Edits only change future
  picks; past sessions keep what they were logged with.
- Deletes write a `deleted_saved_drinks` tombstone before anything else
  and best-effort delete the Supabase row, so a sync pull can't bring a
  deleted drink back (same fix People needed earlier).

**Sync** (user chose cloud sync over phone-only): Supabase migration
`create_saved_drinks` (RLS on, one ALL policy `device_id = (select
auth.uid())`, index on device_id). Pushed by `syncSavedDrinks` in
`runSync`, pulled by `pullSavedDrinks` in `pullSessions`. Unlike
`renamePerson`, `updateSavedDrink` resets `synced = 0` so edits actually
reach the cloud. Security advisor: no new issues beyond the
anonymous-access notice every table here has by design.

**Also fixed (pre-existing, found while testing)**: on a 360px-wide phone
the "Who's joining" First name box was squeezed to a sliver and Last name
overflowed the card, because text inputs keep a built-in minimum width.
Added `min-w-0` to both. The header row (Session history / People /
Drinks) now wraps instead of overflowing.

**Known limit**: editing a queued drink from inside the "+N more queued"
dropdown puts the suggestion list inside that dropdown's own scroll area,
so it may need a scroll to see. Rare path; left as is.

Verified end to end in the real built app (headless Chromium, 360px
wide, real SQLite via jeep-sqlite, offline): fresh install shows no
suggestions; starting a session with "Red Horse 1L" saves it; after a
reload it's offered and one tap fills "Red Horse" + 1 + L; a non-matching
query hides the list; the Drinks screen lists it, edits it to "Red Horse
Stallion 500mL", asks before removing, shows the empty state, and the
removal survives a reload; name fields fit at 360px; no page errors. Plus
syntax checks on every touched file and `npx cap sync android`. Cloud
sync round-trip not exercised (no network to Supabase from the test
environment).

## Start screen and session mode: with the device, or manual
User: the app opened straight into adding participants; asked for a
screen that connects to Bluetooth first, while keeping the app usable
without the hardware ("just record what drink, how many participants"),
with History saying whether a session used the hardware.

**Decision**: a start screen on every launch (user chose every time over
remembering the last choice) with two options:
- **Connect to Lasenggo 3000**: shown, disabled, marked "Coming soon".
  There's no Bluetooth code (app/ble-connect is still open) and no
  device; faking a connection would label sessions as device sessions
  that never were. User chose this over hiding it or faking it.
- **Use without the device** (manual mode): everything works as before;
  Pour logs a drink poured by hand.
Not a hard gate: manual rounds stay one tap away, since most rounds may
never use the device.

Details:
- `sessions.mode` ('manual' | 'hardware', NOT NULL DEFAULT 'manual'),
  locally via `migrateAddSessionMode` and in Supabase via migration
  `add_session_mode` (with a CHECK). Every existing session predates any
  hardware, so the default backfills them correctly (all 51 cloud
  sessions verified as 'manual'). Pushed and pulled by sync.
- `createSession` takes the mode; `App.jsx` holds it (null until picked,
  which renders `StartScreen` instead of every other screen).
- Participants screen shows a "Manual · no device" chip with Change (back
  to the start screen). The session pill says "Manual · no device"
  instead of "Simulated — no hardware connected".
- Manual Pour is now immediate: the ~900ms "Pouring…" delay only stood in
  for the device's pump, and stays for the future device path.
- History: `SessionModeBadge` (MANUAL, neutral, glass glyph; LASENGGO 3000,
  ember, Bluetooth glyph) on each list row above the participant count,
  and in the session detail header.
- Not done yet, for when Bluetooth exists: enabling Connect, and carrying
  on in manual mode if the device disconnects mid-session (agreed in
  discussion). Added to TASKS.md.

Verified in the real built app (headless Chromium, 360px, real SQLite,
offline): start screen after the splash with Connect disabled and
"Coming soon"; manual choice shows the chip; Change returns to the start
screen; the session pill reads "Manual · no device"; Pour reaches the
Finished/Tapon step in ~100ms; History list and detail show the MANUAL
badge; the start screen shows again after a reload; no page errors.

## Start screen: big connect circle with a real Bluetooth search
User proposed replacing the plain "Connect" option with a big circle made
of the app's six-dot mark: tapping it turns on Bluetooth, the dots animate
while pairing (like the splash) until it connects. Agreed: it reuses the
brand mark, and a looping animation is right here because the app really
is waiting on the device (the opposite of the splash, where a loop read
as a loading screen and was removed).

User chose a **real Bluetooth search** over an animation-only placeholder.
So this is the first slice of app/ble-connect:
- Added `@capacitor-community/bluetooth-le` ^8.3.0 (Capacitor 8 peer).
  `npx cap sync` now lists it as the third Android plugin.
- AndroidManifest: per the plugin README, location permissions capped at
  maxSdkVersion 30 and BLUETOOTH_SCAN with `neverForLocation`, plus
  `androidNeverForLocation: true` at init, so Android 12+ doesn't ask for
  location just to find the device. (The plugin's own manifest adds
  BLUETOOTH/BLUETOOTH_ADMIN ≤30, BLUETOOTH_CONNECT and the optional BLE
  feature.)
- `src/features/ble/connectDevice.js`: initialize; on Android, prompt to
  turn Bluetooth on if it's off; scan for the advertised name
  `Lasenggo3000` (ARCHITECTURE.md) for up to 12s; connect. In a browser,
  Web Bluetooth shows its own picker instead of a silent scan. Failures
  are typed: unsupported, bluetooth-off, permission, not-found,
  connect-failed, cancelled. `cancelSearch()` stops a scan;
  `disconnectDevice()` is used when switching modes.
- No GATT work yet: POUR/TARE/STOP and STATUS need the firmware's
  service/characteristic UUIDs, which don't exist. In device mode Pour is
  still the simulated 900ms stand-in. Until the ESP32 exists, every
  search ends in "Couldn't find Lasenggo 3000", which is the honest
  result; the same code finds it once it advertises.

**Circle states** (`data-state` on the wrapper drives the CSS in
index.css): idle (dim dots, ring breathing, "Tap to connect"); searching
(dots light one after another on a loop, "Looking for Lasenggo 3000…",
tap again or Cancel to stop); connected (all dots lit, the glass fills,
"Connected", then continues to participants in device mode after ~1.1s);
failed (dots dimmer, red title, a plain reason per error code, tap to
retry). The message area has a fixed min height so the circle doesn't
jump between states. "Use without the device" stays underneath as a
smaller option and also cancels a search in progress.

**App wiring**: connecting sets mode 'hardware' and keeps the device id;
if the device disconnects, mode falls back to 'manual' for what comes
next (a session already started keeps its label). Change on the
participants screen disconnects and returns to the start screen. Device
mode's session pill now reads "Lasenggo 3000 connected".

Verified in the real built app (headless Chromium, 360px) with a fake
Web Bluetooth adapter injected before load, three cases: found (idle ->
searching with the dot loop running -> asks only for a device named
Lasenggo3000 -> Connected -> participants in device mode -> History
marks the session LASENGGO 3000), not found ("Couldn't find", tap
retries, manual still works mid-search), and no Bluetooth ("isn't
available here"); 14/14 checks, no page errors. Not verified: an actual
Android build/permission flow and a real scan; this environment has no
Android SDK or Bluetooth radio, and there's no device to find yet.

## Someone else drinks: "Drink for them" (salo) and "Extra shot"

**Decision**: two quiet buttons under Pass/Pour while it's someone's turn.
"Drink for them" (salo): pick another active participant, who drinks the
current person's turn for them. "Extra shot": pick someone who wants a
drink now; the current person's turn waits and comes back to them. Both
go through the normal Pour → Finished/Tapon flow and are logged as the
drinker's POUR, so the mL lands on whoever actually drank it. Two new
`events` columns record it: `pour_kind` ('salo' | 'extra') and
`for_participant_id` (whose turn it was). After a salo the turn moves on
in the usual order (the saved person's turn is done), and it counts as a
pass on the saved person's pass streak. An extra shot changes no streak
and doesn't advance the turn. Undo works the same as for a normal pour.

**Why**: user-requested ("what if other participants want to drink").
Answers chosen with the user: build both now; after a salo, the circle
continues in normal order rather than from the stand-in; a salo counts
as a pass for the saved person, otherwise salo would be a way around the
pass limit; button label "Drink for them" over "Salo" so it reads clearly
to someone who doesn't know the term. Logging it as the drinker's POUR
(rather than a separate event type) keeps every existing stat, drink
depletion and history query correct without changes.

## Welcome drink for someone who just arrived (opt-in)

**Decision**: everyone added in the mid-session "Manage participants"
sheet goes on a "Just arrived" list under the add form, each with their
own **Pass** and **Pour**. Before anyone's added, a greyed placeholder
("Hand them a welcome drink · Add someone first") shows the option exists.
- Pour closes the sheet and runs the normal Finished/Tapon flow, logged as
  their POUR with `pour_kind = 'welcome'` (no `for_participant_id`). It
  behaves like an extra shot: the turn stays with whoever had it, no pass
  streak changes. After the outcome, the sheet reopens by itself if anyone
  on the list is still waiting, so several arrivals are one tap each.
- Pass logs a PASS with `pour_kind = 'welcome'` ("passed · welcome
  drink"): it counts as a pass in their stats, but not toward the pass
  limit, since it wasn't their turn in the circle. Not undoable (it never
  goes through the turn manager's one-level undo).
- Done drops whoever's left on the list with nothing logged.
Pour/Pass are disabled while another drink is still waiting on
Finished/Tapon, since only one drink is in progress at a time.

**Why**: user-requested. Some groups hand a drink to whoever just arrived,
and some don't, so it had to be the user's choice per person. Iterations
with the user: first a checkbox ticked before Add; then a single button
enabled only after someone's added; then a list, because several people
often arrive together and one of them may not want to drink yet ("it
should be considered as passed"). Keeping it out of the pass limit was
Claude's call (not a circle turn) and is easy to flip if the user wants
it counted. Groups that don't do this just tap Done.

## Clean pump: timed water rinse of the pump and hose

**Decision**: a "Clean pump" button on the Who's joining screen (next to
People and Drinks), plus an offer ("Clean the pump before packing up?")
right after a session ends. It's never available mid-round. The dialog
walks through setup (intake hose in clean water, empty container under
the nozzle, run 2-3 times, run once more out of the water to dry), then
runs a timed cycle (30s or 60s) with a countdown bar and Stop, and offers
Run again afterwards. While the pump is running the dialog can only be
left with Stop or by letting it finish. New BLE command `CLEAN:<seconds>`
(STOP ends it early) and statuses `CLEANING` / `CLEANED` in
ARCHITECTURE.md. Disabled in manual mode with "Connect the device to
clean the pump"; dev builds (`npm run dev`) enable it, simulated, so it
can be tested before the hardware exists.

**Why**: user-requested, to rinse the peristaltic pump and food-grade hose
with water after use (the PRD's "flush cycle" fast-follow, pulled
forward). Choices made with the user: before a session plus the
end-of-session offer, not mid-round; a timed cycle with Stop rather than
hold-to-run; show it disabled rather than hide it without the device. The
app sends a duration rather than separate on/off commands so the pump
still stops on its own if Bluetooth drops mid-rinse. Simulated like Pour
until the firmware defines its GATT UUIDs; `src/features/ble/cleanPump.js`
is the only place that changes then.

## Custom theme: appearance modes, accent presets, any color by HEX

**Decision**: a Theme screen (button on Who's joining, next to People and
Drinks) with three layers. **Appearance** sets the neutrals (background,
cards, text): System (follows the phone's light/dark setting, showing
White or Dark), White (pure white cards on a light gray page, the
default), Dark (near-neutral charcoal) and OLED (true black, dark-gray
cards). An **accent preset** (Ember, Ocean, Grape, Lagoon, Rose) is just a
hue: it sets the accent and the Light/Heavy pour scale, and also tints
the neutrals very slightly, so each theme is one coherent palette (cool
gray for Ocean, warm charcoal for Ember). Success is emerald and warning
is red in every preset. All of it is generated in OKLCH
(src/features/theme/themes.js), where equal lightness/chroma numbers look
equally bright, so the presets are balanced against each other and White
gets its own darker accent lightness for contrast on white. Every
default text/background pair passes WCAG AA (accent text on background
at 3:1). **Advanced** lets any single color
be set by color picker or HEX; base-color overrides are kept per
appearance (a custom Dark background doesn't leak into White), accent
overrides apply to every appearance and are cleared when a preset is
tapped. Rows warn "Hard to read" below WCAG AA contrast. Stored in
localStorage (`lasenggo.theme`), not SQLite: a per-device display
preference with nothing to sync, and it must be readable synchronously
so `initTheme()` in main.jsx can apply it before the first paint.

Implementation: themeStore.js writes every `--color-*` token onto
`<html>` as an inline style, overriding the `@theme` defaults in
src/index.css. Tailwind v4 utilities (including `/15`-style opacity
variants) read those variables, so no screen code had to change, except
three spots: accent-filled buttons used `text-ink` for their label, which
becomes light-on-light in White, so they now use a new `on-ember` token
(auto near-black or white, whichever reads better on the accent, unless
overridden); red destructive buttons used `text-paper`, which turns dark
in White, so they use a matching `on-maroon` token; and TurnRing's glow was a hardcoded orange rgba, now a
`color-mix()` of `--color-ember`.

**Why**: user-requested (customize the app's colors with a color picker or
HEX, with White / Dark / OLED / System modes). Choices made with the user:
presets plus full-palette editing rather than accent only; its own screen
reached from Who's joining. The first version kept the original warm
Night Market neutrals under every theme (beige White, brown-black Dark,
olive/maroon status colors, hand-picked accents); the user found it
dated and clashing (a blue accent on a brown background), so it was
rebuilt as above. The user then picked **White + Ocean** as the default, so a
fresh install (and "Reset theme to default") is now a light app: white
cards on a cool light-gray page with a blue accent, instead of the
original warm orange-on-dark. Default is White, not System, on purpose
(the user's choice), so the app starts light even on a phone set to dark
mode; System is one tap away. Ember stays available as a preset for the Night Market look. This loosens the "Night Market Circuit" entry's
single fixed palette, but keeps its structure: there's still exactly one
accent token, used in the same places, whatever its color. The token
names (`ember`, `ink`, `paper`) stay as they are and now mean roles, not
specific colors. Not covered: the native Android splash
(capacitor.config.ts `backgroundColor`) stays dark, since it shows before
any web code can read the theme.

## Drag-to-reorder: reorder on drop, not mid-drag

**Decision**: on Who's joining, dragging a row no longer reorders the
participant list while the finger moves. Every row is measured once at
pickup; the dragged row follows the finger through a transform written
directly to the DOM; the landing index comes from those pickup
measurements (how many rows' middles are above the dragged row's
middle); the rows in between slide aside by one row height to open a
gap; and on release the row glides into the gap, then `onReorder` runs
once and the layout effect clears every transform before the reordered
list paints. The grip is a 44px-tall touch target, the page auto-scrolls
while the finger is near the top/bottom edge, and a cancelled pointer
(e.g. the OS taking the touch) puts the row back. Still hand-rolled with
Pointer Events, no drag-and-drop library.

**Why**: the user found dragging jerky. The first version called
`onReorder` on every midpoint crossing: the row moved in the layout while
its finger offset still counted from its original position, so it jumped
a whole row each swap; swap checks read rows that were mid-FLIP
animation, so it could flicker; every pointer move set React state on
the whole screen; and the one-character `⠿` handle was hard to hit. A
library (dnd-kit) was the alternative, but the fix is ~150 lines in one
component and keeps the bundle and the arrow-button FLIP as they were.

## Session screen: Pass/Pour stay in reach, drink prompt in a sheet

**Decision**: on the active session screen, Pass/Pour (or Finished /
Tapon while a pour is waiting on its outcome) are `position: sticky` at
the bottom of the turn column, over a short fade to the background, so
they're on screen however tall the content above gets. Sticky rather
than fixed so they settle back into place once the page is scrolled to
the session log. "Drink for them" / "Extra shot" stay in the normal flow
just below, to keep the pinned bar to the two main buttons. When no
drink was entered at Start Session, the inline "Forgot to add a drink at
the start?" form is replaced by a slim "No drink tracked · + Add drink"
row that opens a "Track a drink" sheet (same always-mounted fade/slide
as the Switch / Queue drink dialog); submitting closes it. The header is
one style: a round icon-only Back button (it still unfolds into the
End-session confirm), then Participants and History as matching
36px-tall pills with icons, vertically centered; under 360px wide the
pill labels collapse to icons.

**Why**: reported by the user. The inline form was ~200px tall and pushed
Pass/Pour below the fold, so every turn meant scrolling. The screen was
already close to a phone's height without it (turn ring, timer, pour
volume), so shrinking the prompt alone wouldn't stop it happening again
with a long drink queue or the house-rule notice; pinning the main
actions fixes the cause. The header mixed a rounded-full Back with
rounded-lg pills, only one of the three had an icon, and it was
top-aligned, so it looked misaligned and could wrap on narrow phones; an
icon-only Back is the common mobile pattern and frees enough width for
the other two at 360px.

## End session: one-confirm bottom sheet

**Decision**: the session screen's round Back button opens an "End this
session?" bottom sheet (centered on wider screens), using the same
always-mounted fade/slide as the app's other sheets. It shows the
session name and its pour/pass counts so far, says everything is saved
and can be resumed from Session history, and has two equal-size buttons:
Keep going (focused) and End session (red fill). Tapping the backdrop or
pressing Escape keeps going. One confirm, replacing the earlier
Back → "End session?" → "End for good?" bar that unfolded inside the
header.

**Why**: the user found the old flow awkward. The bar was squeezed into
the header next to the Participants/History pills with extra-small text
and a plain-link destructive action, and it took three taps. Its "can't
be undone" framing was also wrong: an ended session can be resumed from
Session history (app/history-resume). The original reason for multiple
stages was that a stray second tap in the same spot could end the round;
with a sheet, End session is at the bottom of the screen, far from the
Back button in the top-left corner, so one deliberate confirm is enough.

## Pump clean reminder: only after real pours, and it persists

**Decision**: the app keeps a "pump needs cleaning" flag (localStorage
`lasenggo.pumpNeedsCleaning`, with when and after which session). The
first pour made in device mode sets it (`startPour`, so it also holds if
the app is closed mid-session); manual-mode pours never set it, since
nothing goes through the pump (dev builds count them, matching the
simulated Clean pump). Ending a session offers "Clean the pump before
packing up?" only while the flag is set, so a session with no pours
gets no offer. Choosing Later leaves a "Clean the pump first" card at
the top of the start screen (says to connect first) and of Who's joining
(with Clean now, disabled until the device is connected), naming the
session and how long ago. A rinse that runs to the end clears it; one
stopped early doesn't; "Already cleaned" dismisses it for someone who
rinsed it by hand.

**Why**: user-requested. Offering to clean after a session with no pours
made no sense, and "Later" used to be forgotten entirely, so the hose
could sit with drink in it until the next session. The reminder sits on
the first screens of the next visit so it's seen before anyone starts
pouring again. It reminds rather than blocks Start session: blocking
would stop groups using manual mode, or someone who already rinsed the
pump by hand.

## Who's joining: compact top bar + grouped Menu sheet

**Decision**: the Who's joining header is a one-row top bar: the
Lasenggo title on the left; on the right a device-mode pill and a round
Menu button. The mode pill is the whole control (no separate "Change"
link): green with a Bluetooth glyph and "Connected" for the Lasenggo
3000, neutral with a glass glyph and "Manual" otherwise, plus a small
chevron; tapping it goes back to the mode picker. Everything that isn't
about this round
lives in a Menu bottom sheet, grouped as Records (Session history,
People, Drinks), Device (Clean pump, only when the screen offers it) and
App (Theme), one full-width row each with an icon, a one-line hint and a
chevron. Clean pump's row says "Connect the device first" when it can't
run, and shows a "Needs cleaning" tag while the pump reminder is on;
the Menu button gets a small dot then too. The pump reminder card on
this screen and the start screen became a single slim row ("Pump needs
cleaning", which session and when, then two pill buttons on the right:
a quiet "Already cleaned" with a check, shortened to "Cleaned" when it
sits next to Clean now, and the accent Clean now). "Already cleaned"
started as an underlined link inside the subtitle; the user found it
cramped and off, so it became a real button. This supersedes the "button next to People / Drinks" placement
in the custom-theme and clean-pump entries above.

**Why**: user-reported. The header had grown to five pills (History,
People, Drinks, Theme, Clean pump) that wrapped onto two rows, plus a
"Connect the device…" note, and with the pump reminder card on top it
pushed Who's joining, the reason for the screen, well down. A grouped
menu scales: a new screen is one more row, not another pill. A first
pass kept a History pill in the bar too; the user dropped it since
History is already the Menu's first row. The first mode chip (tiny
status dot + "Lasenggo 3000 connected" / "Manual · no device" + a
"Change" link, under the title) read as cramped and unclear, so it
became one tappable pill whose color and glyph say the mode at a glance.

## People: Select mode for bulk remove

**Decision**: the People screen has a Select button that switches the
list into Select mode: rows become checkboxes, "Select all (N)" /
"Deselect all" sits above the list, and a pinned red Remove bar at the
bottom shows the count ("Remove everyone (N)" when all are picked).
Remove always goes through the existing confirm dialog, which now takes
a list. Deleting uses a new `deletePeople(ids)`: the same local delete
and `deleted_people` tombstone as deletePerson, with a single Supabase
delete for the batch. The single ✕ per row stays for one-off removals.

Since `app/drinks-bulk-delete` the Drinks screen has the identical
Select mode (with `deleteSavedDrinks(ids)`), so both tidy-up lists
behave the same.

**Why**: user-requested, to clear the whole roster without tapping ✕
and confirming once per person. A mode (rather than a "Delete all"
button always on screen) keeps a destructive action that has no undo
two deliberate taps plus a confirm away, and also covers removing just
a handful.

## Pump reminder: ask before Start session / Resume

**Decision**: while the pump-clean reminder is on, tapping Start session
opens a "Clean the pump first" dialog naming the session and when:
Clean now (rinse dialog; disabled without the device), "I already
cleaned it" (clears the reminder and starts), and a quiet "Start
anyway" (starts, reminder stays). Resuming a past session from History
gets the same dialog, except when it's the very session that left drink
in the pump: the reminder now stores that sessionId, and resuming it
skips the dialog since it's the same drink. The reminder row's "Already
cleaned" button now confirms first ("Already cleaned the pump?" Not yet
/ Yes, it's clean). This changes "reminds rather than blocks" in the
pump-clean-reminder entry above: it now interrupts Start, but still
never locks anyone out.

**Why**: user-requested. A reminder card is easy to scroll past, so
the moment that matters (about to pour again) now asks directly.
"Start anyway" stays because manual-mode groups may have no device to
rinse with. "Already cleaned" was a one-tap dismiss of a safety
reminder; a mis-tap meant pouring through a dirty hose with no warning
at all, so it confirms. Reminders saved before this change have no
sessionId, so resuming that session shows the dialog once; harmless.

**Update (2026-12-09, app/clean-then-continue)**: Clean now no longer
drops the Start / Resume it interrupted. After a rinse opened from this
dialog, the rinse dialog's main button is that action ("Start session" /
"Resume session") and goes straight in, with Run again beside it; Cancel
before any rinse still starts nothing. **Why**: user-reported: the old
Done closed the rinse and left them on Who's joining to tap Start again,
which read as the app forgetting what they were doing.

## People: a profile page per person

**Decision**: tapping a person on the People screen opens a profile
instead of an inline rename. It shows totals (sessions, drinks, ~mL,
passes), the overall Light/Standard/Heavy mix, a drinks-per-session
stacked bar chart, a per-drink breakdown, and the list of their
sessions; any session opens in History, and Back returns to the
profile (App keeps `openPersonId` and the session opened from it, and
HistoryScreen accepts an `initialSessionId` whose Back exits History).
Rename moved to a pencil next to the name on the profile; ✕ and Select
mode stay on the list. Activity is matched only through
`participants.person_id`; "drinks" are POUR events where they were the
drinker (own turn, salo, extra, welcome), and mL uses the same
approxMl per portion as the rest of the app.

Chart choices: portion colors are the existing pour tokens so a bar
reads like ParticipantStatBar; one stacked bar per session, oldest to
newest, capped at the last 10 so bars stay tappable on a phone; only
the scale's top value is labeled (no number on every bar); touch has no
hover, so tapping a bar selects it and a readout above names the
session with its counts and an Open button, the newest picked by
default.

Follow-up: bars (not a line) because sessions are separate, unevenly
spaced events. The chart is hidden under 3 sessions (one or two bars
repeat the totals), and a Drinks | mL switch sets bar height, since a
count treats a Light and a Heavy pour the same. Every number on the
page goes through `shared/formatNumber.js` (compact past 9,999, liters
past 999 mL, exact value in title/aria-label) so fixed-width tiles
scale to any size. A Report section turns the numbers into
plain-language takeaways (average, trend, pace, favorite drink, usual
portion, biggest session, pass and tapon rates, salo/extra both ways,
welcome drinks, pause reasons), each row shown only when non-zero.
The average row is labeled "Average per session" with the division
underneath ("8 drinks over 4 sessions"), and Biggest session says "6 of
their 8 drinks": the user read "Per session: 2" beside "Biggest
session: 6" as a bug.
Layout rule for the profile: no "…" truncation anywhere (the user
couldn't read Pace); text wraps, the Report is grouped (How much / Turns &
habits; Favorite drink and Usual portion later moved to the top of What
they drink at the user's request). Portions and What they drink were then
merged into one section (they repeated the same portion split): By size
columns with the usual size tagged, then By drink, and long lists (drinks, sessions) show the
first 5 / 10 with "Show all N" so the page scales with a lot of history.

**Why**: user-requested ("see all the activity... graph drinks per
session, total drinks, what it drinks and how many portion, and
clicking that session would redirect to that session on the history").
Not matching old rows by name: two people can share a name, and a
wrong merge would show someone else's drinking on a profile.

## Drinks: a profile page per drink, with "Who loves it"

**Decision**: tapping a saved drink opens a profile built from the same
parts as the person profile (now shared in `src/features/profile/`):
totals, Who loves it, How it's poured (By size), a Report, the
per-session chart and its sessions. "Who loves it" ranks everyone who
had it by portion-weighted mL (Light ~15, Standard ~30, Heavy ~50), not
by pour count, and shows each person's usual size; the user asked for
"the most participants who loves it based on the portion". Roster
people open their person profile, and Back retraces drink -> person ->
session (App keeps `openDrinkId`, `historyFrom`, `personFrom`). Editing
name / bottle size moved from the list into the profile.

A saved drink has no id link to the per-session `drinks` log, so
sessions are matched by name (case and surrounding spaces ignored) plus
bottle size (NULL = NULL), the same identity saved_drinks uses. Bottles
count served rows (not queued-and-never-poured ones).

**Why**: same reasons as the person profile, from the drink's side:
which drink goes fastest, who drinks it and how heavily. Ranking by
mL rewards how much someone drank rather than how many small pours.
Trade-off of name matching: renaming a saved drink stops matching
sessions logged under the old name (they keep their own copy, per the
saved-drinks rule); the edit form says so.

## Reset all data: phone and online backup, never resurrected

**Decision**: "Reset all data" (last row of the Menu's App group) erases
sessions/history, people and saved drinks on the phone and deletes this
device's rows in Supabase; it also clears the pump clean reminder, the
theme (back to White + Ocean) and the unsaved Who's joining list. The
user chose deleting the online backup too (a true fresh start) and
those three extras. Confirmation: the dialog lists what goes with
counts and the button only enables after typing RESET.

Order: write a "remote reset pending" marker (localStorage, with the
reset time) first, then wipe local tables, then try the Supabase
delete. The delete only targets rows from before the reset time, and
success is verified by counting what's left (RLS can turn a delete
into a silent no-op). Until it succeeds, pull.js retries it before
every pull and pulls nothing, because pulling would re-insert exactly
what was erased.

**Why**: the app's pull re-downloads anything Supabase has that the
phone doesn't, so a phone-only wipe would quietly undo itself on the
next History visit. Typing a word (not just a second tap) because this
is the one action that can't be scoped or undone. Theme reset is
included because the user asked for "all"; settings like it live in
localStorage, outside the database.

## Hide a person instead of deleting them (secret, evidence kept)

**Decision**: the People screen hides people instead of deleting them.
Nothing about it shows unless unlocked: 5 quick taps on the "People"
title reveal a Hide button per row, Select (hide several) and the
Hidden list with Unhide; it locks again on leaving the screen. A hidden
person is left out of name suggestions, out of every past session's
participant list and Activity log in History (5 taps on the session
title shows them), and out of a drink's Who loves it / Top fan. Their
pours still count in the drink's own totals and bottle amounts, so no
number changes. Typing their name at session start unhides them.
Stored as people.hidden_at (synced).

**Why**: user request: remove a name without "deleting the evidence".
Delete destroyed the profile; hide keeps every record. Secret because
the user found a visible Hide "too obvious"; a long-press was tried and
dropped since an accidental one would reveal it, so the single 5-tap
unlock guards everything. Hidden rather than labeled "Hidden" in History
at the user's request; drink totals keep counting them so bottle math
stays right. Trade-off: shares in Who loves it can add up to less than
100% while someone is hidden.

Supabase for app/hide-person (applied 2026-12-01 as migration
`people_hidden_at_and_events_ml`): `alter table public.people add column if not exists hidden_at timestamptz;`

## Portions per glass, every pour stores its mL

**Decision**: portions are set per glass. The group picks a glass
(Filipino sizes: Shot glass 30 mL, Tagay glass 45, Double shot 60, Small
baso 150, Baso 240, or any typed size) and each glass has its own Light /
Standard / Heavy, editable and remembered per glass on the phone. Each
POUR row stores the exact mL it poured (`events.ml`); every total sums
those, and rows from before keep their old fixed 15/30/50. The editor is
glass first, then portion, with a drawn cup (its shape follows the size)
that fills live and can be dragged. No "Custom" portion.

**Why**: user request: every group has its own idea of a Standard, and
a portion only means something against the glass it goes in (20 mL is a
lot in a shot glass, nothing in a baso). Storing mL per pour, not just
the portion name, keeps history correct when a group changes its sizes
later. Custom was built first and removed at the user's request as
redundant with editable presets and confusing on the main screen.

Supabase (applied 2026-12-01 as migration `people_hidden_at_and_events_ml`;
there was no earlier volume check to drop):
```sql
alter table public.events add column if not exists ml integer;
alter table public.events add constraint events_ml_check check (ml is null or ml > 0);
alter table public.events add constraint events_volume_check
  check (volume is null or volume in ('light', 'standard', 'heavy', 'custom'));
```

## Dark / OLED use a deep accent with white text, like White

**Decision**: on Dark and OLED the accent is a saturated mid-tone
(OKLCH L 0.60, C 0.19 at the preset's hue; Ocean = `#0c81e4`) with white
text on it, instead of the earlier pale pastel (L 0.74) with near-black
text. `autoTextOn` now picks white whenever white reaches 3.5:1 on the
fill, else near-black (it used to pick whichever contrasted more). The
pour scale is spread around the new accent (Light L 0.84, Heavy L 0.55),
and OLED's cards / borders were lifted (L 0.20 / 0.285) so they show on
true black. White is unchanged.

**Why**: user feedback: the default theme looked good on White but not on
Dark / OLED. The pastel accent with dark labels made Start session, Pour
and the selected portion look washed out, almost disabled, and nothing
like White's cobalt; OLED cards were ~1.1:1 against the black. One
mid-tone accent can't hit 4.5:1 both as a white-text fill and as text on
dark cards, so it sits at ~4:1 / ~4.6:1, the same tradeoff White already
makes (and close to native dark-mode blues).

## App icon v3: white tile, cobalt glass (matches White + Ocean)

**Decision**: same art as icon v2 (shot glass, poured about two-thirds,
in a ring of six dots, inside the adaptive-icon safe zone), recolored:
white background (`ic_launcher_background` = `#FFFFFF`) with the White
theme's cobalt accent (`#0977d3`) for the glass, ring and dots. The
native splash (all 11 `splash.png` and `capacitor.config.ts`
`backgroundColor`) is the cobalt mark on `#f4f6f8`, the White
appearance's page color; `public/favicon.svg` matches the icon.

**Why**: the icon was still the original Night Market orange on brown,
which stopped matching the app once White + Ocean became the default.
Compared in an artifact under circle / rounded-square masks on light and
dark wallpapers: A cobalt tile with white art (recommended), B white tile
with cobalt art, C dark tile with cobalt art. The user picked B, knowing
its tile edge fades on light wallpapers, as the closest match to the
White screens. The splash moved to the White page color so the default
theme has no brown flash before the web splash; Dark / OLED users now see
a light native splash for a moment instead (making it follow the theme
would need Android day/night resources).

Assets rendered with sharp (installed outside the repo, not a project
dependency) from one SVG: `mipmap-*/ic_launcher_foreground.png` (108dp
canvas, transparent), `ic_launcher.png` / `ic_launcher_round.png` (72dp
visible region on a rounded square / circle), splash art at 42% of the
short edge. No monochrome layer, so Android 13 themed icons keep the
white-and-blue icon. `npx cap sync android` currently fails here
("Could not find installation of TypeScript", needed to read
`capacitor.config.ts`); the res/ icons don't need the sync, the splash
color does.

## Sounds: two bundled recordings, the pour still synthesized (2026-12-11)
- **Decision:** the clink and the rinse chime are small recorded MP3s bundled with the
  app (`src/shared/sounds/`, CC0 glass taps from FreePats); everything else, the pour
  included, stays synthesized in code (`pourSynth.js`, `playBuzzer.js`).
- **Why:** the user found the synthesized pour and clink fake. A glass clink can't be
  faked convincingly in a few oscillators, and a free recording of it exists. No pour
  recording with a clear free licence was reachable, and a pour has to fit any portion
  length, so it's modelled from how liquid really sounds (bubbles + stream + rising
  glass resonance) rather than looped from a clip.
- **Still offline-first:** the files ship inside the app bundle, nothing is fetched
  from the network; if decoding fails the old synthesized clink/chime play instead.
- **Revisit if:** the user records the real pump pouring into a glass; that recording
  could replace the synthesized pour.

## Turn order is a saved `seat`, and the turn follows the person (2026-12-12)
- **Decision:** `participants.seat` (0 = first) stores each person's place in the turn
  order; it's written at Start session and whenever Manage participants reorders, and
  every "in turn order" query sorts by `COALESCE(seat, 0), rowid`. Reordering
  mid-session keeps the turn with whoever had it.
- **Why:** turn order used to be insertion order (`rowid`), which a reorder can't
  change, so Resume and History would have snapped back to the old order. Rows from
  before the column are NULL and still read in insertion order, so no backfill.
  `useTurnManager` stores the turn as a list position; without following the person,
  moving someone would silently hand the turn (and Undo) to whoever slid into that
  position.

## Turn voice uses the phone's text-to-speech plugin (2026-12-12)
- **Decision:** `app/turn-voice` speaks through `@capacitor-community/text-to-speech`,
  not the browser's `speechSynthesis`, with `fil-PH` when the phone has it.
- **Why:** the Android WebView doesn't provide `speechSynthesis`, so the web API
  would be silent on the real app. The plugin uses Android's own TTS engine, which
  works offline (the app must run without internet), and falls back to
  `speechSynthesis` in a browser. A Filipino voice reads Filipino names
  correctly; an English voice is the fallback.
- **Revisit if:** the group wants a different phrase or a voice per person; the
  wording lives in `turnPhrase` in `turnVoice.js`.

## Portion editor: steppers, all three portions at once (2026-12-12)
- **Decision:** `app/portion-editor-v2` replaces the one-portion-at-a-time editor
  (drag the cup / slider / typed mL) with three rows, each with − / + (hold to
  repeat), and editing never changes the portion being poured.
- **Why:** the user found the old editor hard to use. Its Light / Standard / Heavy
  buttons both picked the pour and the portion being edited, so fixing Heavy switched
  the pour to Heavy; three controls set the same number, the main one a hidden drag
  gesture; small changes (20 → 25 mL) were fiddly; and on a short phone the controls
  fell below the screen. Steppers are exact, need no keyboard, and match the rule of
  preferring steppers/chips over number fields on a phone.
- **Supersedes:** the cup-drag / slider / mL-field part of "Portions per glass, every
  pour stores its mL" above; the per-glass presets and stored mL are unchanged.
