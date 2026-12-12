/**
 * The dotted grip that starts a drag-to-reorder (see
 * shared/hooks/useDragReorder.js). Big touch target (44px tall) around a
 * small glyph: a single-character handle was hard to hit with a thumb.
 * Spread the hook's `handleProps(id)` onto it.
 */
export function DragHandle({ label, isDragging, className = '', ...handleProps }) {
  return (
    <button
      type="button"
      {...handleProps}
      aria-label={label}
      className={`flex h-11 w-9 shrink-0 touch-none select-none items-center justify-center rounded-lg transition-colors ${
        isDragging ? 'cursor-grabbing text-ember' : 'cursor-grab text-paper-dim/60 hover:text-paper'
      } ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
        <circle cx="9" cy="6" r="1.6" />
        <circle cx="15" cy="6" r="1.6" />
        <circle cx="9" cy="12" r="1.6" />
        <circle cx="15" cy="12" r="1.6" />
        <circle cx="9" cy="18" r="1.6" />
        <circle cx="15" cy="18" r="1.6" />
      </svg>
    </button>
  )
}
