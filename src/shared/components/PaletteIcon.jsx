/**
 * Paint-palette glyph for the "Theme" button (ParticipantList). Same stroke
 * convention as PeopleIcon/GlassIcon so the header buttons read as one set.
 */
export function PaletteIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.75-.8 1.75-1.7 0-.45-.17-.83-.45-1.15-.27-.3-.43-.68-.43-1.13 0-.95.77-1.72 1.72-1.72h2.03A4.38 4.38 0 0 0 21 10.9C21 6.5 17 3 12 3Z" />
      <circle cx="7.5" cy="11" r="1" fill="currentColor" />
      <circle cx="10" cy="7" r="1" fill="currentColor" />
      <circle cx="14.5" cy="7" r="1" fill="currentColor" />
    </svg>
  )
}
