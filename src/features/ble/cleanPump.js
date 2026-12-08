import { Command } from './protocol'
import { isLinked, sendCommand, stopDevice } from './deviceLink'

/**
 * app/clean-pump: runs water through the pump and food-grade hose for a
 * set number of seconds (ARCHITECTURE.md's `CLEAN:<seconds>` command), and
 * stops it early (`STOP`, the same command that stops a pour).
 *
 * ble/esp32-link: real once a Lasenggo 3000 is connected. Without one
 * (dev builds in manual mode) it stays simulated: the dialog's own
 * countdown runs and nothing is sent. The dialog's timer matches the
 * device's, so it doesn't wait for `CLEANED`.
 */
// 10s default (~300 mL through the 385 diaphragm pump at ~30 mL/s), 20s for a
// longer rinse. Were 30/60 for the slow peristaltic pump.
export const CLEAN_DURATIONS = [10, 20]

/** True when there's no device to send the rinse to. */
export function isCleanSimulated() {
  return !isLinked()
}

export async function startClean(seconds) {
  if (!isLinked()) return
  await sendCommand(Command.clean(seconds))
}

export async function stopClean() {
  if (!isLinked()) return
  await stopDevice()
}
