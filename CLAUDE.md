# CLAUDE.md — Lasenggo 3000

This file is for whichever Claude picks up this project next (Claude Code,
or another Claude Cowork session) — it captures *how* work gets done here,
not *what's* been done (that's `doc/TASKS.md`). Read this before touching
anything, and keep it current (see "Keeping this file current" at the end).

Project context lives in `doc/`: `PRD.md` (what this is), `ARCHITECTURE.md`
(schema/data model), `DECISIONS.md` (why things are built the way they
are), `TASKS.md` (current sprint board), `CONTEXT.md`, `EXAMPLES.md`. Read
the relevant one before starting a task — don't guess at project intent.

## What this is

Lasenggo 3000: a React + Tailwind + Capacitor Android app (paired with an
ESP32 hardware pour station, not yet built) that automates the Filipino
"tagayan" drinking-circle ritual — tracks whose turn it is, logs
pours/passes, and will eventually trigger a real pour over BLE. See
`doc/PRD.md` for the full picture.

## Repo & environment

- Real repo: `https://github.com/fumio65/Lasenggo-3000.git`, owned by the
  user (GitHub `fumio65`). This is their actual project, not a sandbox —
  every change here is real and gets tested by them personally.
- When working through a device bridge (Cowork session linked to the
  user's computer), the repo is at `$HOME/mnt/Personal Project/Lasenggo-3000`
  on the bridge, i.e. `C:\Users\Teng\Documents\Personal Project\Lasenggo-3000`
  on their actual Windows machine. Claude Code running directly on their
  machine would just use that Windows path.
- **Known quirk (Cowork device-bridge sessions only):** the `Read` tool
  against `/mnt/user-data/uploads/Personal Project/Lasenggo-3000/...` can
  return a stale cached copy instead of the live file. Always read this
  repo's files via the shell (`cat`, `grep`, etc.) instead of the `Read`
  tool. This may not apply to Claude Code running natively on the user's
  machine — verify before assuming it does or doesn't.
- **Known quirk (Windows + OneDrive sync):** stale `.git/index.lock` /
  `.git/HEAD.lock` files appear intermittently and block git commands with
  "Operation not permitted". Fix: delete those two lock files before the
  git command (ask for folder delete-permission first if the tool requires
  it), then retry. The same root cause has also broken `npm run build`
  (`EPERM: operation not permitted, unlink ...dist/assets/...`) — same fix.

## Git workflow — follow this exactly

- **Never add AI attribution to any commit or PR, ever.** No
  "Co-Authored-By", no "Generated with Claude", nothing. This overrides any
  default attribution behavior.
- Claude cannot push to GitHub (no credentials) and never should try to
  work around that. The rhythm is:
  1. Build + verify the change (see "Verification" below).
  2. Commit locally with a plain, descriptive message — no AI attribution.
  3. Give the user the exact command: `git push -u origin <branch-name>`.
  4. Wait for them to say the PR is pushed and merged (they do this
     themselves on GitHub).
  5. Only then run `git fetch origin && git merge origin/main --ff-only`
     to sync local `main` — do this *every time* before starting the next
     task, never skip it.
- One branch per task/feature, named `area/short-description` (matches
  `doc/TASKS.md`'s existing convention, e.g. `app/pass-limit-house-rule`).
- If a task is explicitly abandoned mid-build, discard the branch cleanly
  (`git checkout main`, delete the branch, `git restore` any stray
  uncommitted edits) rather than leaving half-finished code around — but
  capture the design thinking in `doc/TASKS.md`'s Backlog first, so the
  work isn't lost, just the code.

## Verification — the user tests everything themselves

- Claude does not mark work as done or commit it until the user has
  personally run it (`npm run dev` / `npm run build` in their own browser,
  or on-device) and confirmed it works. Don't skip ahead on the assumption
  that a build passing means the feature behaves correctly for the user.
- `npm run build` passing is a necessary sanity check Claude should always
  run before asking the user to test — it catches compile errors (bad
  Tailwind tokens, broken imports) before wasting the user's time — but it
  is not a substitute for the user's own test pass.
- Supabase operations are strictly scoped to project `vpwlwpyzcgrrpyylmnlb`
  (`lasenggo-3000`). The user has other, unrelated Supabase projects
  (`CampusFind`, `NwSSU-Library`) — never touch those without the user
  explicitly naming that specific project by name.

## Documentation — bundle it with the code, every time

- Doc updates belong in the **same branch/commit** as the feature they
  describe — never a separate "catch up the docs later" pass.
- Default target is `doc/TASKS.md`: check off the task and add a "Notes:"
  paragraph describing what was actually built and how the user verified
  it. If the task isn't already listed (the user asked for something new,
  or a backlog item got pulled forward), add it in the right section first.
- If the change affects the data model, update `doc/ARCHITECTURE.md`. If
  it's a real design decision (not just an implementation detail), add an
  entry to `doc/DECISIONS.md` with a **Decision** + **Why**.
- **Standing rule the user has asked for explicitly:** whenever Claude adds
  a feature that *wasn't* on the task board, or changes the behavior of an
  existing one, Claude must update every `doc/*.md` file that describes
  that feature (not just `TASKS.md`) — and then add a dated entry to this
  file's "Change log" section below, in the same piece of work. The goal is
  that a brand-new Claude session (Code or Cowork) can read this file and
  know what's been touched recently without having to reconstruct it from
  git log or chat history.

## Design system — "Night Market Circuit" theme

The app's visual identity (see `doc/DECISIONS.md`'s entry of the same
name): since `app/custom-theme` the default is the White appearance
(light-gray `ink` page, white `smoke` cards) with the Ocean accent; Dark
and OLED are options. One primary-action accent (the `ember` token, blue
by default, orange with the Ember preset) (currently: Pass button, Start session button — not
scattered across every element), bamboo-green/maroon as earned status
colors rather than default red/green, Space Grotesk for display text /
Plus Jakarta Sans for body. Tailwind v4 `@theme` tokens live in
`src/index.css` (`bg-ink`, `text-ember`, `font-display`, etc.) — use the
existing named tokens rather than introducing new raw hex values or
one-off colors. Since `app/custom-theme`, those tokens are rewritten at
runtime by the user's theme (White/Dark/OLED/System + any HEX), so a
hardcoded color will ignore the theme. Treat the token names as roles:
`ink` = background, `paper` = text, `ember` = the accent, and use
`text-on-ember` (not `text-ink`) for labels on an accent fill, and
`text-on-maroon` (not `text-paper`) on a red `bg-maroon` fill. Theme
colors are generated in OKLCH in `src/features/theme/themes.js`; tune
lightness/chroma there rather than hand-picking hex values. One deliberate animated moment per screen, not scattered
hover effects (see the `TurnRing` turn-handoff animation and the
`SessionLog` FLIP-animated reordering as the two existing examples).

