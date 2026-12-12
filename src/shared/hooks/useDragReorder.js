import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// app/smooth-drag-reorder: one easing for every row slide (drag gap,
// drop settle, arrow-button FLIP) so they all feel like the same motion.
export const SHIFT_TRANSITION = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'

/**
 * Drag-to-reorder + FLIP animation for a vertical list of rows, shared by
 * Who's joining (ParticipantList, scrolls the page) and the in-session
 * Manage participants sheet (app/reorder-mid-session, scrolls its own list
 * box: pass that box as `scrollRef`).
 *
 * app/smooth-drag-reorder: the list is NOT reordered while dragging. The
 * dragged row follows the finger via a transform written straight to the
 * DOM (no React render per pointer move), the other rows slide aside to
 * open a gap where it would land, and onReorder(from, to) runs once, on
 * drop, after the row has settled into that gap. Reordering on every
 * midpoint crossing moved the row in the layout while its finger offset
 * still counted from the original spot, so it jumped a whole row each time.
 *
 * Rows register with `rowRef(id)` and must not get a React `style` prop,
 * since the transforms are written to them directly. The handle spreads
 * `handleProps(id)`.
 */
export function useDragReorder(items, onReorder, { scrollRef = null } = {}) {
  const rowRefs = useRef(new Map())
  const prevTopsRef = useRef(new Map())
  const dragRef = useRef(null)
  const settlingRef = useRef(false)
  const committedDropRef = useRef(false)
  const [draggingId, setDraggingId] = useState(null)

  // Positions are measured in the scroller's content coordinates, so
  // auto-scroll mid-drag doesn't throw the math off.
  function scrollTop() {
    return scrollRef?.current ? scrollRef.current.scrollTop : window.scrollY
  }

  function setRowRef(id, node) {
    if (node) rowRefs.current.set(id, node)
    else rowRefs.current.delete(id)
  }

  // FLIP for arrow-button reorders: measure each row's new position,
  // snap it back to its old one, then let it glide to the new one. After a
  // drag drop the rows are already showing their new positions (via the
  // drag transforms), so those transforms are just cleared, before paint,
  // with no FLIP.
  useLayoutEffect(() => {
    const justDropped = committedDropRef.current
    committedDropRef.current = false
    if (justDropped) {
      rowRefs.current.forEach((node) => {
        node.style.transition = 'none'
        node.style.transform = ''
      })
      settlingRef.current = false
    }

    const scroll = scrollTop()
    const newTops = new Map()
    rowRefs.current.forEach((node, id) => {
      newTops.set(id, node.getBoundingClientRect().top + scroll)
    })

    if (!justDropped) {
      const prevTops = prevTopsRef.current
      const toRelease = []
      rowRefs.current.forEach((node, id) => {
        const prevTop = prevTops.get(id)
        const newTop = newTops.get(id)
        if (prevTop == null || newTop == null || prevTop === newTop) return
        node.style.transition = 'none'
        node.style.transform = `translateY(${prevTop - newTop}px)`
        toRelease.push(node)
      })
      if (toRelease.length > 0) {
        requestAnimationFrame(() => {
          toRelease.forEach((node) => {
            node.style.transition = SHIFT_TRANSITION
            node.style.transform = ''
          })
        })
      }
    }

    prevTopsRef.current = newTops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  useEffect(() => () => cancelAnimationFrame(dragRef.current?.raf ?? 0), [])

  function handlePointerDown(e, id) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (dragRef.current || settlingRef.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)

    // Measure every row once, at pickup.
    const scroll = scrollTop()
    const slots = items
      .map((item) => {
        const node = rowRefs.current.get(item.id)
        if (!node) return null
        const rect = node.getBoundingClientRect()
        return { id: item.id, node, top: rect.top + scroll, height: rect.height }
      })
      .filter(Boolean)
    const from = slots.findIndex((sl) => sl.id === id)
    if (from === -1) return
    const gap = slots.length > 1 ? Math.max(0, slots[1].top - (slots[0].top + slots[0].height)) : 0

    slots.forEach((sl, i) => {
      sl.node.style.transition = i === from ? 'none' : SHIFT_TRANSITION
    })
    dragRef.current = {
      id,
      from,
      target: from,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScroll: scroll,
      lastY: e.clientY,
      slots,
      gap,
      raf: 0,
    }
    setDraggingId(id)
    dragRef.current.raf = requestAnimationFrame(autoScrollTick)
  }

  function handlePointerMove(e) {
    const d = dragRef.current
    if (!d || e.pointerId !== d.pointerId) return
    d.lastY = e.clientY
    updateDragPosition()
  }

  function updateDragPosition() {
    const d = dragRef.current
    if (!d) return
    const { slots, from } = d
    const me = slots[from]
    const first = slots[0]
    const last = slots[slots.length - 1]

    // Keep the row within the list (a little overshoot feels natural).
    const minDy = first.top - me.top - 12
    const maxDy = last.top + last.height - (me.top + me.height) + 12
    const rawDy = d.lastY - d.startY + (scrollTop() - d.startScroll)
    const dy = Math.max(minDy, Math.min(maxDy, rawDy))
    me.node.style.transform = `translateY(${dy}px) scale(1.03)`

    // Landing index = how many other rows have their middle above the
    // dragged row's middle. Uses the pickup measurements, never live
    // (animating) positions, so it can't flicker back and forth.
    const center = me.top + me.height / 2 + dy
    let target = 0
    slots.forEach((sl, i) => {
      if (i !== from && sl.top + sl.height / 2 < center) target++
    })
    if (target === d.target) return
    d.target = target

    const shift = me.height + d.gap
    slots.forEach((sl, i) => {
      if (i === from) return
      let offset = 0
      if (from < target && i > from && i <= target) offset = -shift
      else if (target < from && i >= target && i < from) offset = shift
      sl.node.style.transform = offset ? `translateY(${offset}px)` : ''
    })
  }

  // Scroll while the finger is held near the top/bottom edge of the
  // scroller (the page, or the list box), so a row can be dragged past
  // what's on screen in a long list.
  function autoScrollTick() {
    const d = dragRef.current
    if (!d) return
    const box = scrollRef?.current
    const top = box ? box.getBoundingClientRect().top : 0
    const bottom = box ? box.getBoundingClientRect().bottom : window.innerHeight
    const edge = box ? Math.min(56, (bottom - top) / 4) : 80
    let speed = 0
    if (d.lastY < top + edge) speed = -Math.ceil((top + edge - d.lastY) / 5)
    else if (d.lastY > bottom - edge) speed = Math.ceil((d.lastY - (bottom - edge)) / 5)
    if (speed !== 0) {
      const before = scrollTop()
      if (box) box.scrollTop += speed
      else window.scrollBy(0, speed)
      if (scrollTop() !== before) updateDragPosition()
    }
    d.raf = requestAnimationFrame(autoScrollTick)
  }

  function finishDrag(commit) {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    cancelAnimationFrame(d.raf)
    settlingRef.current = true

    const { slots, from } = d
    const target = commit ? d.target : from
    const me = slots[from]
    if (!commit) {
      slots.forEach((sl, i) => {
        if (i !== from) sl.node.style.transform = ''
      })
    }

    // Glide the row into the gap it's dropping into.
    let offset = 0
    if (target > from) for (let i = from + 1; i <= target; i++) offset += slots[i].height + d.gap
    else for (let i = target; i < from; i++) offset -= slots[i].height + d.gap
    me.node.style.transition = SHIFT_TRANSITION
    me.node.style.transform = `translateY(${offset}px)`

    let done = false
    const settle = (ev) => {
      if (ev && (ev.target !== me.node || ev.propertyName !== 'transform')) return
      if (done) return
      done = true
      me.node.removeEventListener('transitionend', settle)
      clearTimeout(timer)
      setDraggingId(null)
      if (target !== from) {
        // The layout effect clears the transforms before the reordered
        // list paints, so there's no one-frame jump.
        committedDropRef.current = true
        onReorder(from, target)
      } else {
        slots.forEach((sl) => {
          sl.node.style.transition = 'none'
          sl.node.style.transform = ''
        })
        settlingRef.current = false
      }
    }
    me.node.addEventListener('transitionend', settle)
    const timer = setTimeout(settle, 280)
  }

  function handleProps(id) {
    return {
      onPointerDown: (e) => handlePointerDown(e, id),
      onPointerMove: handlePointerMove,
      onPointerUp: () => finishDrag(true),
      onPointerCancel: () => finishDrag(false),
      onLostPointerCapture: () => finishDrag(true),
      onContextMenu: (e) => e.preventDefault(),
    }
  }

  return { rowRef: setRowRef, handleProps, draggingId }
}
