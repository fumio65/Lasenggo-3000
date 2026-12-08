import { eventMl } from '../pour/portions'

/**
 * app/last-drink: the most recent pour in a session and how it ended, shared
 * by the header's Log button and the LastDrinkCard in the log, so both
 * always agree. `events` are newest-first (getSessionEvents);
 * `pendingEventId` is the pour still waiting on Finished/Tapon, if any.
 * Returns null before the first pour.
 *
 * status: 'finished' | 'partial' | 'tapon' | 'drinking' | 'unconfirmed'
 */
export function summarizeLastDrink(events, pendingEventId) {
  const pour = events.find((e) => e.type === 'POUR')
  if (!pour) return null
  const status = pour.outcome ? pour.outcome : pour.id === pendingEventId ? 'drinking' : 'unconfirmed'
  const forName = pour.for_participant_hidden ? 'someone' : pour.for_participant_name
  return {
    id: pour.id,
    name: pour.participant_hidden ? 'Someone' : pour.participant_name,
    ml: eventMl(pour),
    drinkName: pour.drink_name || null,
    status,
    timestamp: pour.timestamp,
    kind:
      pour.pour_kind === 'salo'
        ? `salo for ${forName}`
        : pour.pour_kind === 'extra'
          ? 'extra shot'
          : pour.pour_kind === 'welcome'
            ? 'welcome drink'
            : null,
    // Their drink timer ran out on this pour (a TIMEOUT for the same person
    // logged after it).
    timedOut: events.some(
      (e) => e.type === 'TIMEOUT' && e.participant_id === pour.participant_id && e.timestamp >= pour.timestamp,
    ),
  }
}

export const LAST_DRINK_STATUS_LABEL = {
  finished: 'Finished',
  partial: 'Left some',
  tapon: 'Tapon',
  drinking: 'Drinking…',
  unconfirmed: 'Not confirmed',
}
