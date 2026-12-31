import { commands } from './formats.js'
import { inputOf, normal } from './library.js'
import { blocked } from './rules.js'

const find = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]
const hand = () => all('#play .hand-card .card')
const bounds = (el) => el?.getBoundingClientRect()
const cx = (r) => r.left + r.width / 2
const cy = (r) => r.top + r.height / 2
const inside = (r, x, y, pad = 0) =>
  r && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const px = (v) => v + 'px'
let released

// Clones live outside the transformed table so a flight can cross the edge of the felt.
function sprite(card, w) {
  const el = document.createElement('div')
  el.className = 'flight'
  el.setAttribute('aria-hidden', 'true')
  el.style.width = px(w)
  if (card) {
    const face = card.cloneNode(true)
    face.removeAttribute('data-piece')
    el.append(face)
  }
  const back = document.createElement('span')
  back.className = 'flight-back'
  back.textContent = '♠'
  el.append(back)
  document.body.append(el)
  return el
}
function fly(card, from, to, kind, delay = 0) {
  if (!from || !to || !to.width || reduced.matches) return
  const draw = kind === 'draw',
    returning = kind === 'return',
    duration = returning ? 235 : draw ? 680 : 545
  const w = card ? Math.min(to.width, to.height * 0.74) : 48
  const el = sprite(card, w)
  el.dataset.flight = kind
  const start = Math.min(1.35, from.width / w)
  const x = cx(from) - cx(to),
    y = cy(from) - cy(to)
  el.style.left = px(cx(to) - w / 2)
  el.style.top = px(cy(to) - w * 0.71)
  const frames = [
    {
      transform:
        'translate(' +
        px(x) +
        ',' +
        px(y) +
        ') rotate(' +
        (x < 0 ? -14 : 14) +
        'deg) scale(' +
        start +
        ')',
    },
    {
      transform:
        'translate(' +
        px(x * 0.48) +
        ',' +
        px(y * 0.48 - (returning ? 8 : 60)) +
        ') rotate(-5deg) scale(' +
        (returning ? 1 : 1.24) +
        ')',
      offset: 0.5,
    },
    { transform: 'translate(0,0) rotate(0) scale(1)', opacity: card ? 1 : 0 },
  ]
  if (card) {
    card.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + duration - 35 })
    if (draw) {
      el.firstElementChild.animate([{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], {
        duration: 390,
        delay: delay + 110,
        fill: 'backwards',
      })
      el.lastElementChild.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], {
        duration: 390,
        delay: delay + 110,
        fill: 'backwards',
      })
    }
  }
  const anim = el.animate(frames, {
    duration,
    delay,
    fill: 'backwards',
    easing: 'cubic-bezier(.27,.65,.36,1)',
  })
  anim.onfinish = anim.oncancel = () => el.remove()
}
export function capturePositions(map) {
  map.stock = bounds(find('#play .stock') || find('#play .plane'))
  map.seats = all('[data-seat]').map((el) => ({
    i: +el.dataset.seat,
    n: +el.dataset.count,
    rect: bounds(el.querySelector('.portrait') || el),
  }))
}
export function animateCards(before, reorder, view) {
  let draws = 0,
    plays = 0
  const seen = new Set()
  for (const card of all('#play [data-piece]')) {
    const id = card.dataset.piece,
      old = before.get(id)
    const inHand = !!card.closest('.hand')
    seen.add(id)
    const to = bounds(card)
    if (reorder) {
      if (inHand && old) {
        const x = cx(old.rect) - cx(to),
          y = cy(old.rect) - cy(to)
        card.parentElement.animate([{ translate: px(x) + ' ' + px(y) }, { translate: '0px 0px' }], {
          duration: 285,
          easing: 'ease-out',
        })
      }
      continue
    }
    if (inHand === old?.inHand) continue
    if (inHand) {
      if (draws < 10) fly(card, old?.rect || before.stock, to, 'draw', draws++ * 76)
    } else if (plays < 8) {
      const from =
        released?.id === id
          ? released.rect
          : old?.rect || before.seats.find((s) => s.i === Number(card.dataset.from || view.turn))?.rect
      fly(card, from, to, 'play', plays++ * 54)
    }
  }
  if (reorder) return
  // A closed pile or a trick collected on the spot has no face left to target.
  for (const [id, old] of before) {
    if (old.inHand && !seen.has(id) && plays < 6)
      fly(
        null,
        released?.id === id ? released.rect : old.rect,
        bounds(find('#play .plane')),
        'play',
        plays++ * 45,
      )
  }
  released = null
  for (const { i, n, rect } of before.seats) {
    if (i === view.me) continue
    const diff = (view.players[i]?.count ?? n) - n
    for (let j = 0; j < Math.min(diff, 5); j++) fly(null, before.stock, rect, 'draw', j * 74)
  }
}

