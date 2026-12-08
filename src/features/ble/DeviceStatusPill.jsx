import { BluetoothIcon } from '../../shared/components/BluetoothIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { useDeviceLink } from './deviceLink'

/**
 * app/ble-status-pill: the device connection at a glance, in the Who's
 * joining top bar.
 *   Device mode:  Connected (green) · Reconnecting… · Disconnected (red, tap
 *                 to reconnect)
 *   Manual mode:  Reconnect (when a device is known: after "Continue by
 *                 hand", a disconnect, or on Android a remembered one), or
 *                 plain Manual. A failed one-tap reconnect shows red.
 * Tapping Connected / Manual opens the mode picker (onChangeMode), as before.
 */
export function DeviceStatusPill({ mode, onChangeMode, onReconnect }) {
  const { connection, lastDeviceId } = useDeviceLink()
  const hardware = mode === 'hardware'

  let state
  if (connection === 'reconnecting') state = 'reconnecting'
  else if (hardware) state = connection === 'connected' ? 'connected' : 'down'
  else if (lastDeviceId) state = connection === 'lost' ? 'retry-failed' : 'reconnect'
  else state = 'manual'

  const look = {
    manual: 'bg-smoke text-paper-dim ring-smoke-light hover:bg-smoke-light hover:text-paper',
    reconnect: 'bg-smoke text-paper ring-smoke-light hover:bg-smoke-light',
    connected: 'bg-bamboo/12 text-bamboo ring-bamboo/35 hover:bg-bamboo/20',
    reconnecting: 'bg-ember/12 text-ember ring-ember/35',
    down: 'bg-maroon/12 text-maroon-dim ring-maroon/40 hover:bg-maroon/20',
    'retry-failed': 'bg-maroon/12 text-maroon-dim ring-maroon/40 hover:bg-maroon/20',
  }[state]
  const label = {
    manual: 'Manual',
    reconnect: 'Reconnect',
    connected: 'Connected',
    reconnecting: 'Reconnecting…',
    down: 'Disconnected',
    'retry-failed': 'Try again',
  }[state]
  const aria = {
    manual: 'Mode: manual, no device. Change mode',
    reconnect: 'Manual mode. Reconnect to Lasenggo 3000',
    connected: 'Lasenggo 3000 connected. Change mode',
    reconnecting: 'Reconnecting to Lasenggo 3000',
    down: 'Lasenggo 3000 disconnected. Tap to reconnect',
    'retry-failed': 'Couldn’t reconnect to Lasenggo 3000. Tap to try again',
  }[state]
  const reconnects = state === 'down' || state === 'reconnect' || state === 'retry-failed'
  const dot = {
    connected: 'bg-bamboo',
    reconnecting: 'animate-pulse bg-ember',
    down: 'bg-maroon',
    'retry-failed': 'bg-maroon',
  }[state]

  return (
    <button
      type="button"
      onClick={reconnects ? onReconnect : onChangeMode}
      disabled={state === 'reconnecting'}
      aria-label={aria}
      title={reconnects ? 'Reconnect to Lasenggo 3000' : 'Change mode'}
      className={`flex h-10 items-center gap-1.5 rounded-full pl-3 pr-2.5 text-sm font-semibold ring-1 transition active:scale-95 disabled:active:scale-100 ${look}`}
    >
      {state === 'manual' ? (
        <GlassIcon className="h-4 w-4" />
      ) : (
        <span className="relative flex">
          <BluetoothIcon className="h-4 w-4" />
          {dot && (
            <span className={`absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
          )}
        </span>
      )}
      {label}
      {state !== 'reconnecting' && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 opacity-70" aria-hidden="true">
          {reconnects ? <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" /> : <path d="m6 9 6 6 6-6" />}
        </svg>
      )}
    </button>
  )
}
