import { avatar } from '../art.js'
import { label } from '../teams.js'
import { items } from '../rules.js'
import { paintAt } from '../policy.js'
import { deck } from '../engine.js'
import { esc, appended } from '../html.js'
import { layout, slot, seat, place, trick } from './layout.js'
import { attach, detach, sprites, sprite, drop as discard, motion, hooks, ring } from './motion.js'
import { front, back, describe, titleOf } from './faces.js'
import * as center from './center.js'
import { bind } from './input.js'
import { tone, puff, thud, shout, shake } from './effects.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const random = (id) => {
  const v = Math.sin((id + 1) * 91.7) * 4371
  return v - Math.floor(v) - 0.5
}
const arrows =
  '<path d="M22 122A82 82 0 0 1 128 23M112 8L131 24L114 42"/><path d="M178 78A82 82 0 0 1 72 177M88 192L69 176L86 158"/>'
const markup = `
  <div class="felt" aria-hidden="true"><i></i></div>
  <svg class="rotation" viewBox="0 0 200 200" role="img"><g class="edge">${arrows}</g><g class="line">${arrows}</g></svg>
  <div class="chairs"></div>
  <div class="center"></div>
  <div class="places"></div>
  <button type="button" class="stock"><span>${back}</span><b></b></button>
  <div class="pack" hidden><span>${back}</span></div>
  <div class="cards" role="group" aria-label="Ma main"></div>
  <div class="tray" hidden></div>
  <div class="fx" aria-hidden="true"></div>
  <div class="wheel" role="group" hidden></div>
  <details class="mates" hidden></details>
  <div class="dock">
    <div class="chair self"></div>
    <div class="table-info"><h3 role="status"></h3><span></span></div>
    <div class="order-bar" role="group" aria-label="Trier ma main"></div>
    <div class="moves"></div>
  </div>`

