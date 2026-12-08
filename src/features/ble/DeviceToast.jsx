import { useEffect, useState } from 'react'
import { onLinkEvent } from './deviceLink'
import { BluetoothIcon } from '../../shared/components/BluetoothIcon'
import { vibrate } from '../../shared/vibrate'

const SHOW_MS = 2600

/**
 * app/ble-reconnect-handling: a short toast when the link comes back, plus
 * a vibration on both drop and return (one long buzz for lost, two short
 * for reconnected). The drop itself is explained in DeviceLostDialog, so
 * it gets no toast. Only active in device mode.
 */
export function DeviceToast({ active }) {
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!active) return undefined
    let timer
    const off = onLinkEvent((event) => {
      if (event === 'lost') {
        vibrate(400)
        return
      }
      if (event === 'reconnected') {
        vibrate([60, 80, 60])
        setToast({ key: Date.now(), text: 'Reconnected to Lasenggo 3000' })
        clearTimeout(timer)
        timer = setTimeout(() => setToast(null), SHOW_MS)
      }
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [active])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4" aria-live="polite">
      {toast && (
        <div
          key={toast.key}
          className="toast-in flex items-center gap-2 rounded-full bg-smoke px-4 py-2 text-sm font-semibold text-bamboo-dim shadow-lg shadow-ink/20 ring-1 ring-bamboo/40"
        >
          <BluetoothIcon className="h-4 w-4" />
          {toast.text}
        </div>
      )}
    </div>
  )
}
