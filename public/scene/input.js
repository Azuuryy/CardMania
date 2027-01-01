import { commands } from '../formats.js'
import { inputOf, normal } from '../library.js'
import { blocked, canInterrupt } from '../rules.js'
import { hit, insertion, place, mateAt } from './layout.js'
import { sprites, hooks } from './motion.js'
import { cardSound } from './effects.js'

// What dropping these cards on the felt means. `slot` is set when they land on a card of the centre.
export function resolveDrop(r, ids, slot) {
  const { me, players, cfg, hand, stage } = r,
    p = players[me]
  if (
    r.phase !== 'playing' ||
    !p ||
    p.place ||
    (cfg.turns &&
      r.turn !== me &&
      !(
        ids.length === 1 &&
        canInterrupt(
          r,
          me,
          hand.find((c) => c.id === ids[0]),
        )
      ))
  )
    return { error: 'Attends ton tour.' }
  const cards = hand.filter((c) => ids.includes(c.id))
  if (cards.length !== ids.length) return { error: 'Ta main a changé.' }
  if (stage === 'discard')
    return cards.length === r.discard
      ? { action: 'discard', ids }
      : { error: 'Sélectionne ' + r.discard + ' cartes à écarter.', select: true }
  if (stage !== 'play') return { error: 'Termine l’action en cours.' }
  const reason = blocked(r, { ...p, hand }, cards)
  if (normal(r)) return reason ? { error: reason } : { action: 'play', ids }
  const ops = commands(r, me, hand, cards).filter((o) => inputOf(o.move))
  const choices = ops.filter((o) => o.allowed && (slot == null ? !o.slots : o.slots && o.slot === slot))
  if (choices.length !== 1)
    return {
      error: ops.some((o) => o.slots)
        ? 'Dépose la carte sur une carte compatible du centre.'
        : choices.length
          ? 'Choisis une action pour cette sélection.'
          : 'Pose impossible pendant cette phase.',
      select: choices.length > 1,
    }
  const { move, id, slot: at } = choices[0]
  if (move.event === 'play' && reason) return { error: reason }
  return { action: 'move', command: id, slot: at, ids }
}