// Mounts the table once. Each state then moves the existing cards instead of drawing a new page.
export function mount(root, { act, select, sort, toast }) {
  root.innerHTML = markup
  const $ = (s) => root.querySelector(s)
  const el = Object.fromEntries(
    'felt rotation chairs center places stock pack cards tray fx wheel mates dock order-bar moves'
      .split(' ')
      .map((name) => [name, $('.' + name)]),
  )
  const self = $('.chair.self'),
    title = $('.table-info h3'),
    info = $('.table-info span')
  const state = {
    view: null,
    m: null,
    L: null,
    order: [],
    selected: [],
    mode: '',
    hover: null,
    focus: null,
    press: null,
  }
  let plays = [],
    chairs = [],
    allowed = null,
    waiting = null,
    gathering = null,
    lines = [],
    ghosts = 0,
    alive = true
  attach(el.cards, el.rotation)
  hooks.land = (s) => {
    thud(el.felt)
    puff(el.fx, s.to.x, s.to.y, '#fffbee', 7, state.L.cw * 0.9)
  }
  const later = (fn, ms) => setTimeout(() => alive && fn(), ms)
  // Writing only what changed keeps focus, scroll positions and running animations.
  const written = new WeakMap()
  function put(node, html) {
    if (written.get(node) === html) return false
    const focused = node.contains(document.activeElement) && document.activeElement.dataset.action
    node.innerHTML = html
    written.set(node, html)
    if (focused) node.querySelector(`[data-action="${focused}"]`)?.focus({ preventScroll: true })
    return true
  }

  function measure() {
    const { view, m, order } = state
    const width = root.clientWidth,
      height = root.clientHeight
    if (!width || !height) return false
    const flat = height < 430 && width >= 560
    root.classList.toggle('flat', flat)
    root.classList.toggle('narrow', width - (flat ? 196 : 0) < 700)
    const L = (state.L = layout({
      hand: order.length,
      players: view.players.length,
      me: view.me,
      stock: m.stock,
      tray: m.rows.length > 0 || !!m.result,
      empty: !view.pile.length && !m.covered,
      slots: m.slots,
      dock: flat ? 0 : el.dock.offsetHeight,
      width,
      height,
    }))
    const set = (name, v) =>
      root.style.setProperty(name, typeof v === 'number' ? v.toFixed(2) + 'px' : v)
    set('--cw', L.cw)
    set('--fw', L.felt.w)
    set('--fx', L.cx)
    set('--fy', L.felt.y)
    set('--fh', L.felt.h)
    set('--cy', L.cy)
    set('--px', L.px)
    set('--dock-y', L.dockY)
    set('--base', L.base)
    set('--scale', String(L.scale))
    set('--deck-x', L.stock.x)
    set('--deck-s', String(L.stock.s))
    for (const k of ['x', 'y', 'w', 'h']) set('--tray-' + k, L.tray[k])
    return true
  }

  /* Players */
  function chairMarkup(p, i) {
    const { view } = state
    const name = esc(p.name),
      place = !p.online ? 'Hors ligne' : p.place ? 'Nº ' + p.place : ''
    const badges = [
      p.team != null ? label(p.team) : '',
      place,
      p.tricks ? p.tricks + ' pli' + (p.tricks > 1 ? 's' : '') : '',
      view.cfg.tokens || p.tokens ? p.tokens + ' jetons' : '',
      p.points ? p.points + ' pts' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    const backs =
      i === view.me
        ? ''
        : `<span class="backs" aria-hidden="true">${Array.from({ length: Math.min(9, p.count) }, (_, k, n = Math.min(9, p.count)) => `<i style="--k:${k - (n - 1) / 2}"></i>`).join('')}</span>`
    return `${backs}<span class="portrait">${avatar(p.avatar)}<span class="badge" role="img" aria-label="${p.count} carte${p.count > 1 ? 's' : ''}">${p.count}</span></span><span class="guest"><strong title="${name}">${name}</strong>${badges ? '<small>' + esc(badges) + '</small>' : ''}</span>`
  }
  function drawChairs() {
    const { view, L, m } = state
    if (chairs.length !== view.players.length) {
      el.chairs.replaceChildren()
      chairs = view.players.map((_, i) => {
        if (i === view.me) return self
        const node = document.createElement('div')
        el.chairs.append(node)
        return node
      })
    }
    view.players.forEach((p, i) => {
      const node = chairs[i],
        active = view.cfg.turns && view.turn === i && !m.finished
      const at = seat(L, i)
      node.className = `chair${i === view.me ? ' self' : ''}${at.compact ? ' compact' : ''}${at.side ? ' ' + at.side : ''}${active ? ' playing' : ''}${p.online ? '' : ' away'}`
      node.dataset.seat = i
      node.dataset.group = p.team ?? ''
      if (active) node.setAttribute('aria-current', 'true')
      else node.removeAttribute('aria-current')
      if (i !== view.me) {
        node.style.left = at.x + 'px'
        node.style.top = at.y + 'px'
      }
      put(node, chairMarkup(p, i))
    })
  }

  /* Interface around the cards */
  function drawDock() {
    const { m, selected, view } = state
    const s = center.status(m)
    if (title.textContent !== s.text) title.textContent = s.text
    title.className = s.tone
    put(info, center.details(m))
    put(el['order-bar'], center.sorting(m, state.mode))
    put(el.moves, center.buttons(m, selected))
    put(self, chairMarkup(view.players[view.me], view.me))
  }
  function drawCenter() {
    const { m, view, L } = state,
      { cfg, stock, pile } = view
    put(el.center, center.felt(m, shownPile().length))
    const rows = center.tray(m)
    put(el.tray, rows)
    el.tray.hidden = !rows
    const team = center.mates(m)
    if (put(el.mates, team) && el.mates.hidden) el.mates.open = !L.narrow && !L.flat
    el.mates.hidden = !team
    el.stock.hidden = !m.stock
    el.stock.dataset.action = m.drawOp ? 'move-' + m.drawOp.id + '-0' : 'shoe'
    el.stock.disabled = !(m.drawOp ? m.drawOp.allowed : m.drawable)
    el.stock.setAttribute('aria-label', 'Piocher · ' + stock + ' cartes restantes')
    el.stock.querySelector('b').textContent = stock
    el.pack.hidden = !(view.board?.blind && view.players[view.me].count && !m.finished)
    put(
      el.places,
      m.slotted
        ? pile
            .map((c, j) => {
              const op = m.ops.find((o) => o.slots && o.slot === j),
                at = place(L, j)
              return `<button type="button" class="swap-card" data-action="${op ? 'move-' + op.id + '-' + j : ''}" aria-label="${describe(c, cfg)}" style="left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px" ${op?.allowed ? '' : 'disabled'}></button>`
            })
            .join('')
        : '',
    )
    if (m.picking && el.wheel.hidden) {
      put(el.wheel, center.wheel(cfg))
      el.wheel.setAttribute('aria-label', cfg.colors ? 'Choisir une couleur' : 'Choisir la famille')
    }
    el.wheel.hidden = !m.picking
    const turning = cfg.turns && !m.finished && view.players.length > 1 && !m.rows.length
    const reverse = view.direction === -1
    el.rotation.classList.toggle('over', !turning)
    el.rotation.classList.toggle('reverse', reverse)
    el.rotation.setAttribute('aria-label', reverse ? 'Sens antihoraire' : 'Sens horaire')
    const top = pile.at(-1)
    const tint = !cfg.colors
      ? ''
      : view.color
        ? paintAt(cfg, Math.max(0, items(cfg.suits).indexOf(view.color)))
        : top && top.type !== 'wild'
          ? paintAt(cfg, top.suit)
          : ''
    root.style.setProperty('--spin', tint || 'var(--trim)')
  }

  /* Hand */
  function placeHand() {
    const { L, order, selected, press, m } = state
    if (!L) return
    const focus = press?.drag ? null : (state.hover ?? state.focus)
    const at = order.indexOf(focus)
    order.forEach((id, i) => {
      const s = sprites.get(id)
      if (!s) return
      const p = slot(L, i),
        on = selected.includes(id),
        hot = id === focus
      const e = s.el
      e.classList.toggle('chosen', on)
      e.classList.toggle('dim', !!allowed && !allowed.has(id))
      e.classList.toggle('focus', id === state.focus)
      e.setAttribute('aria-pressed', on)
      e.setAttribute('aria-disabled', !m.playable)
      e.tabIndex = id === (order.includes(state.focus) ? state.focus : order[0]) ? 0 : -1
      if (s.held || waiting?.ids.includes(id)) return
      s.hot = hot
      let { x, y, r } = p
      // Neighbours step aside so the raised card can be read whole.
      if (at >= 0 && !hot && slot(L, at).row === p.row) {
        const d = i - at,
          need = clamp(L.cw * 0.86 - L.step, 0, L.cw * 0.42)
        x += Math.sign(d) * need * Math.max(0, 1 - (Math.abs(d) - 1) * 0.28)
      }
      if (on) {
        y -= L.ch * (L.rows > 2 ? 0.12 : 0.2)
        r *= 0.4
      }
      if (hot) {
        y -= L.ch * (press?.touch ? 0.42 : 0.13)
        r *= 0.25
      }
      s.to = { x: clamp(x, L.cw / 2 + 4, L.W - L.cw / 2 - 4), y, r, s: hot ? 1.13 : 1, f: 0 }
      s.z = 100 + i + (hot ? 100 : 0)
      s.width = L.cw
      s.sway = true
    })
    // Same order in the document, for the keyboard and screen readers.
    const focused = el.cards.contains(document.activeElement) ? document.activeElement : null
    let next = null
    for (let i = order.length - 1; i >= 0; i--) {
      const node = sprites.get(order[i])?.el
      if (!node) continue
      if (node.nextSibling !== next) el.cards.insertBefore(node, next)
      next = node
    }
    if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true })
  }
  function toHand(s, c) {
    s.zone = 'hand'
    s.landing = null
    s.k = 0
    s.el.className = 'card hand-card'
    s.el.removeAttribute('aria-hidden')
    s.el.setAttribute('role', 'button')
    s.el.setAttribute('aria-label', titleOf(c, state.view.cfg))
  }
  function toTable(s) {
    s.zone = 'table'
    s.sway = s.hot = s.held = false
    s.el.className = 'card on-table' + (s.el.classList.contains('tinted') ? ' tinted' : '')
    for (const a of ['aria-pressed', 'aria-disabled', 'tabindex']) s.el.removeAttribute(a)
    s.el.setAttribute('role', 'img')
  }
  function make(c, at) {
    if (sprites.has(c.id)) discard(sprites.get(c.id))
    const s = sprite(c.id, at, { back })
    s.el.dataset.piece = c.id
    dress(s, c)
    return s
  }
  // A card can change while it is held: naming the trump suit turns its cards into trumps.
  function dress(s, c) {
    const look = [c.type, c.value, c.symbol, c.suit, c.actionId].join('|')
    if (s.look === look) return
    s.look = look
    s.el.querySelector('.front').innerHTML = front(c, state.view.cfg)
    s.el.dataset.value = c.value
    s.el.dataset.symbol = c.symbol
    s.el.setAttribute('aria-label', titleOf(c, state.view.cfg))
  }
  function leave(s, to) {
    toTable(s)
    delete s.el.dataset.piece
    s.el.setAttribute('aria-hidden', 'true')
    s.leaving = true
    s.landing = null
    s.to = to
    s.id = 'gone' + ghosts++
    for (const [key, v] of sprites) if (v === s) sprites.delete(key)
    sprites.set(s.id, s)
  }
  const away = (i) => ({ ...seat(state.L, i), r: 60, s: 0.35, f: 180 })
  function ghost(from, to, delay) {
    if (!motion.full) return
    const s = sprite('ghost' + ghosts, { x: from.x, y: from.y, f: 180, s: 0.6 }, { back })
    s.delay = delay
    s.hideWait = true
    leave(s, { x: to.x, y: to.y, r: 200, s: 0.42, f: 180 })
  }

  /* Cards on the felt */
  // Games that replace the pile keep a few older plays underneath, only for looks.
  const messy = (view) => !!view.cfg.replace && !view.cfg.phases?.length
  function shownPile() {
    const { view, m } = state
    if (m.covered) return []
    return m.slotted || m.trick ? view.pile : view.pile.slice(messy(view) ? -8 : -5)
  }
  function spot(c, j) {
    const { L, m, view } = state
    if (m.slotted) return { ...place(L, j), r: random(c.id) * 4, f: 0 }
    if (m.trick && c.owner != null) {
      const nth = view.pile.slice(0, j).filter((x) => x.owner === c.owner).length
      const at = trick(L, c.owner)
      return { ...at, x: at.x + nth * 9, y: at.y + nth * 7, f: 0 }
    }
    return null
  }
  function placeHeap() {
    const { L } = state
    const top = shownPile()
    top.forEach((c, j) => {
      const s = sprites.get(c.id),
        to = spot(c, j)
      if (s && to && s.zone === 'table') {
        s.to = to
        s.z = 20 + j
      }
    })
    if (top.length && spot(top[0], 0)) return
    plays.forEach((play, depth) => {
      const age = plays.length - 1 - depth,
        n = play.length
      const spread = Math.min(L.cw * L.scale * 0.46, (L.felt.w * 0.5) / n)
      play.forEach((id, i) => {
        const s = sprites.get(id)
        if (!s || s.zone !== 'table') return
        s.to = {
          x: L.px + (i - (n - 1) / 2) * spread + random(id) * 14 + (age ? random(id + 7) * 26 : 0),
          y: L.cy + random(id + 3) * 10,
          r: random(id + 5) * (age ? 34 : 13),
          s: L.scale,
          f: 0,
        }
        s.z = 10 + depth * 9 + i
      })
    })
  }
  function gather() {
    if (!gathering) return
    clearTimeout(gathering.timer)
    const { list, goal } = gathering
    gathering = null
    for (const s of list) if (!s.leaving) leave(s, away(goal))
  }
  // The engine clears a trick in the same move as its last card, so that card is only named in the log.
  function lastOfTrick(view, news) {
    const { cfg } = view,
      trump = cfg.trumpRanks ? cfg.auction[view.bid]?.name : null
    const names = view.players.map((p, i) => [p.name + ' joue ', i])
    for (const line of [...news].reverse()) {
      const found = names.find(([start]) => line.startsWith(start))
      if (!found || found[1] === view.me) continue
      const text = line.slice(found[0].length).replace(/\.$/, '')
      const c = deck(cfg).find((v) => v.value + v.symbol === text || v.value + ' ' + v.symbol === text)
      // Its real number is unknown here, so it gets one no other card can have.
      if (c)
        return {
          ...c,
          id: -1 - ghosts++,
          owner: found[1],
          type: c.symbol === trump ? 'trump' : c.type,
        }
    }
    return null
  }

  function reset() {
    state.cancel?.()
    clearTimeout(waiting?.timer)
    clearTimeout(gathering?.timer)
    gathering = waiting = null
    for (const s of [...sprites.values()]) discard(s)
    plays = []
    state.view = state.focus = state.hover = null
    allowed = null
    el.fx.replaceChildren()
  }

  let handIndex = 0
  function update(view, { selected = [], order = [], mode = '', fresh = false } = {}) {
    if (
      fresh ||
      (state.view && (state.view.me !== view.me || state.view.players.length !== view.players.length))
    )
      reset()
    gather()
    clearTimeout(waiting?.timer)
    waiting = null
    // Capture focus before the action bar is updated or a hand card loses its tabindex.
    const active = document.activeElement
    const inWheel = el.wheel.contains(active)
    const tableFocused = root.contains(active)
    const keyboard = tableFocused && active.matches(':focus-visible')
    const opening = el.wheel.hidden
    const before = state.view,
      still = !before && !fresh
    // Practice hands over the live log, so keep a copy of the lines already seen.
    const news = appended(lines, view.log)
    lines = [...view.log]
    state.view = view
    state.mode = mode
    const ids = new Set(view.hand.map((c) => c.id))
    const removed = state.order.findIndex((id) => !ids.has(id))
    if (!before) handIndex = 0
    else if (removed >= 0) handIndex = removed
    state.selected = selected.filter((id) => ids.has(id))
    if (state.press && !ids.has(state.press.id)) state.cancel()
    if (state.press?.drag) {
      // The player is rearranging the hand: keep that order and only add what is new.
      const kept = state.order.filter((id) => ids.has(id))
      state.order = [...kept, ...order.filter((id) => !kept.includes(id))]
      state.press.order = order
    } else state.order = [...order]
    if (!ids.has(state.focus)) state.focus = null
    if (!ids.has(state.hover)) state.hover = null
    const m = (state.m = center.read(view, state.selected))
    allowed = center.playableCards(m)
    drawDock()
    if (!measure()) return
    const { L } = state
    const from = m.stock ? L.stock : { x: L.cx, y: L.cy, s: 0.8 }

    const visible = shownPile(),
      shown = new Set(visible.map((c) => c.id)),
      inPile = new Set(view.pile.map((c) => c.id))
    const wasShown = new Set(before?.pile.map((c) => c.id))

    // 1. Cards that left both the hand and the felt.
    const gone = [...sprites.values()].filter(
      (s) => typeof s.id === 'number' && !s.leaving && !ids.has(s.id) && !shown.has(s.id),
    )
    const kept =
      messy(view) && !m.slotted && !m.trick && view.pile.length ? new Set(plays.flat()) : new Set()
    const fromHand = gone.filter((s) => s.zone === 'hand')
    if (m.trick && before && !view.pile.length && gone.length) {
      let goal = view.players.findIndex((p, i) => p.tricks > (before.players[i].tricks || 0))
      if (goal < 0) goal = view.players.findIndex((p, i) => p.count > before.players[i].count)
      if (goal < 0) goal = view.turn
      const last = fromHand.length ? null : lastOfTrick(view, news)
      if (last) {
        const s = make(last, { ...seat(L, last.owner), s: 0.5, f: 180, r: 40 })
        toTable(s)
        s.to = { ...trick(L, last.owner), f: 0 }
        s.z = 40
        s.landing = true
        gone.push(s)
      }
      for (const s of fromHand) {
        toTable(s)
        s.to = { ...trick(L, view.me), f: 0 }
        s.z = 40
        s.landing = true
      }
      gathering = { list: gone, goal, timer: later(gather, 950) }
    } else
      for (const s of gone) {
        if (kept.has(s.id)) continue
        if (inPile.has(s.id) && !m.covered) discard(s)
        else if (m.covered || view.board?.suit)
          leave(s, { x: L.px, y: L.cy, r: 0, s: L.scale * 0.8, f: 180 })
        else if (s.zone === 'hand' && m.rows.length)
          leave(s, { x: L.tray.x + L.tray.w / 2, y: L.tray.y + L.tray.h / 2, r: 0, s: 0.3, f: 0 })
        else if (m.slotted) discard(s)
        else leave(s, { x: L.W + L.cw * 2, y: L.cy - 60, r: 80, s: 0.8, f: 180 })
      }

    // 2. Cards that entered the hand.
    view.hand.forEach((c) => {
      let s = sprites.get(c.id)
      if (s) dress(s, c)
      if (s?.zone === 'hand') return
      const i = state.order.indexOf(c.id)
      if (s && wasShown.has(c.id)) {
        toHand(s, c)
        s.el.dataset.flight = 'draw'
        plays = plays.map((p) => p.filter((id) => id !== c.id)).filter((p) => p.length)
        return
      }
      plays = plays.map((p) => p.filter((id) => id !== c.id)).filter((p) => p.length)
      s = make(c, still ? { ...slot(L, i) } : { ...from, r: -14, f: 180 })
      toHand(s, c)
      if (still) return
      s.el.dataset.flight = 'draw'
      s.hideWait = true
      s.delay = 0.05 + (fresh ? i * (state.order.length > 12 ? 0.028 : 0.07) : 0)
      if (!fresh) later(() => tone(520, 240, 0.09, 0.04), 60)
    })

    // 3. Cards that reached the felt.
    for (const c of visible) if (sprites.has(c.id)) dress(sprites.get(c.id), c)
    const added = visible.filter((c) => sprites.get(c.id)?.zone !== 'table')
    added.forEach((c, i) => {
      let s = sprites.get(c.id)
      if (!s) {
        const n = view.players.length
        const who = c.owner ?? (n === 2 && !view.cfg.turns ? 1 - view.me : before?.turn)
        const start = still
          ? { x: L.px, y: L.cy, s: L.scale }
          : fresh || who == null || who < 0
            ? { ...from, f: 180 }
            : {
                ...(who === view.me && view.board?.blind ? { x: L.cx, y: L.base } : seat(L, who)),
                s: 0.5,
                f: 180,
                r: 40,
              }
        s = make(c, start)
        s.fixed = still
      }
      toTable(s)
      s.el.setAttribute('aria-label', titleOf(c, view.cfg))
      s.k = 150
      if (still) return
      s.el.dataset.flight = 'play'
      s.delay = i * 0.07
      s.landing = true
    })
    if (messy(view)) {
      if (!view.pile.length) plays = []
      else if (added.length) {
        plays.push(added.map((c) => c.id))
        while (plays.length > 4)
          for (const id of plays.shift()) {
            const s = sprites.get(id)
            if (s && !shown.has(id)) discard(s)
          }
      }
    } else {
      plays = plays.map((p) => p.filter((id) => shown.has(id))).filter((p) => p.length)
      if (added.length > 3) for (const c of added) plays.push([c.id])
      else if (added.length) plays.push(added.map((c) => c.id))
      const rank = new Map(visible.map((c, i) => [c.id, i]))
      plays.sort((a, b) => rank.get(a[0]) - rank.get(b[0]))
    }

    drawChairs()
    drawCenter()
    placeHand()
    placeHeap()
    // Never steal focus from the discussion, a dialog or another control outside the table.
    if (m.picking && opening && (tableFocused || active === document.body)) {
      el.wheel.querySelector('.color-pick')?.focus({ preventScroll: true })
    } else if (!m.picking && (inWheel || (keyboard && removed >= 0))) {
      const next = state.order[Math.min(handIndex, state.order.length - 1)]
      const target =
        (!m.finished && sprites.get(next)?.el) || el.moves.querySelector('button:enabled') || title
      if (target === title) title.tabIndex = -1
      target.focus({ preventScroll: true })
    }
    if (still) for (const s of sprites.values()) if (typeof s.id === 'number') Object.assign(s, s.to)

    // 4. Everything that moves without showing its face.
    if (before) {
      const source = m.stock ? L.stock : { x: L.px, y: L.cy }
      if (!m.trick)
        view.players.forEach((p, i) => {
          if (i === view.me) return
          for (let k = 0; k < Math.min(4, p.count - before.players[i].count); k++)
            ghost(source, seat(L, i), k * 0.12)
        })
    }
    ring.running = !m.finished
    ring.set(view.direction === -1 ? -1 : 1, !before)
    if (before && before.turn !== view.turn) ring.step()
    tint(still)
    const trace = view.trace?.join(' · ')
    if (
      before &&
      trace &&
      (added.length || trace !== before.trace?.join(' · ')) &&
      view.stage !== 'color'
    )
      later(() => announce(view), motion.full && added.length ? 330 : 0)
  }
  // A played joker takes the colour its player asked for and keeps it under later cards.
  function tint(still) {
    const { view, L } = state,
      last = view.pile.at(-1),
      s = last && sprites.get(last.id)
    if (last?.type !== 'wild' || !view.color || !s || s.el.classList.contains('tinted')) return
    const colour = paintAt(view.cfg, Math.max(0, items(view.cfg.suits).indexOf(view.color)))
    s.el.style.setProperty('--tone', colour)
    s.el.classList.add('tinted')
    if (!motion.full || still) return
    s.v.q = 3.4
    s.v.s = 2.2
    puff(el.fx, L.px, L.cy, colour, 14, L.cw * 1.7)
  }
  function announce(view) {
    const { L } = state
    const names = view.trace.filter((t) =>
      view.cfg.rules.some(
        (r) =>
          r.name === t &&
          !r.then.some((a) => ['win', 'trick', 'rank', 'score', 'teams', 'end'].includes(a.op)),
      ),
    )
    if (!names.length) return
    shout(el.fx, names.join(' · '), Math.max(24, L.cy - (L.ch * L.scale) / 2 - 12))
    const top = view.pile.at(-1)
    puff(
      el.fx,
      L.px,
      L.cy,
      view.cfg.colors && top && top.type !== 'wild' ? paintAt(view.cfg, top.suit) : '#ffda47',
      16,
      L.cw * 2.1,
    )
    shake(root)
  }

  const unbind = bind(root, state, {
    place: placeHand,
    choose(id) {
      if (!state.m.playable) return placeHand()
      const on = !state.selected.includes(id)
      tone(on ? 520 : 380, on ? 700 : 300, 0.07, 0.035)
      select(id)
    },
    drop(id, ids, move) {
      if (move.error) {
        const s = sprites.get(id)
        if (s) s.el.dataset.flight = 'return'
        toast(move.error)
        if (move.select && !state.selected.includes(id)) return select(id)
        return placeHand()
      }
      // Hold the cards where they were dropped until the server answers.
      waiting = { ids: [id], timer: later(() => ((waiting = null), placeHand()), 1200) }
      const { action, ...extra } = move
      act(action, extra)
    },
    sort,
  })
  const observer = new ResizeObserver(() => {
    if (!state.view || !measure()) return
    drawChairs()
    drawCenter()
    placeHand()
    placeHeap()
  })
  observer.observe(root)
  return {
    update,
    refreshSeats(view) {
      if (!state.L || !state.view) return
      state.view = view
      drawChairs()
    },
    destroy() {
      alive = false
      clearTimeout(gathering?.timer)
      clearTimeout(waiting?.timer)
      observer.disconnect()
      unbind()
      detach()
      hooks.land = () => {}
    },
  }
}
