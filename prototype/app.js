import { sandbox, toggleCard } from '/engine/table.js'
import { presets, items } from '/engine/games.js'
import { blocked, single } from '/engine/rules.js'
import { paintAt, ink } from '/engine/policy.js'
import { ordered } from '/engine/desk.js'
import { avatar } from '/engine/art.js'
import { front, back, describe } from './faces.js'
import { sprites, sprite, drop, motion, hooks, ring } from './motion.js'

const $ = (s) => document.querySelector(s)
const themes = { club: 'Club', walnut: 'Noyer', ember: 'Braise', pop: 'Pop', orbit: 'Orbite' }
const games = {
  tilt: () => sandbox(presets.prisme, 'prisme', true),
  president: () => sandbox({ ...presets.president, max: 2 }, 'president'),
}
let name = new URLSearchParams(location.search).get('jeu')
if (!Object.hasOwn(games, name)) name = 'tilt'
let game,
  view,
  order = [],
  selected = [],
  sort = '',
  heap = [],
  timer,
  L,
  dealt = false
let hover = null,
  press = null,
  focusId = null,
  soundOn = localStorage.getItem('proto-sound') !== 'off'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const plural = (n, w) => n + ' ' + w + (n > 1 ? 's' : '')
const random = (id) => {
  const v = Math.sin((id + 1) * 91.7) * 4371
  return v - Math.floor(v) - 0.5
}

/* ---------- Sound ---------- */
let audio
function tone(from, to, time, gain = 0.05, type = 'triangle') {
  if (!soundOn || !navigator.userActivation?.hasBeenActive) return
  audio ??= new AudioContext()
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + time)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + time)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(t + time)
}

/* ---------- Layout ---------- */
function layout() {
  const W = innerWidth,
    H = innerHeight,
    narrow = W < 700,
    flat = H < 480,
    n = Math.max(1, order.length)
  let cw = narrow ? (n > 12 ? W * 0.19 : W * 0.215) : W * 0.1
  cw = clamp(Math.min(cw, H * (narrow ? 0.13 : flat ? 0.165 : 0.15)), 52, 134)
  const ch = cw * 1.4
  const pad = narrow ? 14 : 32
  const rows = (W - pad * 2 - cw) / (n - 1 || 1) < 23 && n > 12 ? 2 : 1
  const per = Math.ceil(n / rows)
  const step = Math.min(cw * (narrow ? 0.66 : 0.8), (W - pad * 2 - cw) / Math.max(1, per - 1))
  const rowGap = ch * 0.52
  const base = H - ch / 2 - (flat ? 22 : narrow ? 26 : 30)
  const top = base - ch / 2 - (rows - 1) * rowGap
  const hud = narrow ? 50 : 60
  const hudY = top - hud - (flat ? 0 : narrow ? 20 : 26)
  const seatPad = flat ? 38 : narrow ? 112 : 118
  const felt = {
    w: Math.min(W * (narrow ? 0.9 : flat ? 0.62 : 0.8), 1180),
    y: seatPad,
    h: Math.max(90, hudY - seatPad - (narrow ? 12 : 20)),
  }
  const cy = felt.y + felt.h * (narrow ? 0.54 : 0.54)
  const pileScale = Math.min(narrow ? 1.12 : 1.02, (felt.h * 0.74) / ch)
  const px = W / 2 + (narrow && view.cfg.draw ? cw * 0.42 : 0)
  L = {
    W,
    H,
    px,
    narrow,
    cw,
    ch,
    rows,
    per,
    step,
    rowGap,
    base,
    top,
    hudY,
    felt,
    cx: W / 2,
    cy,
    pileScale,
  }
  L.deck = { x: px - cw * pileScale * (narrow ? 1.45 : 1.75), y: cy, s: pileScale * 0.9 }
  const st = $('#stage').style
  st.setProperty('--cw', cw + 'px')
  st.setProperty('--fw', felt.w + 'px')
  st.setProperty('--fy', felt.y + 'px')
  st.setProperty('--fh', felt.h + 'px')
  st.setProperty('--cy', cy + 'px')
  st.setProperty('--px', px + 'px')
  st.setProperty('--hud', hudY + 'px')
  st.setProperty('--deck-x', L.deck.x + 'px')
  st.setProperty('--deck-s', L.deck.s)
}
function slot(i) {
  const n = order.length,
    row = Math.floor(i / L.per)
  const count = Math.min(L.per, n - row * L.per),
    col = i % L.per
  const u = count > 1 ? (col / (count - 1)) * 2 - 1 : 0
  const arc = Math.min(1, (count * L.step) / 700)
  return {
    x: L.cx + (col - (count - 1) / 2) * L.step,
    y: L.base - (L.rows - 1 - row) * L.rowGap + u * u * 15 * arc,
    r: u * 9 * arc,
    row,
    col,
  }
}
function seatAt(i) {
  const k = (i - view.me + view.players.length) % view.players.length,
    n = view.players.length
  if (k === 0) return { x: L.cx, y: L.H + L.ch }
  const { felt, cx, narrow } = L
  if (n === 2) return { x: cx, y: felt.y - (narrow ? 14 : 12) }
  if (k === 1 && n > 2)
    return { x: narrow ? 44 : cx - felt.w / 2 - 6, y: narrow ? felt.y + 18 : L.cy - 20 }
  if (k === n - 1)
    return { x: narrow ? L.W - 44 : cx + felt.w / 2 + 6, y: narrow ? felt.y + 18 : L.cy - 20 }
  return { x: cx + (k - n / 2) * 130, y: felt.y - (narrow ? 14 : 12) }
}

