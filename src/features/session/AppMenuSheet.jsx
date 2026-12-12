import { useEffect } from 'react'
import { HistoryIcon } from '../../shared/components/HistoryIcon'
import { PeopleIcon } from '../../shared/components/PeopleIcon'
import { GlassIcon } from '../../shared/components/GlassIcon'
import { PaletteIcon } from '../../shared/components/PaletteIcon'
import { DropletIcon } from '../../shared/components/DropletIcon'
import { SpeakerIcon } from '../../shared/components/SpeakerIcon'
import { TrashIcon } from '../../shared/components/TrashIcon'
import { BluetoothIcon } from '../../shared/components/BluetoothIcon'
import { BellIcon } from '../../shared/components/BellIcon'
import { useTurnVoice, setTurnVoice, sayTurn } from './turnVoice'

/**
 * app/app-menu: everything on Who's joining that isn't about this round
 * (history, the people and drinks lists, cleaning the pump, the theme)
 * lives in one grouped sheet behind the header's menu button. The screen
 * used to show each as its own pill; five of them wrapped onto two rows
 * and pushed Who's joining down. New screens become one more row here.
 *
 * Always mounted so it can animate out, same convention as the session
 * screen's sheets. Picking an item closes the sheet first.
 */
export function AppMenuSheet({
  open,
  onClose,
  onViewHistory,
  onViewPeople,
  onViewDrinks,
  onViewTheme,
  onCleanPump,
  canClean,
  pumpNeedsCleaning,
  onResetData,
  onDisconnect,
  onAlarmSound,
  onPourSound,
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // app/turn-voice: a switch row, flipped in place (the Menu stays open).
  const turnVoiceOn = useTurnVoice()

  const pick = (action) => () => {
    onClose()
    action()
  }

  const groups = [
    {
      title: 'Records',
      items: [
        { icon: HistoryIcon, label: 'Session history', hint: 'Past rounds, stats, resume', onClick: onViewHistory },
        { icon: PeopleIcon, label: 'People', hint: 'Rename or remove saved names', onClick: onViewPeople },
        { icon: GlassIcon, label: 'Drinks', hint: 'Saved drinks and sizes', onClick: onViewDrinks },
      ],
    },
    onCleanPump && {
      title: 'Device',
      items: [
        {
          icon: DropletIcon,
          label: 'Clean pump',
          hint: canClean ? 'Rinse the pump and hose with water' : 'Connect the device first',
          onClick: onCleanPump,
          disabled: !canClean,
          tag: pumpNeedsCleaning ? 'Needs cleaning' : null,
        },
        // app/ble-disconnect: only in device mode; opens a confirm.
        onDisconnect && {
          icon: BluetoothIcon,
          label: 'Disconnect Lasenggo 3000',
          hint: 'Log pours by hand instead',
          onClick: onDisconnect,
        },
      ].filter(Boolean),
    },
    {
      title: 'App',
      items: [
        { icon: PaletteIcon, label: 'Theme', hint: 'Appearance and colors', onClick: onViewTheme },
        // app/alarm-sounds
        onAlarmSound && { icon: BellIcon, label: 'Alarm sound', hint: 'When the drink timer runs out', onClick: onAlarmSound },
        // app/pour-sound-style
        onPourSound && { icon: SpeakerIcon, label: 'Pour sound', hint: 'While the pump pours or rinses', onClick: onPourSound },
        // app/turn-voice: switching it on says a sample.
        {
          icon: SpeakerIcon,
          label: 'Say whose turn',
          hint: 'Calls out their name each turn',
          toggle: turnVoiceOn,
          onClick: () => {
            setTurnVoice(!turnVoiceOn)
            if (!turnVoiceOn) sayTurn({ name: 'Juan' }, { force: true })
          },
        },
        // app/reset-all-data: last row, red, opens a type-RESET confirm.
        onResetData && {
          icon: TrashIcon,
          label: 'Reset all data',
          hint: 'Erase history, people and drinks',
          onClick: onResetData,
          danger: true,
        },
      ].filter(Boolean),
    },
  ].filter(Boolean)

  return (
    <div
      className={`fixed inset-0 z-30 flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm transition-opacity duration-300 ease-out sm:items-center ${
        open ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      inert={!open}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-menu-title"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md space-y-4 rounded-3xl bg-smoke p-5 shadow-xl shadow-ink/30 ring-1 ring-smoke-light transition-all duration-300 ease-out ${
          open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-95 opacity-0 sm:translate-y-0'
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 id="app-menu-title" className="font-display text-lg font-semibold text-paper">
            Menu
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-paper-dim transition hover:bg-smoke-light hover:text-paper active:scale-95"
          >
            Close
          </button>
        </div>

        {groups.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="px-1 text-xs font-semibold uppercase tracking-wider text-paper-dim">{group.title}</p>
            <ul className="divide-y divide-smoke-light overflow-hidden rounded-2xl bg-ink/50 ring-1 ring-smoke-light">
              {group.items.map(({ icon: Icon, label, hint, onClick, disabled, tag, danger, toggle }) => (
                <li key={label}>
                  <button
                    type="button"
                    onClick={toggle === undefined ? pick(onClick) : onClick}
                    disabled={disabled}
                    role={toggle === undefined ? undefined : 'switch'}
                    aria-checked={toggle === undefined ? undefined : toggle}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-smoke-light active:bg-smoke-light disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        disabled ? 'bg-smoke text-paper-dim/50' : danger ? 'bg-maroon/15 text-maroon-dim' : 'bg-smoke-light text-paper'
                      }`}
                    >
                      <Icon />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`flex items-center gap-2 text-sm font-medium ${
                          disabled ? 'text-paper-dim' : danger ? 'text-maroon-dim' : 'text-paper'
                        }`}
                      >
                        {label}
                        {tag && (
                          <span className="rounded-full bg-ember/15 px-2 py-0.5 text-[11px] font-semibold text-ember">
                            {tag}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-paper-dim">{hint}</span>
                    </span>
                    {toggle !== undefined ? (
                      <span
                        aria-hidden="true"
                        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${toggle ? 'bg-ember' : 'bg-smoke-light'}`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-transform ${
                            toggle ? 'translate-x-[18px] bg-on-ember' : 'translate-x-0.5 bg-paper-dim'
                          }`}
                        />
                      </span>
                    ) : !disabled && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-paper-dim" aria-hidden="true">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
