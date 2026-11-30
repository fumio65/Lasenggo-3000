/**
 * app/clean-pump: runs water through the pump and food-grade hose for a
 * set number of seconds (ARCHITECTURE.md's `CLEAN:<seconds>` command), and
 * stops it early (`STOP`, the same command that stops a pour).
 *
 * Simulated for now, same as Pour: the firmware hasn't defined its GATT
 * service/characteristic UUIDs yet (see connectDevice.js), so there's
 * nothing to write to. The dialog runs its own countdown either way; once
 * the COMMAND characteristic exists, these two functions are the only
 * place that changes — write the command, and later let the device's
 * `CLEANED` status end the countdown instead of the app's timer.
 */
export const CLEAN_DURATIONS = [30, 60]

export const CLEAN_IS_SIMULATED = true

// eslint-disable-next-line no-unused-vars
export async function startClean(deviceId, seconds) {
  // TODO(app/ble-commands): write `CLEAN:${seconds}` to the COMMAND characteristic.
}

// eslint-disable-next-line no-unused-vars
export async function stopClean(deviceId) {
  // TODO(app/ble-commands): write `STOP` to the COMMAND characteristic.
}
