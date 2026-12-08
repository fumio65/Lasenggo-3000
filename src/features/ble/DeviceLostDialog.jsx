import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { BluetoothIcon } from '../../shared/components/BluetoothIcon'
import { isBluetoothOn, turnOnBluetooth, watchForBluetoothOn } from './connectDevice'

const IS_WEB = Capacitor.getPlatform() === 'web'

/**
 * app/ble-reconnect-handling: shown over any screen when the Lasenggo 3000
 * drops in device mode. While `connection` is 'reconnecting' it retries on
 * its own (deviceLink.runReconnect, ~20s) and says so; once it's 'lost' it
 * asks: Try again, or Continue by hand (switches to manual mode).
 *
 * app/ble-turn-on: if the retries failed because Bluetooth itself is off
 * (switched off from quick settings, airplane mode), it says so, offers
 * "Turn on Bluetooth" on a phone, and retries by itself once it's back on.
 *
 * Not dismissable by backdrop or Escape: until one of those is picked,
 * Pour can't work, and the round shouldn't carry on without knowing.
 */
export function DeviceLostDialog({ connection, droppedDuringPour, onRetry, onContinueByHand }) {
  const retrying = connection === 'reconnecting'
  const [bluetoothOff, setBluetoothOff] = useState(false)

  useEffect(() => {
    if (retrying) return undefined
    let alive = true
    let stopWatching = () => {}
    isBluetoothOn().then((on) => {
      if (!alive || on) return
      setBluetoothOff(true)
      stopWatching = watchForBluetoothOn(() => {
        setBluetoothOff(false)
        onRetry()
      })
    })
    return () => {
      alive = false
      stopWatching()
    }
  }, [retrying, onRetry])

  async function handleTurnOn() {
    if (await turnOnBluetooth()) {
      setBluetoothOff(false)
      onRetry()
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="device-lost-title"
        aria-describedby="device-lost-desc"
        className="w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light"
      >
        <div className="flex items-start gap-3">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-maroon/15 text-maroon-dim">
            <BluetoothIcon className="h-5 w-5" />
            {retrying && (
              <span
                className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-maroon-dim"
                aria-hidden="true"
              />
            )}
          </span>
          <div className="min-w-0 space-y-1" aria-live="polite">
            <h2 id="device-lost-title" className="font-display text-lg font-semibold text-paper">
              {retrying ? 'Lasenggo 3000 disconnected' : bluetoothOff ? 'Bluetooth is off' : 'Couldn’t reconnect'}
            </h2>
            <p id="device-lost-desc" className="text-sm text-paper-dim">
              {retrying
                ? 'Reconnecting… Keep the device switched on and close to your phone.'
                : bluetoothOff
                  ? IS_WEB
                    ? 'Turn Bluetooth back on on this computer. It reconnects by itself once it’s on.'
                    : 'Turn Bluetooth back on to reconnect. It reconnects by itself once it’s on.'
                  : 'Check that the Lasenggo 3000 is on and nearby, then try again. Or keep the round going and log pours by hand.'}
            </p>
            {droppedDuringPour && (
              <p className="text-sm text-maroon-dim">
                A pour was cut off: the pump stopped and it wasn’t logged. Check the cup before pouring again.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {!retrying && bluetoothOff && !IS_WEB && (
            <button
              type="button"
              autoFocus
              onClick={handleTurnOn}
              className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
            >
              Turn on Bluetooth
            </button>
          )}
          {!retrying && !bluetoothOff && (
            <button
              type="button"
              autoFocus
              onClick={onRetry}
              className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-semibold text-on-ember transition active:scale-95"
            >
              Try again
            </button>
          )}
          <button
            type="button"
            onClick={onContinueByHand}
            className="w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper ring-1 ring-smoke-light transition active:scale-95"
          >
            Continue by hand
          </button>
        </div>
      </div>
    </div>
  )
}