/* ---------- Cards ---------- */
const mine = () => view.phase === 'playing' && view.turn === view.me && !view.players[view.me].place
const me = () => ({ ...view.players[0], hand: view.hand })
function playable(c) {
  if (!mine() || view.stage !== 'play') return true
  if (single(view.cfg)) return !blocked(view, me(), [c])
  const same = view.hand.filter((x) => x.value === c.value && x !== c)
  for (let k = 0; k <= same.length; k++) if (!blocked(view, me(), [c, ...same.slice(0, k)])) return true
  return false
}
function make(c, at) {
  const s = sprite(c.id, at, { front: front(c, view.cfg), back })
  s.card = c
  return s
}
function placeHand() {
  const focus = press?.drag ? null : (hover ?? focusId)
  const at = order.indexOf(focus)
  order.forEach((id, i) => {
    const s = sprites.get(id)
    if (!s || s.held) return
    const p = slot(i),
      on = selected.includes(id),
      hot = id === focus
    s.hot = hot
    let { x, y, r } = p
    if (at >= 0 && !hot && slot(at).row === p.row) {
      const d = i - at,
        need = clamp(L.cw * 0.86 - L.step, 0, L.cw * 0.42)
      x += Math.sign(d) * need * Math.max(0, 1 - (Math.abs(d) - 1) * 0.28)
    }
    if (on) {
      y -= L.ch * 0.2
      r *= 0.4
    }
    if (hot) {
      y -= L.ch * (press?.touch ? 0.42 : 0.13)
      r *= 0.25
    }
    s.to = { x: clamp(x, L.cw / 2 + 4, L.W - L.cw / 2 - 4), y, r, s: hot ? 1.13 : 1, f: 0 }
    s.z = 100 + i + (hot ? 100 : 0)
    s.sway = true
    s.el.classList.toggle('chosen', on)
    s.el.classList.toggle('dim', !playable(s.card))
    s.el.classList.toggle('focus', id === focusId)
    s.el.setAttribute('role', 'button')
    s.el.setAttribute('aria-label', describe(s.card, view.cfg))
    s.el.setAttribute('aria-pressed', on)
    s.el.tabIndex = id === (order.includes(focusId) ? focusId : order[0]) ? 0 : -1
  })
}
function toTable(s) {
  s.sway = s.hot = s.held = false
  s.el.classList.remove('chosen', 'dim', 'focus')
  for (const a of ['role', 'aria-pressed', 'tabindex']) s.el.removeAttribute(a)
  s.el.setAttribute('aria-hidden', 'true')
}
function placeHeap() {
  heap.forEach((play, depth) => {
    const age = heap.length - 1 - depth
    play.ids.forEach((id, i) => {
      const s = sprites.get(id)
      if (!s) return
      const spread = L.cw * L.pileScale * 0.46
      s.to = {
        x:
          L.px +
          (i - (play.ids.length - 1) / 2) * spread +
          random(id) * 16 +
          (age ? random(id + 7) * 26 : 0),
        y: L.cy + random(id + 3) * 12,
        r: random(id + 5) * (age ? 34 : 15),
        s: L.pileScale,
        f: 0,
      }
      s.z = 10 + depth * 5 + i
    })
  })
}
function leave(s, to) {
  toTable(s)
  s.leaving = true
  s.to = to
}
let extra = 0
function ghost(from, to, delay, back2 = true) {
  if (!motion.full) return
  const s = sprite('ghost' + extra++, { ...from, f: 180, s: 0.6 }, { back })
  s.delay = delay
  s.hideWait = true
  leave(s, { x: to.x, y: to.y, r: 200, s: 0.42, f: 180 })
}