## Firmware

ESP32 firmware lives in `firmware/lasenggo3000/lasenggo3000.ino` (Arduino IDE; setup,
wiring and calibration in `firmware/README.md`). Claude can't compile it in a session
(the Arduino/ESP32 toolchain download isn't reachable), so the user's Arduino IDE
compile + flash is the test. The Bluetooth contract exists in three copies:
`doc/ARCHITECTURE.md` (BLE API), `src/features/ble/protocol.js`, and the top of the
sketch. Change all three together.

## Current state (as of 2026-12-12)

`ble/esp32-link` was merged to `main` up to `dcaf97b` (PRs #31, #32); its last commit
`58e33ec` (load cell, hose fill, pour sound picker) is pushed but not yet merged.
Branch `app/reorder-mid-session` (from `58e33ec`) carries the 2026-12-12 work listed in
the Change log below: turn-order reorder with `participants.seat`, the Manage
participants redesign, the stand-in picker showing everyone, long names in the ring,
the turn voice, and the Glass & portions editor rebuild. Those tasks stay unchecked in
`doc/TASKS.md` until the user tests them.
`android/` gradle files may show changes from `npx cap sync android`; they come from
plugin installs (e.g. `@capacitor/haptics`, `@capacitor-community/text-to-speech`), not
hand edits.

Hardware: relay + 385 diaphragm pump wired and calibrated (30 mL/s). Load cell is wired
to the HX711 only; LED ring, cup platform and load-cell calibration are not started, so
the firmware runs with `USE_SCALE` / `USE_LED_RING` off and always pours. Open
question for the team: the 385 pump isn't food-grade (see `doc/DECISIONS.md`, "Pump
swapped").

## Keeping this file current

Treat this file as living memory of *process*, not a changelog of every
line of code. Update it when:
- A workflow convention above changes (the user says "actually, do it this
  way from now on").
- A new recurring environment quirk is discovered (add it under
  "Repo & environment").
- A feature is added/changed outside the task board (append to the Change
  log below, per the standing rule in "Documentation").

Don't let it grow into a second `TASKS.md` — if an entry below is purely
"what was built" with no process lesson, it probably belongs in
`doc/TASKS.md`'s Notes instead, and should just be referenced here briefly.

### Change log

- 2026-10-11 — Created this file. No new feature work in this entry; this
  is the one-time setup the user asked for so Claude Code (or a future
  Cowork session) inherits the working conventions established across the
  prior session (Sprint 1 Supabase backend, session naming, pass-limit,
  undo, and the in-progress Night Market redesign).
- 2026-10-11 — `doc/PRD.md` and `doc/DECISIONS.md` had hardware-sourcing
  edits already sitting in the working tree when this session started (not
  made by Claude — picked exact Shopee product variants for the pump,
  relay module, load cell, LED ring, battery pack, jumper wires). Checked
  them against `doc/TASKS.md`'s "Source components" task, which hadn't been
  updated to match; set it to `[~]` (in progress, not done — variant
  *choice* isn't the same as having the part in hand) with a Notes pointer
  to the PRD table and the DECISIONS entry. Per the user's instruction,
  folded this into the current `design/night-market-theme` branch rather
  than splitting it onto its own branch, even though it's unrelated to the
  UI redesign — the user explicitly asked for this one branch to carry
  both.
- 2026-11-30 — New feature not previously on the board:
  `app/stand-in-drink` ("Drink for them" / "Extra shot", see
  `doc/DECISIONS.md`). Added to `doc/TASKS.md` (unchecked until the user
  tests it), `doc/ARCHITECTURE.md` (two new `events` columns), and
  `doc/DECISIONS.md`. Built on `app/drink-tracking`, which the user keeps
  stacking features on. Needs the matching Supabase migration on
  `vpwlwpyzcgrrpyylmnlb` before sync pushes these rows.
- 2026-11-30 — Also new, same branch: `app/welcome-drink` ("Just
  arrived" list with Pass / Pour per new arrival in the mid-session add
  sheet; `pour_kind = 'welcome'`, also on PASS rows). Updated
  `doc/TASKS.md`, `doc/ARCHITECTURE.md`, `doc/DECISIONS.md`. The pending
  Supabase migration's `pour_kind` CHECK must include 'welcome'.
- 2026-11-30 — Also new, same branch: `app/clean-pump` (Clean pump button
  + end-of-session offer, timed water rinse). Added `CLEAN:<seconds>` and
  `CLEANING`/`CLEANED` to the BLE contract in `doc/ARCHITECTURE.md`,
  pulled the PRD's "flush cycle" out of the out-of-scope list in
  `doc/PRD.md`, and added `doc/TASKS.md` + `doc/DECISIONS.md` entries
  (including a firmware follow-up task). Dev builds run it simulated.
- 2026-12-01 — New feature not previously on the board: `app/custom-theme`
  (Theme screen: System/White/Dark/OLED appearance, accent presets,
  Advanced color picker/HEX for every token; see `doc/DECISIONS.md`).
  Added to `doc/TASKS.md` (unchecked until the user tests it) and
  `doc/DECISIONS.md`; updated the Design system section above (new
  `on-ember` / `on-maroon` tokens, tokens are now theme-driven). Same
  day, the user rejected the first palette as dated (warm beige/brown
  neutrals under every accent), so it was rebuilt: OKLCH-generated,
  accent-tinted neutrals, emerald/red status colors, Rose preset added;
  then the user made White + Ocean the default (Dark/OLED/System and
  Ember are options). No data-model change
  (localStorage only), so `doc/ARCHITECTURE.md` is untouched.
- 2026-12-01 — Behavior change to an existing feature:
  `app/smooth-drag-reorder` rebuilt Who's joining drag-to-reorder
  (reorder on drop instead of mid-drag, bigger handle, auto-scroll; see
  `doc/DECISIONS.md`). Added to `doc/TASKS.md` (unchecked until the user
  tests it) and `doc/DECISIONS.md`; no data-model change.
- 2026-12-01 — Behavior change to existing features:
  `app/session-screen-layout` (sticky Pass/Pour on the session screen,
  mid-session "start tracking a drink" form moved into a sheet, session
  header restyled; see `doc/DECISIONS.md`). Added to `doc/TASKS.md`
  (unchecked until the user tests it) and `doc/DECISIONS.md`; no
  data-model change.
- 2026-12-01 — Process note: the user asked to hold off pushing
  `app/session-screen-layout` and push once when they're done with the
  next batch of features. Until they say otherwise, keep committing
  follow-up features locally on this same branch (one commit per
  feature, still tested by the user first), and give the single push
  command only when they say they're done.
- 2026-12-01 — Behavior change to an existing feature, same branch
  (`app/session-screen-layout`, batched per the process note above):
  `app/end-session-sheet` replaced the three-stage in-header exit bar
  with a one-confirm "End this session?" sheet. Updated `doc/TASKS.md`
  (new entry + "superseded" note on the original confirm task) and
  `doc/DECISIONS.md` (new entry + "superseded" note on "Exit confirm:
  staged overlay").
- 2026-12-01 — Behavior change to `app/clean-pump`, same batched branch:
  `app/pump-clean-reminder` (offer only after real device pours; "Later"
  leaves a reminder card on the start screen and Who's joining until a
  full rinse). Updated `doc/TASKS.md` and `doc/DECISIONS.md`; no
  data-model change (localStorage only).
- 2026-12-01 — Behavior change, same batched branch: `app/app-menu`
  (Who's joining header → compact top bar + grouped Menu sheet; History,
  People, Drinks, Clean pump, Theme are rows in `AppMenuSheet.jsx` now,
  the bar keeps only a tappable device-mode pill + Menu; pump
  reminder slimmed to one row). Add future "go to another screen"
  entries as Menu rows, not header pills. Updated `doc/TASKS.md` and
  `doc/DECISIONS.md`.
- 2026-12-01 — Bug fix, same batched branch:
  `app/mid-session-first-last-name`. The in-session Manage participants
  sheet now uses separate First / Last name fields (add and rename),
  and resume restores first/last from the roster. Any new place that
  adds or renames a participant should take first + last separately,
  never one combined name. Updated `doc/TASKS.md`; no schema change.
- 2026-12-01 — New feature, same batched branch: `app/people-bulk-delete`
  (People screen Select mode: Select all + Remove, via the existing
  confirm dialog; new `deletePeople(ids)`). Updated `doc/TASKS.md` and
  `doc/DECISIONS.md`; no schema change.
- 2026-12-01 — Behavior change, same batched branch: `app/pump-clean-gate`
  (Start session / Resume ask "Clean the pump first" while the reminder
  is on, except resuming the session that dirtied it; "Already cleaned"
  confirms). Updated `doc/TASKS.md` and `doc/DECISIONS.md`. Note: this
  repo has no Prettier config; if you run Prettier use `--no-semi
  --single-quote` or it rewrites files out of house style.
- 2026-12-01 — New feature, same batched branch: `app/drinks-bulk-delete`
  (Drinks screen gets People's Select mode; new `deleteSavedDrinks(ids)`).
  Keep People and Drinks list behavior in step when changing either.
  Updated `doc/TASKS.md` and `doc/DECISIONS.md`; no schema change.
- 2026-12-01 — New feature, same batched branch: `app/person-profile`
  (People → tap a person: stats, drinks-per-session chart, what they
  drink, sessions that open in History and Back to the profile; rename
  moved into the profile). New `src/features/storage/personActivityQueries.js`
  (read-only). Updated `doc/TASKS.md` and `doc/DECISIONS.md`; no schema
  change.
- 2026-12-01 — Follow-up to `app/person-profile`: Report section,
  chart Drinks | mL switch and 3-session minimum, and
  `src/shared/formatNumber.js` (compactNumber / compactVolume). Use
  formatNumber for any number shown in a fixed-width spot so it scales
  past 4 digits. Updated `doc/TASKS.md` and `doc/DECISIONS.md`.
- 2026-12-01 — New feature, same batched branch: `app/drink-profile`
  (Drinks -> tap a drink: stats, "Who loves it" ranked by portion-
  weighted mL, sizes, report, chart, sessions). Profile UI is now shared
  in `src/features/profile/` (profileFormat.js + ProfileParts.jsx); build
  any future profile page from those. New `drinkActivityQueries.js`
  (read-only). Updated `doc/TASKS.md` and `doc/DECISIONS.md`; no schema
  change.
- 2026-12-01 — New feature, same batched branch: `app/reset-all-data`
  (Menu -> Reset all data: type RESET; wipes local tables, pump reminder,
  theme, Who's joining list, and this device's Supabase rows; a pending
  marker makes pull.js finish the online delete before ever pulling
  again). Any new table holding user data must be added to
  `storage/resetQueries.js` and, if synced, `sync/remoteReset.js`.
  Updated `doc/TASKS.md`, `doc/DECISIONS.md`, `doc/ARCHITECTURE.md`.
- 2026-12-01 — Supabase fix, same batched branch: the
  `app/stand-in-drink` / `app/welcome-drink` migration (`events.pour_kind`,
  `events.for_participant_id`) had never been applied, so every sync
  failed ("sync: error"). The user applied it in the SQL Editor; logged in
  `doc/TASKS.md` as backend/events-pour-kind-migration. Lesson: when a
  feature adds a synced column, the Supabase migration must be applied
  (and checked) before testing, or sync breaks for every row, not just
  the new ones. A quick read-only check is a REST
  `select=<column>&limit=0` on the table with the publishable key from
  `.env`.
- 2026-12-01 — New feature, same batched branch: `app/hide-person`
  (People: hide instead of delete, all behind a secret 5-tap unlock on
  the People title; hidden people are left out of name suggestions,
  History session lists/logs and drink "Who loves it", but drink totals
  still count them). New `people.hidden_at` (local + Supabase). Any new
  screen that lists people by name should respect `hidden_at`. Updated
  `doc/TASKS.md`, `doc/DECISIONS.md`, `doc/ARCHITECTURE.md`.
- 2026-12-01 — Behavior change, same batched branch:
  `app/custom-portions` (Light / Standard / Heavy are now per glass and
  editable, Filipino glass picker with a drawn cup; every POUR stores its
  exact mL in new `events.ml`). Any code that needs a pour's mL must use
  `eventMl(e)` / `mlSql()` from `pour/portions.js`, never a fixed size per
  portion. Also fixed: the pump-clean warning truncated on phones.
  Updated `doc/TASKS.md`, `doc/DECISIONS.md`, `doc/ARCHITECTURE.md`.
- 2026-12-01 — Supabase: applied migration `people_hidden_at_and_events_ml`
  on `vpwlwpyzcgrrpyylmnlb` via the Supabase MCP server (the user signed it
  in). Process note: Claude can now apply Supabase migrations itself when
  the MCP server is signed in; inspect the tables/constraints first, apply
  with `apply_migration`, then verify the columns through the REST API with
  the publishable key. Still strictly this one project.
- 2026-12-01 — UI fix, same batched branch: `app/volume-input-polish`
  (VolumeInput is a single field with an inset mL | L pill; Session
  settings stacks Drink name full width over Bottle size). Any new
  drink-size field should use VolumeInput (size it with `widthClass`).
  Updated `doc/TASKS.md`; no schema change.
- 2026-12-01 — Behavior change to `app/custom-theme`, same batched branch:
  `app/dark-theme-polish` (Dark/OLED accent is a deep color with white
  text like White, `autoTextOn` prefers white at >= 3.5:1, OLED cards
  lifted). Tune dark palettes in `accentSet` / `BASE_LC` in
  `themes.js`, and check contrast with `contrastRatio` before changing.
  Updated `doc/TASKS.md` and `doc/DECISIONS.md`; no data-model change.
- 2026-12-01 — Behavior change, same batched branch: `app/icon-v3`
  (launcher icon, native splash, favicon recolored: white tile, cobalt
  art; splash on `#f4f6f8`). To regenerate icons, render with sharp
  installed outside the repo (not a project dependency). Environment
  quirk: `npx cap sync android` fails without TypeScript installed
  (`capacitor.config.ts`). Updated `doc/TASKS.md`, `doc/DECISIONS.md`.
- 2026-12-08 — New branch `ble/esp32-link` (from `main` after PR #30): connects the app
  to the ESP32. Added `firmware/` (first sketch + README), `src/features/ble/protocol.js`
  and `deviceLink.js`; real Pour (`POUR:<ml>`, logged only on `POURED`, Stop button,
  NO_CUP/STOPPED notices, live status pill) and real Clean pump. BLE contract changed:
  `POUR:<ml>` and new `STOPPED`, UUIDs defined. Updated `doc/ARCHITECTURE.md`,
  `doc/TASKS.md`, `doc/DECISIONS.md`, `doc/CONTEXT.md`. Environment quirks found: in
  device-bridge sessions git needs folder delete permission (it deletes its own lock
  files), and the bridge's Linux git sees CRLF line endings as changes unless run with
  `git -c core.autocrlf=true`.
- 2026-12-08 — Same branch (`ble/esp32-link`): Bluetooth connect/disconnect UX pass
  (behavior change). A drop no longer switches to manual silently: `DeviceLostDialog`
  retries ~20s, then Try again / Continue by hand. Added auto-connect on launch
  (Android), `DeviceStatusPill`, reconnect toast + vibration (`DeviceToast`), and Menu →
  Disconnect (`DisconnectDialog`). Connection state lives in `deviceLink.js`
  (`connection`); new BLE code should read it from `useDeviceLink()` rather than keep
  its own copy, and pass `handleDisconnected` to every `BleClient.connect`. Also
  recorded: pump swapped to a 385 diaphragm pump (30 mL/s, calibrated), Clean pump
  options now 10/20 s. Updated `doc/TASKS.md`, `doc/DECISIONS.md`.
- 2026-12-08 — Follow-up, same branch: one-tap Reconnect from manual mode (session
  status pill + top-bar `DeviceStatusPill`) after "Continue by hand" or a disconnect;
  App returns to device mode on deviceLink's 'reconnected' event. Updated
  `doc/TASKS.md`.
- 2026-12-08 — Bug fix + UX, same branch: Connect failed on Android right after
  allowing the turn-on-Bluetooth prompt (adapter checked before the radio was up); now
  waits. Bluetooth off is a calm start-screen state with Turn on Bluetooth (phone) or
  instructions (browser), and the screen continues once it's on; the lost-device dialog
  detects Bluetooth off too. Helpers in `connectDevice.js`: `isBluetoothOn`,
  `turnOnBluetooth`, `watchForBluetoothOn`, `openBluetoothSettings`. Updated
  `doc/TASKS.md`.
- 2026-12-08 — Bug fixes, same branch: the Connected pill no longer disconnects (start
  screen shows the kept link); a deliberate disconnect no longer triggers a phantom
  reconnect (late web disconnect callback), which had broken one-tap Reconnect. Rule
  for future BLE code: clear `deviceLink`'s link state before calling
  `BleClient.disconnect`, never after. Updated `doc/TASKS.md`.
- 2026-12-08 — UI, same branch: session screen's device status is now a card
  (`src/features/ble/SessionDeviceStatus.jsx`) instead of a one-line pill. Updated
  `doc/TASKS.md`.
- 2026-12-08 — Layout fix, same branch: the session screen's mobile grid had an
  implicit column, so one wide item (the status card's Reconnect state) widened every
  row past a phone screen on Chrome Android. Now `grid-cols-[minmax(0,1fr)]` + `min-w-0`.
  Lesson: any CSS grid in this app needs `minmax(0,1fr)` columns at every breakpoint,
  and new rows should let text wrap or truncate inside a `min-w-0` parent.
- 2026-12-08 — New feature, same branch: `app/timer-alarm` (louder time's-up siren +
  vibration). New dependency `@capacitor/haptics`; any new vibration should use
  `src/shared/vibrate.js`, not navigator.vibrate directly (unreliable in the Android
  WebView). Updated `doc/TASKS.md`.
- 2026-12-08 — Follow-ups to `app/timer-alarm`, same branch: the alarm repeats until
  the outcome or a Stop alarm button (2-minute cap), and `app/alarm-sounds` adds 7
  selectable synthesized sounds (`AlarmSoundSheet`, Menu → Alarm sound and the drink
  timer menu). Add new sounds to `ALARM_SOUNDS` + `PATTERNS` in `playBuzzer.js`; keep
  one cycle under ~2.5s so it fits the 3.2s repeat. Updated `doc/TASKS.md`.
- 2026-12-08 — Behavior change, same branch: `app/drink-timer-default` (drink timer on
  by default at 3:00, remembered; 1/2/3/5 min + Custom + Off on Who's joining and in
  session; ticks only last 10s; heads-up at 30s). Use `drinkTimer.js` /
  `DrinkTimerChoices` for any new timer UI. Updated `doc/TASKS.md`, `doc/DECISIONS.md`.
- 2026-12-08 — UX, same branch: `app/session-log-sheet` (session log behind a Log pill
  + bottom sheet on phones; side panel unchanged from md up; header pill labels collapse
  below 420px). Updated `doc/TASKS.md`.
- 2026-12-08 — UX, same branch: `app/drink-timer-dial` (Custom drink timer is a clock
  dial dialog, no keyboard). Lesson: a full-screen dialog opened from inside a
  dropdown/sheet that uses a CSS transform must render through `createPortal(...,
  document.body)`, or `fixed` positions relative to the transformed parent. Prefer
  dials, steppers or chips over number fields for values set mid-session on a phone.
  Updated `doc/TASKS.md`.
- 2026-12-08 — New feature, same branch: `app/last-drink` ("Last drink" card at the top
  of the session log). Updated `doc/TASKS.md`.
- 2026-12-08 — Behavior change, same branch: portion buttons moved into the sticky
  Pass/Pour bar (`app/portion-in-reach`); each session starts on Standard
  (`app/portion-default`, was "last pick carries over"). Anything that must always be
  reachable on the session screen belongs in that sticky bar, not further down the page.
  Updated `doc/TASKS.md`.
- 2026-12-08 — Same branch: portion buttons full size again with the glass as a cup
  button in the same sticky row; `app/pass-confirm` (Pass asks first). Updated
  `doc/TASKS.md`.
- 2026-12-08 — Same branch: `app/one-screen-controls` (stand-in pills + Undo in the
  sticky bar, participant count as a People badge, TurnRing 184px on short screens).
  Updated `doc/TASKS.md`.
- 2026-12-08 — Behavior change, same branch: `app/glass-default` (each session starts
  on the Shot glass, 30 mL, alongside Standard). Updated `doc/TASKS.md`.
- 2026-12-08 — New step, same branch: `app/glass-check` (Start session → "Which glass
  tonight?" `GlassPickDialog`; tapping a glass starts). Updated `doc/TASKS.md`,
  `doc/DECISIONS.md`.
- 2026-12-08 — Same branch: Who's joining no longer has a Glass & portion picker; the
  Start session glass step sets glass + starting portion. Updated `doc/TASKS.md`.
- 2026-12-08 — Layout, same branch: `app/one-screen-session` (phones: session screen is
  one 100dvh screen, controls pinned at the bottom, only the middle may scroll).
  Process note: layout changes can be checked without the user by building a throwaway
  entry (a temp `*-preview.html` + `src/*-preview.jsx` + `vite.preview.config.js` with
  its own outDir), staging the output into the container, and screenshotting it with
  Python Playwright + `/usr/bin/google-chrome` at phone sizes; delete the temp files
  afterwards. Updated `doc/TASKS.md`.
- 2026-12-08 — Layout, same branch: `app/start-fits` (start screen fits one phone screen;
  shorter-screen sizes via `[@media(max-height:760px)]`). Use 100dvh, not 100vh /
  min-h-screen, for full-screen phone layouts. Updated `doc/TASKS.md`.
- 2026-12-09 — Docs only, same branch: brought stale docs up to date. "Current state"
  above rewritten (it still described the October redesign branch); `doc/CONTEXT.md`
  phase and blockers now match the built app and hardware; `doc/PRD.md` and the
  `doc/ARCHITECTURE.md` diagram now show the 385 diaphragm pump, per-glass portions,
  Arduino firmware, and named sessions as shipped. No behavior change.
- 2026-12-09 — New feature, same branch: `app/connect-pour` (pour sound + stream
  animation on the start screen when Bluetooth connects; `playPour()` in
  `src/shared/playBuzzer.js`). Updated `doc/TASKS.md`.
- 2026-12-09 — New feature, same branch: `app/pour-sounds` (sound + vibration while
  the pump pours or rinses). Any new "pump is running" moment should use
  `startPourFeedback` in `src/features/pour/pourFeedback.js`, not its own sound or
  vibration. Updated `doc/TASKS.md`.
- 2026-12-09 — Behavior change, same branch: `app/clean-then-continue` (a rinse started
  from "Clean the pump first" ends on a Start session / Resume button that goes straight
  into the session, instead of Done). Lesson: a dialog that interrupts an action should
  hand that action on to whatever it opens, not drop it. Updated `doc/TASKS.md`,
  `doc/DECISIONS.md`.
- 2026-12-11 — New feature, same branch: `app/prime-hose` ("Fill the hose first" before
  a device session starts). Updated `doc/TASKS.md`.
- 2026-12-11 — Behavior change, same branch: `fw/poured-on-stop` (the firmware sends
  `POURED` when the pump stops, before the scale's weigh-in). Lesson: a status the app
  keys sound or UI to must go out when the thing actually happens, not after follow-up
  work. Updated `doc/TASKS.md`.
- 2026-12-11 — Behavior change, same branch: `app/no-cup-dialog` (a NO_CUP refusal opens
  a dialog with live cup detection and a retry, instead of a banner). Updated
  `doc/TASKS.md`.
- 2026-12-11 — Behavior change, same branch: `app/real-pour-sound` (physically modelled
  pour in `src/shared/pourSynth.js`, recorded CC0 clink/chime in `src/shared/sounds/`).
  New sounds should reuse these rather than add new synth tones. Updated
  `doc/TASKS.md`, `doc/DECISIONS.md`.
- 2026-12-11 — New feature, same branch: `app/pour-sound-style` (Menu → Pour sound:
  Realistic / Classic / Vibrate only / Off, like Alarm sound). Any new pump sound should
  go through `startPourSound` so it follows this choice. Updated `doc/TASKS.md`.
- 2026-12-11 — Behavior change, same branch: `app/hide-debug-badges` (auth / db / sync
  pills hidden behind `SHOW_DEBUG_BADGES` in `src/App.jsx`). Updated `doc/TASKS.md`.
- 2026-12-12 — New feature, new branch `app/reorder-mid-session` (from `ble/esp32-link`):
  drag / arrows to change the turn order in Manage participants. The drag now lives in
  `src/shared/hooks/useDragReorder.js` + `DragHandle.jsx`; any new reorderable list
  should use those. New `participants.seat` (local + Supabase): anything that lists a
  session's participants "in turn order" must sort by `COALESCE(seat, 0), rowid`, not
  `rowid`. Process note: the Supabase project can be paused (status INACTIVE); check
  `get_project` before a migration and ask the user before restoring it. Updated
  `doc/TASKS.md`, `doc/DECISIONS.md`, `doc/ARCHITECTURE.md`.
- 2026-12-12 — UI, same branch: `app/manage-participants-polish` (Manage participants
  redesigned: seat numbers, status line under each name, inline pause reasons, fixed
  header with a scrolling body). Process note: on this Windows machine there's no
  Playwright, but headless Edge works for layout checks
  (`msedge --headless=new --screenshot`); it won't go below ~500px wide, so load the
  preview inside a 390px `<iframe>` on a host page. Updated `doc/TASKS.md`.
- 2026-12-12 — Behavior change, same branch: `app/stand-in-list-all` (Drink for them /
  Extra shot list everyone; the turn owner and paused people are greyed out with a
  reason instead of left out). Lesson: a picker that can't offer someone should show
  them disabled with why, not hide them. Updated `doc/TASKS.md`.
- 2026-12-12 — Fix, same branch: `app/ring-long-names` (TurnRing sizes the current
  name to fit, up to three lines). Process note: check layouts with a lot of data too
  (20+ people, long names), not just the happy path. Updated `doc/TASKS.md`.
- 2026-12-12 — New feature, same branch: `app/turn-voice` (the phone says the first
  name, "Juan", when the turn moves; speaker button under the ring + Menu → Say whose turn;
  new dependency `@capacitor-community/text-to-speech`). Any new spoken prompt should
  go through `turnVoice.js`. Menu rows can now be switches (`toggle` on an item in
  `AppMenuSheet.jsx`). Environment: `npx cap sync android` works after
  `npm install --no-save typescript` (doesn't touch package.json). Updated
  `doc/TASKS.md`, `doc/DECISIONS.md`.
- 2026-12-12 — Behavior change, same branch: `app/portion-editor-v2` (Glass & portions
  editor rebuilt: three stepper rows, editing doesn't change the pour, Custom glass
  size by stepper in both the editor and the Start session picker). Any new "set a
  size/number" control should use `src/shared/components/Stepper.jsx`. Updated
  `doc/TASKS.md`, `doc/DECISIONS.md`.
