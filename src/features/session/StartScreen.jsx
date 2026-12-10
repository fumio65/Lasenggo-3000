import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { cancelSearch, connectToDevice, disconnectDevice, openBluetoothSettings, watchForBluetoothOn } from '../ble/connectDevice'
import { getRememberedDevice, isLinked, setAutoConnect, useDeviceLink } from '../ble/deviceLink'
import { PumpCleanBanner } from '../pour/PumpCleanBanner'
import { playPour } from '../../shared/playBuzzer'

// Six dots around the ring, starting at the top and going clockwise, in
// the same 108-unit space as the app icon.
const DOTS = [0, 60, 120, 180, 240, 300].map((deg) => {
  const a = (deg * Math.PI) / 180
  return { x: 54 + 26 * Math.sin(a), y: 54 - 26 * Math.cos(a), delay: (deg / 60) * 0.18 }
})

const IS_WEB = Capacitor.getPlatform() === 'web'

// app/connect-pour: how long the "connected" pour plays before moving on.
const POUR_MS = 1750

// What the circle says in each state. Failure codes come from
// connectDevice.js's ConnectError.
const MESSAGES = {
  idle: { title: 'Tap to connect', body: 'Turn on your Lasenggo 3000 and keep it nearby.' },
  searching: { title: 'Looking for Lasenggo 3000…', body: 'Keep the device on and close to your phone.' },
  auto: { title: 'Connecting to your Lasenggo 3000…', body: 'The one you used last time. Keep it on and nearby.' },
  connected: { title: 'Connected', body: 'Lasenggo 3000 is ready.' },
  // Came back here (tapped the Connected pill) while still connected: the
  // link is kept, and the circle just carries on with it.
  linked: { title: 'Connected to Lasenggo 3000', body: 'Tap the circle to keep using it.' },
  'not-found': {
    title: "Couldn't find Lasenggo 3000",
    body: 'Make sure it’s switched on and nearby, then tap the circle to try again.',
  },
  // app/ble-turn-on: browsers can't switch Bluetooth on, phones can (with a
  // prompt). Either way the screen carries on by itself once it's on.
  'bluetooth-off': IS_WEB
    ? {
        title: 'Turn on Bluetooth on this computer',
        body: 'On Windows: Settings → Bluetooth & devices → Bluetooth. This screen continues once it’s on.',
      }
    : { title: 'Bluetooth is off', body: 'Turn it on to connect. We’ll keep going as soon as it’s on.' },
  'bluetooth-ready': { title: 'Bluetooth is on', body: 'Tap the circle to connect.' },
  permission: {
    title: 'Bluetooth permission needed',
    body: 'Allow Nearby devices for Lasenggo in your phone’s settings, then try again.',
  },
  unsupported: {
    title: 'Bluetooth isn’t available here',
    body: 'This phone or browser can’t use Bluetooth. You can still use the app without the device.',
  },
  'connect-failed': {
    title: 'Couldn’t connect',
    body: 'Found the device, but connecting failed. Tap the circle to try again.',
  },
}

/**
 * app/session-mode + app/ble-connect: shown every time the app opens,
 * after the splash. The big circle is the app's own mark (six dots around
 * a shot glass): tapping it turns on Bluetooth and searches for the
 * device, the dots light up in sequence while it searches, and on success
 * they all light and the glass fills before continuing (app/connect-pour:
 * a stream pours from the top dot into the glass, with a pouring sound and
 * a clink, only on a fresh connect, not when coming back to a kept link). Tapping it again
 * while searching cancels. "Use without the device" stays one tap away
 * underneath for manual rounds.
 *
 * app/ble-auto-connect: on the app's first open (Android), if the last
 * session used the device and it wasn't disconnected on purpose, this
 * starts connecting to it right away ("Connecting to your Lasenggo
 * 3000…"); Cancel or "Use without the device" stop it. Not on web: Web
 * Bluetooth can only connect after a tap.
 */