/* ---------- State to scene ---------- */
function sync() {
  const before = view
  view = game.view()
  const ids = view.hand.map((c) => c.id)
  selected = selected.filter((id) => ids.includes(id))
  const fresh = view.hand.filter((c) => !order.includes(c.id))
  order = [...order.filter((id) => ids.includes(id)), ...fresh.map((c) => c.id)]
  if (sort) order = ordered(view.hand, sort).map((c) => c.id)
  if (!ids.includes(focusId)) focusId = null
  layout()
  fresh.forEach((c, i) => {
    // Recycled discards may still be drawn on the table.
    if (sprites.has(c.id)) {
      drop(sprites.get(c.id))
      for (const p of heap) p.ids = p.ids.filter((x) => x !== c.id)
    }
    const from = view.cfg.draw ? L.deck : { x: L.cx, y: L.cy, s: 0.8 }
    const s = make(c, { ...from, r: -14, f: 180 })
    s.delay = (dealt ? i * 0.11 : order.indexOf(c.id) * (order.length > 12 ? 0.028 : 0.07)) + 0.05
    s.hideWait = !!view.cfg.draw
    if (dealt) setTimeout(() => tone(520, 240, 0.09, 0.04), s.delay * 1000)
  })
  const known = new Set(heap.flatMap((p) => p.ids))
  const added = view.pile.filter((c) => !known.has(c.id))
  if (heap.length && (!view.pile.length || (added.length && heap.length > 4))) {
    for (const p of view.pile.length ? heap.splice(0, heap.length - 4) : heap.splice(0))
      for (const id of p.ids) {
        const s = sprites.get(id)
        if (s)
          leave(
            s,
            view.pile.length
              ? { ...s.to, s: 0.3 }
              : { x: L.W + L.cw * 2, y: L.cy - 60, r: 80, s: 0.8, f: 180 },
          )
      }
  }
  if (added.length) {
    // A single pile that keeps every card must stay one play per owner and turn.
    const play = view.cfg.replace === false && added.length > 3 ? added.slice(-1) : added
    heap.push({ ids: play.map((c) => c.id) })
    play.forEach((c, i) => {
      let s = sprites.get(c.id)
      if (!s) {
        const start = dealt ? seatAt(c.owner ?? before?.turn ?? 0) : L.deck
        s = make(c, { ...start, s: 0.5, f: 180, r: 40 })
      }
      toTable(s)
      s.k = 150
      s.delay = i * 0.07
      s.landing = play.length > 1 ? 'group' : 'single'
    })
  }
  // Played cards that the engine no longer shows still have to leave the hand.
  for (const [id, s] of [...sprites])
    if (
      typeof id === 'number' &&
      !s.leaving &&
      !ids.includes(id) &&
      !heap.some((p) => p.ids.includes(id))
    )
      leave(s, { x: L.cx, y: L.cy, r: 0, s: 0.4, f: 180 })
  if (before && dealt && before.players.length === view.players.length)
    view.players.forEach((p, i) => {
      for (let k = 0; i !== view.me && k < Math.min(4, p.count - before.players[i].count); k++)
        ghost(L.deck, seatAt(i), k * 0.12)
    })
  ring.running = view.phase === 'playing'
  ring.set(view.direction === -1 ? -1 : 1, !dealt)
  if (dealt && before && before.turn !== view.turn) ring.step()
  if (dealt && view.trace?.length && added.length && view.stage !== 'color')
    setTimeout(announce, motion.full ? 330 : 0, view)
  dealt = true
  render()
  schedule()
}
// A played joker takes the colour its player asked for, and keeps it under later cards.
function tintJoker() {
  const last = view.pile.at(-1),
    s = last && sprites.get(last.id)
  if (last?.type !== 'wild' || !view.color || !s || s.el.classList.contains('tinted')) return
  s.el.style.setProperty('--tone', paintAt(view.cfg, items(view.cfg.suits).indexOf(view.color)))
  s.el.classList.add('tinted')
  if (!motion.full) return
  s.v.q = 3.4
  s.v.s = 2.2
  puff(L.px, L.cy, s.el.style.getPropertyValue('--tone'), 14, L.cw * 1.7)
}
function render() {
  placeHand()
  placeHeap()
  tintJoker()
  seats()
  hud()
}
function seats() {
  $('#seats').innerHTML = view.players
    .map((p, i) => {
      if (i === view.me) return ''
      const at = seatAt(i),
        n = Math.min(9, p.count)
      const fan = Array.from({ length: n }, (_, k) => `<i style="--k:${k - (n - 1) / 2}"></i>`).join('')
      return `<div class="seat ${view.turn === i && view.phase === 'playing' ? 'active' : ''}" style="left:${at.x}px;top:${at.y}px"><div class="fan" aria-hidden="true">${fan}</div><div class="face">${avatar(p.avatar)}<b aria-label="${plural(p.count, 'carte')}">${p.count}</b></div><strong>${p.name}${p.place ? ' · n° ' + p.place : ''}</strong></div>`
    })
    .join('')
}
const button = (act, label, main, off) =>
  `<button type="button" data-act="${act}" class="${main ? 'main' : ''}" ${off ? 'disabled' : ''}>${label}</button>`