export function bind(root, state, { place: placeHand, peek, choose, drop, sort }) {
  const layer = root.querySelector('.cards')
  const control = (t) => t.closest?.('button, [data-action], details, .tray, .sheet, .notice')
  const point = (e) => {
    const box = root.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const at = (p) => state.order[hit(state.L, p.x, p.y)]
  const idOf = (el) => {
    const id = Number(el?.closest?.('.hand-card')?.dataset.piece ?? NaN)
    return state.order.includes(id) ? id : null
  }
  const over = (p) => p.y < state.L.top - 24 && p.x < state.L.W
  function slotAt(p) {
    const { L, m } = state
    if (!m.slotted) return undefined
    for (let j = 0; j < L.slots; j++) {
      const c = place(L, j)
      if (Math.abs(p.x - c.x) < (L.cw * c.s) / 2 + 6 && Math.abs(p.y - c.y) < (L.ch * c.s) / 2 + 20)
        return j
    }
  }
  function end() {
    const press = state.press
    state.press = null
    root.classList.remove('dragging', 'dropping')
    document.body.classList.remove('holding')
    const s = press && sprites.get(press.id)
    if (s) s.held = false
    return press
  }
  function cancel() {
    if (!state.press) return
    const press = end()
    if (press.drag && press.order.every((id) => state.order.includes(id))) state.order = press.order
    state.hover = null
    const s = sprites.get(press.id)
    if (s && press.drag) s.el.dataset.flight = 'return'
    placeHand()
  }
  state.cancel = cancel
  function down(e) {
    if (e.button || !e.isPrimary || state.press || control(e.target)) return
    const p = point(e),
      id = at(p)
    // A finger has no hover: touching a team-mate's card shows it, touching elsewhere puts it back.
    if (e.pointerType !== 'mouse') peek(id == null ? mateAt(state.L, p.x, p.y) : null, true)
    if (id == null) return
    e.preventDefault()
    if (layer.contains(document.activeElement)) document.activeElement.blur()
    state.press = {
      id,
      ...p,
      touch: e.pointerType !== 'mouse',
      pointer: e.pointerId,
      order: [...state.order],
    }
    Object.assign(hooks.pointer, p)
    root.setPointerCapture(e.pointerId)
    state.hover = id
    placeHand()
  }
  function move(e) {
    const p = point(e),
      { press, L } = state
    Object.assign(hooks.pointer, p)
    if (!press) {
      if (e.pointerType !== 'mouse' || !L) return
      const id = control(e.target) ? null : (at(p) ?? null)
      peek(id == null && !control(e.target) ? mateAt(L, p.x, p.y) : null)
      if (id !== state.hover) {
        state.hover = id
        if (id != null) cardSound('hover')
        root.style.cursor = id == null ? '' : 'grab'
        placeHand()
      }
      return
    }
    if (e.pointerId !== press.pointer) return
    if (!press.drag) {
      // A finger sliding sideways browses the hand; pulling up picks the card.
      if (press.touch && p.y - press.y > -26) {
        const id = state.order[hit(L, p.x, p.y, true)]
        if (id != null && id !== press.id) {
          press.id = state.hover = id
          cardSound('hover')
          placeHand()
        }
        return
      }
      if (Math.hypot(p.x - press.x, p.y - press.y) < 7) return
      press.drag = true
      cardSound('up')
      root.classList.add('dragging')
      document.body.classList.add('holding')
    }
    const s = sprites.get(press.id)
    if (!s) return cancel()
    s.held = true
    s.sway = false
    s.to = { x: p.x, y: p.y - (press.touch ? L.ch * 0.35 : 0), r: 0, s: 1.12, f: 0 }
    root.classList.toggle('dropping', over(p) && state.m.playable)
    if (!over(p) && p.x < L.W) {
      const to = insertion(L, p.x, p.y),
        from = state.order.indexOf(press.id)
      if (to !== from) {
        state.order.splice(from, 1)
        state.order.splice(to, 0, press.id)
        cardSound('slide')
        placeHand()
      }
    }
  }
  function up(e) {
    if (!state.press || e.pointerId !== state.press.pointer) return
    const p = point(e)
    if (e.type !== 'pointerup') return cancel()
    if (state.press.drag && !over(p) && p.x >= state.L.W) return cancel()
    const press = end()
    if (e.pointerType !== 'mouse' || press.drag) state.hover = null
    if (!press.drag) return choose(press.id)
    const s = sprites.get(press.id)
    if (over(p)) {
      state.order = press.order
      const ids = state.selected.includes(press.id) ? state.selected : [press.id]
      return drop(press.id, ids, resolveDrop(state.view, ids, slotAt(p)))
    }
    if (s) s.el.dataset.flight = 'return'
    cardSound('down')
    if (press.order.some((id, i) => id !== state.order[i])) sort([...state.order])
    else placeHand()
  }
  function leave(e) {
    if (e.pointerType === 'mouse') peek(null)
    if (state.press || state.hover == null) return
    state.hover = null
    placeHand()
  }
  function key(e) {
    const id = idOf(e.target),
      from = state.order.indexOf(id)
    if (from < 0) return
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (d) {
      e.preventDefault()
      const to = Math.min(state.order.length - 1, Math.max(0, from + d))
      if (!e.altKey) return sprites.get(state.order[to])?.el.focus()
      if (to === from) return
      const order = [...state.order]
      order.splice(from, 1)
      order.splice(to, 0, id)
      cardSound('slide')
      sort(order)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(id)
    }
  }
  function wheelKey(e) {
    const slices = [...root.querySelectorAll('.color-pick')],
      from = slices.indexOf(e.target)
    if (from < 0) return
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (d) slices[(from + d + slices.length) % slices.length].focus()
    else if (e.key === 'Enter' || e.key === ' ')
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    else return
    e.preventDefault()
  }
  function focusin(e) {
    if (!e.target.matches(':focus-visible')) return
    state.focus = idOf(e.target)
    if (state.focus != null) cardSound('hover')
    placeHand()
  }
  function focusout() {
    state.focus = null
    placeHand()
  }
  // Screen readers activate a card with a synthetic click.
  function click(e) {
    const id = e.detail ? null : idOf(e.target)
    if (id != null) choose(id)
  }
  function escape(e) {
    if (e.key === 'Escape') cancel()
  }
  root.addEventListener('pointerdown', down)
  root.addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(type, up)
  root.addEventListener('pointerleave', leave)
  root.addEventListener('keydown', wheelKey)
  layer.addEventListener('keydown', key)
  layer.addEventListener('focusin', focusin)
  layer.addEventListener('focusout', focusout)
  layer.addEventListener('click', click)
  window.addEventListener('blur', cancel)
  document.addEventListener('keydown', escape)
  return () => {
    end()
    window.removeEventListener('blur', cancel)
    document.removeEventListener('keydown', escape)
  }
}
