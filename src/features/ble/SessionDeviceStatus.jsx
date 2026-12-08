import { BluetoothIcon } from '../../shared/components/BluetoothIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'

/**
 * ble/session-status-card: the device's state on the session screen, as a
 * small card instead of a one-line pill. Icon tile (tinted by state, with a
 * status dot), a title, a live detail line, and an action on the right when
 * there is one (Reconnect / Try again in manual mode).
 *
 * Calm on purpose: TurnRing is this screen's one animated moment, so the
 * only motion here is the status dot and a thin bar while the pump runs.
 */

const DEVICE_DETAIL = {
  READY: 'Ready to pour',
  CUP_DETECTED: 'Cup on the platform',
  NO_CUP: 'No cup on the platform',
  HAS_DRINK: 'Drink in the cup',
  EMPTY: 'Cup is empty',
  CLEANING: 'Cleaning…',
}

const TONES = {
  good: { tile: 'bg-bamboo/12 text-bamboo', dot: 'bg-bamboo', ring: 'ring-smoke-light' },
  busy: { tile: 'bg-ember/12 text-ember', dot: 'animate-pulse bg-ember', ring: 'ring-ember/35' },
  bad: { tile: 'bg-maroon/12 text-maroon-dim', dot: 'bg-maroon', ring: 'ring-maroon/35' },
  neutral: { tile: 'bg-smoke-light/70 text-paper-dim', dot: null, ring: 'ring-smoke-light' },
}

export function SessionDeviceStatus({
  mode,
  connection,
  deviceStatus,
  isPouring,
  pouringMl,
  drinkerName,
  canQuickReconnect,
  onReconnect,
}) {
  const hardware = mode === 'hardware'
  const reconnecting = connection === 'reconnecting'

  let tone
  let icon = 'bt'
  let title
  let detail
  let action = null
  let tag = null

  if (hardware && isPouring) {
    tone = 'busy'
    title = pouringMl ? `Pouring ${pouringMl} mL…` : 'Pouring…'
    detail = 'Tap Stop to cut the pump'
  } else if (hardware && connection !== 'connected') {
    tone = reconnecting ? 'busy' : 'bad'
    title = reconnecting ? 'Reconnecting…' : 'Disconnected'
    detail = reconnecting ? 'Lasenggo 3000 dropped. Keep it close.' : 'Lasenggo 3000 isn’t answering'
  } else if (hardware) {
    tone = deviceStatus === 'NO_CUP' ? 'bad' : 'good'
    title = drinkerName ? `${drinkerName} is drinking` : 'Lasenggo 3000'
    detail = DEVICE_DETAIL[deviceStatus] ?? 'Ready to pour'
    tag = 'Connected'
  } else if (canQuickReconnect) {
    icon = reconnecting ? 'bt' : 'glass'
    tone = reconnecting ? 'busy' : connection === 'lost' ? 'bad' : 'neutral'
    title = reconnecting ? 'Reconnecting…' : 'Logging by hand'
    detail = reconnecting
      ? 'Bringing Lasenggo 3000 back'
      : connection === 'lost'
        ? 'Couldn’t reach Lasenggo 3000'
        : 'Lasenggo 3000 isn’t connected'
    if (!reconnecting) action = connection === 'lost' ? 'Try again' : 'Reconnect'
  } else {
    icon = 'glass'
    tone = 'neutral'
    title = drinkerName ? `${drinkerName} is drinking` : 'Logging by hand'
    detail = 'No device this session'
  }

  const t = TONES[tone]

  return (
    <div
      className={`relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl bg-smoke px-3 py-2.5 ring-1 ${t.ring}`}
      role="status"
      aria-live="polite"
    >
      <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${t.tile}`}>
        {icon === 'glass' ? <GlassIcon className="h-5 w-5" /> : <BluetoothIcon className="h-5 w-5" />}
        {t.dot && (
          <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-smoke ${t.dot}`} aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-display text-sm font-semibold text-paper">{title}</span>
          {tag && (
            <span className="shrink-0 rounded-full bg-bamboo/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-bamboo-dim">
              {tag}
            </span>
          )}
        </span>
        <span className={`block text-xs leading-snug ${tone === 'bad' ? 'text-maroon-dim' : 'text-paper-dim'}`}>{detail}</span>
      </span>

      {action && (
        <button
          type="button"
          onClick={onReconnect}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-ember px-3 py-1.5 text-xs font-semibold text-on-ember transition active:scale-95"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
          </svg>
          {action}
        </button>
      )}

      {hardware && isPouring && <span className="pour-progress absolute inset-x-0 bottom-0 h-0.5" aria-hidden="true" />}
    </div>
  )
}