// Slices sit where the joker prints its colours, so the wheel reads as the card opening up.
function wheel(cfg) {
  const names = items(cfg.suits),
    part = 360 / names.length
  const at = (deg, r) => {
    const a = ((deg - 90) * Math.PI) / 180
    return (Math.cos(a) * r).toFixed(2) + ' ' + (Math.sin(a) * r).toFixed(2)
  }
  const slices = names.map((s, i) => {
    const mid = i * part,
      [x, y] = at(mid, 64).split(' '),
      [ox, oy] = at(mid, 7).split(' ')
    const size = Math.min(17, 78 / s.length, names.length > 5 ? 11 : 17)
    const text = s.replace(/[<&]/g, '')
    return `<g role="button" tabindex="0" data-color="${s.replaceAll('"', '&quot;')}" aria-label="${text.replaceAll('"', '&quot;')}" style="--ox:${ox}px;--oy:${oy}px;--i:${i}">
      <path d="M0 0L${at(mid - part / 2, 100)}A100 100 0 ${part > 180 ? 1 : 0} 1 ${at(mid + part / 2, 100)}Z" fill="${paintAt(cfg, i)}"/>
      <text x="${x}" y="${y}" font-size="${size}" fill="${ink(paintAt(cfg, i))}">${text}</text></g>`
  })
  return `<svg viewBox="-112 -112 224 224"><circle class="drop" cy="7" r="102"/>${slices.join('')}<g class="hub"><circle r="24"/><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24"><use href="/icons.svg#palette"/></svg></g></svg>`
}
function hud() {
  const { cfg, stage, phase, players, stock, pile } = view
  const p = players[0],
    my = mine(),
    done = phase === 'finished'
  const chosen = view.hand.filter((c) => selected.includes(c.id))
  const reason = my && stage === 'play' && chosen.length ? blocked(view, me(), chosen) : ''
  const text = done
    ? view.winner
      ? view.winner + ' remporte la manche !'
      : 'Manche terminée'
    : !my
      ? 'Au tour de ' + players[view.turn].name
      : stage === 'color'
        ? 'Choisis une couleur'
        : reason
          ? reason
          : 'À toi de jouer'
  if ($('#status').textContent !== text) $('#status').textContent = text
  $('#status').className = done ? 'win' : reason ? 'no' : my ? 'yes' : ''
  $('#me').innerHTML =
    `<div class="face ${my ? 'active' : ''}">${avatar(p.avatar)}<b aria-label="${plural(p.count, 'carte')}">${p.count}</b></div>`
  const symbol = cfg.colors ? 'Couleur' : 'Famille'
  const focused = document.activeElement?.dataset?.act
  $('#actions').innerHTML = done
    ? button('again', 'Rejouer', true)
    : button(
        'sort',
        sort === 'suit' ? 'Tri : ' + symbol.toLowerCase() : sort === 'rank' ? 'Tri : valeur' : 'Trier',
      ) +
      (cfg.draw
        ? button('draw', 'Piocher', false, !my || stage !== 'play')
        : button('pass', 'Passer', false, !my || !pile.length)) +
      button(
        'play',
        'Jouer' + (chosen.length > 1 ? ' ' + chosen.length : ''),
        true,
        !my || stage !== 'play' || !chosen.length || reason,
      )
  if (focused) $(`[data-act="${focused}"]`)?.focus({ preventScroll: true })
  const deck = $('#deck')
  deck.hidden = !cfg.draw
  deck.disabled = !my || stage !== 'play'
  deck.setAttribute('aria-label', 'Piocher, ' + plural(stock, 'carte') + ' restantes')
  deck.querySelector('b').textContent = stock
  $('#spin').classList.toggle('over', done)
  const tint = cfg.colors
    ? view.color
      ? paintAt(cfg, items(cfg.suits).indexOf(view.color))
      : pile.at(-1)?.type === 'wild'
        ? ''
        : paintAt(cfg, pile.at(-1)?.suit ?? 0)
    : ''
  $('#stage').style.setProperty('--spin', tint || 'var(--line)')
  const pick = my && stage === 'color'
  if (pick && $('#colors').hidden) $('#colors').innerHTML = wheel(cfg)
  $('#colors').hidden = !pick
  $('#log').innerHTML =
    '<h2>Activité</h2>' +
    view.log
      .slice(-14)
      .reverse()
      .map((t) => '<p>' + t.replace(/[<&]/g, '') + '</p>')
      .join('')
  document
    .querySelectorAll('[data-game]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.game === name))
}

/* ---------- Effects ---------- */
hooks.land = (s, how) => {
  tone(how === 'group' ? 150 : 190, 60, 0.13, 0.12, 'sine')
  if (!motion.full) return
  puff(s.to.x, s.to.y, '#fffbee', 7, L.cw * 0.9)
  $('#felt').animate([{ translate: '0 0' }, { translate: '0 4px' }, { translate: '0 0' }], {
    duration: 170,
    easing: 'ease-out',
  })
}
function puff(x, y, colour, n, reach) {
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'),
      a = (i / n) * Math.PI * 2 + 0.3
    e.className = 'puff'
    e.style.cssText = `left:${x}px;top:${y}px;background:${colour}`
    $('#fx').append(e)
    e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)' },
        { transform: `translate(${Math.cos(a) * reach}px,${Math.sin(a) * reach * 0.8}px) scale(0)` },
      ],
      { duration: 420 + (i % 3) * 90, easing: 'cubic-bezier(.1,.8,.3,1)' },
    ).onfinish = () => e.remove()
  }
}
function announce(v) {
  const names = v.trace.filter((t) => t !== 'Remporter la manche' && !/^Classer/.test(t))
  if (!names.length) return
  const e = document.createElement('div')
  e.className = 'shout'
  e.textContent = names.join(' · ')
  e.style.top = L.cy - (L.ch * L.pileScale) / 2 - 12 + 'px'
  $('#fx').append(e)
  tone(330, 880, 0.22, 0.06, 'square')
  setTimeout(() => e.remove(), 1250)
  if (!motion.full) return
  const colour =
    v.cfg.colors && v.pile.at(-1)?.type !== 'wild' ? paintAt(v.cfg, v.pile.at(-1).suit) : '#ffda47'
  puff(L.px, L.cy, colour, 16, L.cw * 2.1)
  $('#stage').animate(
    [
      { translate: '0 0' },
      { translate: '-6px 3px' },
      { translate: '5px -3px' },
      { translate: '-2px 1px' },
      { translate: '0 0' },
    ],
    { duration: 280 },
  )
}
let toastTimer
function toast(text) {
  $('#toast').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 2600)
}

