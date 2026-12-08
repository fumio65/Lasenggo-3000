/**
 * The Bluetooth contract between the app and the ESP32 (doc/ARCHITECTURE.md
 * -> "BLE API"; firmware copy at the top of
 * firmware/lasenggo3000/lasenggo3000.ino). Change all three together.
 *
 * Commands and statuses are short plain-text strings, not JSON
 * (doc/EXAMPLES.md), so the firmware can parse them without a library.
 */

// Advertised name, per ARCHITECTURE.md / CONTEXT.md (no space).
export const DEVICE_NAME = 'Lasenggo3000'

export const SERVICE_UUID = '16eecd18-b969-480d-a96d-670f5652d189'
export const COMMAND_CHAR_UUID = '0d367ea4-a557-4f1d-893f-be7de1d401ea'
export const STATUS_CHAR_UUID = '7dd618a1-113a-45d0-bac6-d5cd88991276'

// The firmware refuses anything bigger (MAX_POUR_ML).
export const MAX_POUR_ML = 250

export const Command = {
  pour: (ml) => `POUR:${Math.max(1, Math.min(MAX_POUR_ML, Math.round(ml)))}`,
  tare: () => 'TARE',
  stop: () => 'STOP',
  clean: (seconds) => `CLEAN:${Math.round(seconds)}`,
}

export const STATUSES = [
  'READY', // idle, no cup (or no scale fitted)
  'CUP_DETECTED', // cup on the platform, empty
  'NO_CUP', // a pour was refused: no cup
  'POURING', // pump running
  'POURED', // pour finished
  'STOPPED', // pour stopped early (STOP, or the cup was lifted mid-pour)
  'HAS_DRINK', // liquid confirmed in the cup (LED on)
  'EMPTY', // cup came back empty (LED off)
  'CLEANING', // clean cycle running
  'CLEANED', // clean cycle finished or stopped
]

/** Short label for the session screen's status pill. */
export function statusLabel(status) {
  switch (status) {
    case 'CUP_DETECTED':
      return 'Cup ready'
    case 'NO_CUP':
      return 'No cup on the device'
    case 'POURING':
      return 'Pouring…'
    case 'HAS_DRINK':
      return 'Drink in the cup'
    case 'EMPTY':
      return 'Cup is empty'
    case 'CLEANING':
      return 'Cleaning…'
    default:
      return 'Lasenggo 3000 connected'
  }
}