let autoTried = false

export function StartScreen({ onChooseManual, onConnected }) {
  const [status, setStatus] = useState(() => (isLinked() ? 'linked' : 'idle'))
  const { connection } = useDeviceLink()

  // Keep 'linked' honest: show it whenever the device is connected while
  // nothing else is going on, and drop it if the device goes away.
  useEffect(() => {
    if (status === 'linked' && connection !== 'connected') setStatus('idle')
    else if (status === 'idle' && connection === 'connected') setStatus('linked')
  }, [status, connection])
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    // Only once per app launch: coming back here to switch modes shouldn't
    // reconnect behind the user's back.
    if (!autoTried) {
      autoTried = true
      if (Capacitor.getPlatform() !== 'web' && getRememberedDevice()?.autoConnect && !isLinked()) handleCircle(true)
    }
    return () => {
      mounted.current = false
      cancelSearch()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleCircle(auto = false) {
    if (status === 'connected') return
    if (status === 'linked') {
      onConnected()
      return
    }
    if (status === 'searching' || status === 'auto') {
      cancelSearch()
      return
    }
    setStatus(auto === true ? 'auto' : 'searching')
    try {
      const deviceId = await connectToDevice({ auto: auto === true })
      if (!mounted.current) return
      setStatus('connected')
      playPour()
      // Let the pour (stream, glass fills, clink) land before moving on.
      setTimeout(() => mounted.current && onConnected(deviceId), POUR_MS)
    } catch (err) {
      if (!mounted.current) return
      // A launch-time attempt that fails just falls back to "Tap to
      // connect": nobody asked yet, so no error message.
      if (auto === true) setStatus('idle')
      else setStatus(err?.code === 'cancelled' ? 'idle' : err?.code in MESSAGES ? err.code : 'not-found')
    }
  }

  // app/ble-turn-on: while Bluetooth is off, watch for it coming on. The
  // phone carries straight on with the search; a browser needs a tap to
  // open its device picker, so it just says "Bluetooth is on".
  useEffect(() => {
    if (status !== 'bluetooth-off') return undefined
    return watchForBluetoothOn(() => {
      if (!mounted.current) return
      if (IS_WEB) setStatus('bluetooth-ready')
      else handleCircle()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const searching = status === 'searching' || status === 'auto'
  const visual = searching
    ? 'searching'
    : status === 'bluetooth-ready' || status === 'bluetooth-off'
      ? 'idle'
      : status === 'linked'
        ? 'connected'
      : ['idle', 'connected'].includes(status)
        ? status
        : 'failed'
  const message = MESSAGES[status] ?? MESSAGES['not-found']
  const isFailure = visual === 'failed'

  return (
    // app/start-fits: one screen on a phone. 100dvh follows the browser's
    // visible height (address bar in or out); on screens under 760px tall the
    // circle, gaps and message area shrink so "Use without the device" is
    // never below the fold.
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ink px-6 py-10 text-paper [@media(max-height:760px)]:py-5">
      <div className="flex w-full max-w-md flex-col items-center gap-8 [@media(max-height:760px)]:gap-4">
        <header className="space-y-2 text-center">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Lasenggo</h1>
          <p className="text-sm text-paper-dim">How are you pouring tonight?</p>
        </header>

        {/* app/pump-clean-reminder: first thing seen on opening the app if
            the last session skipped the rinse. */}
        <PumpCleanBanner compact deviceConnected={status === 'linked'} />

        <div
          className="flex flex-col items-center gap-4 [@media(max-height:760px)]:gap-3"
          data-state={visual}
          data-pour={status === 'connected' ? 'on' : undefined}
        >
          <button
            type="button"
            onClick={() => handleCircle()}
            disabled={status === 'connected'}
            aria-label={
              searching
                ? 'Stop searching for Lasenggo 3000'
                : status === 'linked'
                  ? 'Keep using the connected Lasenggo 3000'
                  : 'Connect to Lasenggo 3000 over Bluetooth'
            }
            className="relative h-60 w-60 rounded-full bg-smoke/60 ring-1 ring-smoke-light transition active:scale-95 disabled:active:scale-100 [@media(max-height:760px)]:h-56 [@media(max-height:760px)]:w-56"
          >
            <svg viewBox="22 22 64 64" className="h-full w-full p-6 text-ember" aria-hidden="true">
              {/* app/connect-pour: falls from the top dot into the glass. */}
              <line
                className="connect-stream"
                x1="54"
                y1="33"
                x2="54"
                y2="63"
                pathLength="100"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle className="connect-ring" cx="54" cy="54" r="26" fill="none" stroke="currentColor" strokeWidth="0.9" />
              {DOTS.map((d, i) => (
                <circle
                  key={i}
                  className="connect-dot"
                  cx={d.x}
                  cy={d.y}
                  r="4.5"
                  fill="currentColor"
                  style={{ animationDelay: `${d.delay}s` }}
                />
              ))}
              <g transform="translate(54 54) scale(0.42) translate(-40 -61)">
                <clipPath id="connect-glass-inside">
                  <path d="M16 32 H64 L58.4 90 H21.6 Z" />
                </clipPath>
                <rect
                  className="connect-liquid"
                  x="0"
                  y="54"
                  width="80"
                  height="38"
                  fill="currentColor"
                  opacity="0.9"
                  clipPath="url(#connect-glass-inside)"
                />
                <path d="M14 30 H66 L60 92 H20 Z" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinejoin="round" />
                <line x1="19.4" y1="84" x2="60.6" y2="84" stroke="currentColor" strokeWidth="3.2" />
              </g>
            </svg>
          </button>

          {/* Fixed minimum height so the circle and title don't shift as the
              message changes length between states. */}
          <div className="min-h-[7.5rem] space-y-1 text-center [@media(max-height:760px)]:min-h-[5.5rem]" aria-live="polite">
            <p className={`font-display text-lg font-semibold ${isFailure ? 'text-maroon-dim' : 'text-paper'}`}>
              {message.title}
            </p>
            <p className="mx-auto max-w-xs text-sm text-paper-dim">{message.body}</p>
            {status === 'bluetooth-off' && !IS_WEB && (
              <div className="flex flex-col items-center gap-1 pt-2">
                <button
                  type="button"
                  onClick={() => handleCircle()}
                  className="rounded-full bg-ember px-5 py-2 text-sm font-semibold text-on-ember transition active:scale-95"
                >
                  Turn on Bluetooth
                </button>
                <button
                  type="button"
                  onClick={openBluetoothSettings}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-paper-dim transition hover:text-paper"
                >
                  Open Bluetooth settings
                </button>
              </div>
            )}
            {searching && (
              <button
                type="button"
                onClick={cancelSearch}
                className="mt-1 rounded-full px-3 py-1 text-xs font-semibold text-paper-dim transition hover:text-paper"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            cancelSearch()
            // Chose manual: let go of a device that's still connected (the
            // Reconnect pill can bring it back), and don't auto-connect
            // next launch either.
            if (isLinked()) disconnectDevice()
            setAutoConnect(false)
            onChooseManual()
          }}
          disabled={status === 'connected'}
          className="flex w-full items-center gap-3 rounded-2xl bg-smoke px-4 py-3 text-left ring-1 ring-smoke-light transition hover:bg-smoke-light active:scale-[0.98] disabled:opacity-40"
        >
          <span className="rounded-xl bg-smoke-light p-2 text-paper-dim">
            <GlassIcon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-paper">Use without the device</span>
            <span className="block text-xs text-paper-dim">Log pours by hand. Everything else works the same.</span>
          </span>
        </button>
      </div>
    </div>
  )
}