/* ---------- Game ---------- */
function start(next = name) {
  clearTimeout(timer)
  for (const s of [...sprites.values()]) drop(s)
  name = next
  heap = []
  order = []
  selected = []
  dealt = false
  view = null
  hover = focusId = press = null
  sort = name === 'president' ? 'rank' : ''
  game = games[name]()
  history.replaceState(null, '', '?jeu=' + name)
  sync()
}
function schedule() {
  clearTimeout(timer)
  if (view.phase !== 'playing' || mine()) return
  timer = setTimeout(
    () => {
      game.robot()
      sync()
    },
    view.trace?.length ? 1500 : 1000,
  )
}
function act(move) {
  try {
    game.move(move)
  } catch (e) {
    toast(e.message)
    render()
    return false
  }
  selected = []
  hover = null
  sync()
  return true
}
const play = (ids) => act({ action: 'play', ids })
function choose(id) {
  selected = toggleCard(view, selected, id)
  tone(selected.includes(id) ? 520 : 380, selected.includes(id) ? 700 : 300, 0.07, 0.035)
  render()
}

/* ---------- Pointer: hit areas follow the resting fan, never the animated cards ---------- */
function hit(x, y) {
  if (!order.length || y < L.top - 14) return null
  let row = L.rows === 2 && y < L.base - L.ch / 2 ? 0 : L.rows - 1
  const from = row * L.per,
    count = Math.min(L.per, order.length - from)
  const left = slot(from).x - L.cw / 2,
    right = slot(from + count - 1).x + L.cw / 2
  if (x < left - 6 || x > right + 6) return null
  return order[from + clamp(Math.floor((x - left) / L.step), 0, count - 1)]
}
const ui = (t) => t.closest?.('button, [data-color], dialog, aside, #notice')
const stage = $('#stage')
stage.addEventListener('pointerdown', (e) => {
  if (e.button || ui(e.target)) return
  const id = hit(e.clientX, e.clientY)
  if (id == null) return
  focusId = null
  press = { id, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', pointer: e.pointerId }
  Object.assign(hooks.pointer, { x: e.clientX, y: e.clientY })
  stage.setPointerCapture(e.pointerId)
  hover = id
  placeHand()
})
stage.addEventListener('pointermove', (e) => {
  Object.assign(hooks.pointer, { x: e.clientX, y: e.clientY })
  if (!press) {
    if (e.pointerType !== 'mouse') return
    const id = ui(e.target) ? null : hit(e.clientX, e.clientY)
    if (id !== hover) {
      hover = id
      stage.style.cursor = id == null ? '' : 'grab'
      placeHand()
    }
    return
  }
  if (e.pointerId !== press.pointer) return
  const dx = e.clientX - press.x,
    dy = e.clientY - press.y
  if (!press.drag) {
    // A finger sliding sideways browses the hand; pulling up picks the card.
    if (press.touch && dy > -26) {
      const id = hit(e.clientX, Math.max(e.clientY, L.top)) ?? press.id
      if (id !== press.id) {
        press.id = hover = id
        press.browsed = true
        tone(300, 330, 0.025, 0.015)
        placeHand()
      }
      return
    }
    if (Math.hypot(dx, dy) < 7) return
    press.drag = true
    const s = sprites.get(press.id)
    if (!s) return (press = null)
    s.held = true
    stage.classList.add('dragging')
    s.sway = false
  }
  const s = sprites.get(press.id)
  if (!s) return (press = null)
  s.to = { x: e.clientX, y: e.clientY - (press.touch ? L.ch * 0.35 : 0), r: 0, s: 1.12, f: 0 }
  const over = e.clientY < L.top - 24
  stage.classList.toggle('dropping', over && mine())
  if (!over) {
    const row = L.rows === 2 && e.clientY < L.base - L.ch / 2 ? 0 : L.rows - 1
    const first = slot(row * L.per).x
    const to = clamp(
      row * L.per + Math.round((e.clientX - first) / L.step),
      row * L.per,
      Math.min(order.length, (row + 1) * L.per) - 1,
    )
    const at = order.indexOf(press.id)
    if (to !== at) {
      order.splice(at, 1)
      order.splice(to, 0, press.id)
      sort = ''
      placeHand()
    }
  }
})
function release(e) {
  if (!press || e.pointerId !== press.pointer) return
  const p = press,
    s = sprites.get(p.id)
  press = null
  stage.classList.remove('dropping', 'dragging')
  if (e.pointerType !== 'mouse' || p.drag) hover = null
  if (s) s.held = false
  if (e.type === 'pointercancel') return render()
  if (!p.drag) return choose(p.id)
  if (e.clientY < L.top - 24) {
    if (!mine()) toast('Attends ton tour.')
    else return void play(selected.includes(p.id) && !single(view.cfg) ? selected : [p.id])
  }
  render()
}
stage.addEventListener('pointerup', release)
stage.addEventListener('pointercancel', release)
stage.addEventListener('pointerleave', () => {
  if (!press && hover != null) {
    hover = null
    placeHand()
  }
})

/* ---------- Keyboard and buttons ---------- */
const cards = $('#cards')
const idOf = (el) => [...sprites.values()].find((s) => s.el === el)?.id
cards.addEventListener('focusin', (e) => {
  if (e.target.matches(':focus-visible')) {
    focusId = idOf(e.target)
    placeHand()
  }
})
cards.addEventListener('focusout', () => {
  focusId = null
  placeHand()
})
cards.addEventListener('keydown', (e) => {
  const id = idOf(e.target),
    at = order.indexOf(id)
  if (at < 0) return
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
  if (d) {
    e.preventDefault()
    const to = clamp(at + d, 0, order.length - 1)
    if (e.altKey) {
      order.splice(at, 1)
      order.splice(to, 0, id)
      sort = ''
      render()
    } else sprites.get(order[to]).el.focus()
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    choose(id)
  }
})
cards.addEventListener('click', (e) => {
  if (!e.detail) {
    const id = idOf(e.target.closest('.card'))
    if (order.includes(id)) choose(id)
  }
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-color]')
  if (!b) return
  const { act: a, game: g, color, notice } = b.dataset
  if (g) start(g)
  else if (color) act({ action: 'color', value: color })
  else if (notice) {
    localStorage.setItem('proto-notice', '1')
    motion.set(notice)
    $('#notice').hidden = true
    if (notice === 'full') start()
  } else if (a === 'play') play(selected)
  else if (a === 'draw' || b.id === 'deck') act({ action: 'draw' })
  else if (a === 'pass') act({ action: 'pass' })
  else if (a === 'again') start()
  else if (a === 'sort') {
    sort = sort === 'rank' ? 'suit' : 'rank'
    order = ordered(view.hand, sort).map((c) => c.id)
    render()
  } else if (b.id === 'open-log') {
    $('#log').hidden = !$('#log').hidden
    b.setAttribute('aria-expanded', !$('#log').hidden)
  } else if (b.id === 'open-settings') {
    settings()
    $('#settings').showModal()
  }
})
$('#colors').addEventListener('keydown', (e) => {
  const slices = [...document.querySelectorAll('#colors [data-color]')],
    at = slices.indexOf(e.target)
  if (at < 0) return
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (d) slices[(at + d + slices.length) % slices.length].focus()
  else if (e.key === 'Enter' || e.key === ' ') act({ action: 'color', value: e.target.dataset.color })
  else return
  e.preventDefault()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('#log').hidden = true
})