function resolveDrop(r, ids, target) {
  const { me, players, cfg, hand, stage } = r,
    p = players[me]
  if (r.phase !== 'playing' || p.place || (cfg.turns && r.turn !== me))
    return { error: 'Ce n’est pas ton tour.' }
  const cards = hand.filter((c) => ids.includes(c.id))
  if (cards.length !== ids.length) return { error: 'Ta main a changé.' }
  if (stage === 'discard')
    return cards.length === r.discard
      ? { action: 'discard', ids }
      : { error: 'Sélectionne ' + r.discard + ' cartes à écarter.' }
  if (stage !== 'play') return { error: 'Termine l’action en cours.' }
  const reason = blocked(r, { ...p, hand }, cards)
  if (normal(r)) return reason ? { error: reason } : { action: 'play', ids }
  const ops = commands(r, me, hand, cards).filter((o) => inputOf(o.move))
  const choices = ops.filter(
    (o) => o.allowed && (target ? 'move-' + o.id + '-' + o.slot === target.dataset.action : !o.slots),
  )
  if (choices.length !== 1)
    return {
      error: ops.some((o) => o.slots)
        ? 'Dépose la carte sur une carte compatible du centre.'
        : choices.length
          ? 'Choisis une action pour cette sélection.'
          : 'Pose impossible pendant cette phase.',
      select: choices.length > 1,
    }
  const { move, id, slot } = choices[0]
  if (move.event === 'play' && reason) return { error: reason }
  return { action: 'move', command: id, slot, ids }
}

export function gestures({ state, selection, select, sort, play, toast }) {
  let drag,
    frame,
    suppress = false
  const cards = () => hand().map((c) => +c.dataset.piece)
  function move(id, index, origin) {
    const order = cards(),
      source = order.indexOf(id)
    if (source < 0 || index < 0 || index >= order.length || source === index) return
    order.splice(source, 1)
    order.splice(index, 0, id)
    sort(order, id, origin)
  }
  function clearMarks() {
    for (const el of all('#play .insertion,#play .targeted,#play .denied'))
      el.classList.remove('insertion', 'targeted', 'denied')
  }
  function position() {
    const { x, y, id, ghost } = drag
    ghost.style.left = px(x - ghost.offsetWidth / 2)
    ghost.style.top = px(y - ghost.offsetHeight / 2)
    clearMarks()
    drag.drop = null
    drag.index = -1
    const felt = find('#play .felt')
    if (!felt || !state()) return
    const faces = hand()
    if (inside(bounds(find('#play .hand')), x, y, 15) || faces.some((c) => inside(bounds(c), x, y))) {
      let best = Infinity
      faces.forEach((face, i) => {
        const rect = bounds(face),
          d = Math.hypot(cx(rect) - x, cy(rect) - y)
        if (d < best) {
          best = d
          drag.index = i
        }
      })
      const pos = cards().indexOf(id)
      if (pos !== drag.index && drag.index >= 0) {
        const el = faces[drag.index].parentElement
        el.dataset.side = pos < drag.index ? 'right' : 'left'
        el.classList.add('insertion')
      }
    } else if (inside(bounds(felt), x, y)) {
      const target = all('#play .swap-card').find((el) => inside(bounds(el), x, y))
      const ids = selection().includes(id) ? selection() : [id]
      drag.drop = resolveDrop(state(), ids, target)
      ;(target || felt).classList.add(drag.drop.error ? 'denied' : 'targeted')
    }
  }
  function scroll() {
    if (!drag?.ghost) return
    const dy = drag.y < 45 ? -12 : drag.y > innerHeight - 45 ? 12 : 0
    if (dy) {
      window.scrollBy(0, dy)
      position()
    }
    frame = requestAnimationFrame(scroll)
  }
  function finish(commit = false) {
    if (!drag) return
    const { ghost, id, drop, index, source } = drag
    drag = null
    cancelAnimationFrame(frame)
    if (!ghost) return
    suppress = true
    setTimeout(() => (suppress = false), 0)
    clearMarks()
    const rect = bounds(ghost)
    ghost.remove()
    document.body.classList.remove('holding')
    source.classList.remove('lifted')
    const current = hand().find((c) => +c.dataset.piece === id)
    if (!current) return
    if (commit && drop) {
      if (!drop.error) {
        const { action, ...extra } = drop
        released = { id: String(id), rect }
        play(action, extra)
        return
      }
      if (drop.select) select(selection().includes(id) ? selection() : [id])
      toast(drop.error)
    }
    if (commit && index >= 0 && index !== cards().indexOf(id)) move(id, index, rect)
    else fly(current, rect, bounds(current), 'return')
  }
  document.addEventListener(
    'click',
    (e) => {
      if (suppress) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  document.addEventListener(
    'pointerdown',
    (e) => {
      const source = e.target.closest('#play .hand-card')
      if (!source || e.button !== 0 || !e.isPrimary || drag) return
      drag = {
        source,
        id: +source.querySelector('.card').dataset.piece,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
      }
    },
    true,
  )
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.pointer !== e.pointerId) return
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return
        if (!drag.source.isConnected) return finish()
        document.body.setPointerCapture(e.pointerId)
        const face = drag.source.querySelector('.card')
        drag.ghost = sprite(face, Math.max(50, bounds(face).width * 0.94))
        drag.source.classList.add('lifted')
        document.body.classList.add('holding')
        frame = requestAnimationFrame(scroll)
      }
      drag.x = e.clientX
      drag.y = e.clientY
      position()
    },
    true,
  )
  document.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.pointer !== e.pointerId) return
      if (drag.ghost) {
        drag.x = e.clientX
        drag.y = e.clientY
        position()
      }
      finish(true)
    },
    true,
  )
  for (const event of ['pointercancel', 'lostpointercapture'])
    document.addEventListener(
      event,
      (e) => {
        if (drag?.pointer === e.pointerId && e.target === document.body) finish()
        else if (event === 'pointercancel' && drag?.pointer === e.pointerId) finish()
      },
      true,
    )
  window.addEventListener('blur', () => finish())
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') finish()
    const card = e.target.closest('.hand-card')
    if (!card || !e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    const id = +card.querySelector('.card').dataset.piece
    move(id, cards().indexOf(id) + (e.key === 'ArrowLeft' ? -1 : 1))
  })
}