/* ---------- Settings ---------- */
let theme = localStorage.getItem('proto-theme')
if (!Object.hasOwn(themes, theme)) theme = 'club'
document.documentElement.dataset.theme = theme
function settings() {
  const radio = (group, v, label, note, on) =>
    `<label class="option" data-theme-dot="${v}"><input type="radio" name="${group}" value="${v}" ${on ? 'checked' : ''}><span>${label}${note ? '<small>' + note + '</small>' : ''}</span></label>`
  $('#motion-options').innerHTML =
    '<legend>Animations</legend>' +
    radio(
      'motion',
      'system',
      'Système',
      motion.systemReduced ? 'Réduites sur cet appareil' : 'Complètes sur cet appareil',
      motion.mode === 'system',
    ) +
    radio('motion', 'full', 'Complètes', 'Toujours, dans ce jeu', motion.mode === 'full') +
    radio('motion', 'reduced', 'Réduites', 'Presque aucun mouvement', motion.mode === 'reduced')
  $('#theme-options').innerHTML =
    '<legend>Table</legend>' +
    Object.entries(themes)
      .map(([v, l]) => radio('theme', v, l, '', theme === v))
      .join('')
  $('#sound').checked = soundOn
}
$('#settings').addEventListener('change', (e) => {
  const { name: n, value } = e.target
  if (n === 'motion') {
    motion.set(value)
    $('#notice').hidden = true
  }
  if (n === 'theme') {
    document.documentElement.dataset.theme = theme = value
    localStorage.setItem('proto-theme', value)
  }
  if (e.target.id === 'sound') {
    soundOn = e.target.checked
    localStorage.setItem('proto-sound', soundOn ? 'on' : 'off')
  }
})
$('#deck span').innerHTML = back
$('#notice').hidden = !(
  motion.mode === 'system' &&
  motion.systemReduced &&
  !localStorage.getItem('proto-notice')
)
addEventListener('resize', () => {
  layout()
  render()
})
start()
