import { current, inputOf, normal, uses } from './library.js'
import { commands, total } from './formats.js'
import { icon, avatar } from './art.js'
import {
  canBot,
  deckSize,
  reserveSize,
  items,
  blocked,
  single,
  tests,
  actions,
  events,
} from './rules.js'
import { deal, act, botMove, callOptions } from './engine.js'
export const esc = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const btn = (action, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`
export const styles = { club: 'Club', ember: 'Braise', pop: 'Pop', orbit: 'Orbite' }
export const immersive = (style) => style === 'club' || style === 'ember'
function backs(count) {
  const n = Math.min(9, count)
  return (
    '<span class="backs" aria-hidden="true">' +
    Array.from({ length: n }, (_, i) => {
      const x = (i - (n - 1) / 2) / Math.max(1, (n - 1) / 2)
      return `<i style="--spin:${x * 16}deg;--arc:${x * x * 10}%"><b>♠</b></i>`
    }).join('') +
    '</span>'
  )
}

function playerBadge(room, index, position) {
  const { me, players, cfg, turn, phase } = room,
    p = players[index]
  const active = cfg.turns && turn === index && phase === 'playing'
  const badges = [
    !p.online ? 'Hors ligne' : p.place ? 'Nº ' + p.place : '',
    p.tricks ? p.tricks + ' pli' + (p.tricks > 1 ? 's' : '') : '',
    cfg.tokens || p.tokens ? p.tokens + ' jetons' : '',
    p.points ? p.points + ' pts' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const name = esc(p.name)
  return `<div class="chair ${position}${active ? ' playing' : ''}" data-seat="${index}" ${active ? 'aria-current="true"' : ''}>
 <div class="guest"><span class="portrait">${avatar(p.avatar)}<span class="badge" aria-label="${p.count} cartes">${p.count}</span></span>
 <div class="guest-name"><strong title="${name}">${name}</strong>${badges ? '<small>' + esc(badges) + '</small>' : index === me ? '<small>Toi</small>' : ''}</div></div>
 ${index !== me ? backs(p.count) : ''}</div>`
}
function opponents(room) {
  const n = room.players.length
  const positions = n <= 2 ? Array(n - 1).fill('north') : ['west', ...Array(n - 3).fill('north'), 'east']
  const html = positions.map((side, j) => playerBadge(room, (room.me + j + 1) % n, side))
  return (
    '<div class="rail">' +
    html.filter((_, i) => positions[i] === 'north').join('') +
    '</div>' +
    html.filter((_, i) => positions[i] !== 'north').join('')
  )
}
function rotation(room) {
  if (!room.cfg.turns || room.phase === 'finished') return ''
  const ccw = room.direction === -1
  return `<svg class="rotation ${ccw ? 'reverse' : ''}" role="img" aria-label="${ccw ? 'Sens antihoraire' : 'Sens horaire'}" viewBox="0 0 300 202">
 ${[0, 180].map((a) => `<g transform="rotate(${a} 150 101)"><path d="M37 145C-10 87 39 15 137 15" stroke="currentColor" fill="none" stroke-width="9" stroke-linecap="round"/><path d="M129 1L155 15 129 30Z" fill="currentColor"/></g>`).join('')}
 </svg>`
}
function shoe(stock, enabled) {
  return btn(
    'shoe',
    `<span aria-hidden="true">♠</span><b>${stock}</b>`,
    'stock',
    `aria-label="Piocher · ${stock} cartes restantes" ${enabled ? '' : 'disabled'}`,
  )
}
export function summary(r) {
  const when = r.when
    .map(
      (c) => (c.not ? 'Non · ' : '') + tests[c.test][0] + (c.value !== undefined ? ' ' + c.value : ''),
    )
    .join(r.any ? ' ou ' : ' et ')
  const then = r.then
    .map((a) => actions[a.op][0] + (a.value !== undefined ? ' ' + a.value : ''))
    .join(' puis ')
  return esc([events[r.on], when, then].filter(Boolean).join(' → '))
}
export function ruleBook(cfg) {
  return (
    `<p>${esc(cfg.notes)}</p><p>${esc(cfg.ranks)} · ${esc(cfg.suits)}</p><p>${cfg.tokens} jetons par joueur · ${cfg.turns ? 'Tour par tour' : 'Jeu libre'}</p>` +
    cfg.rules
      .filter((r) => !r.off)
      .map((r) => '<strong>' + esc(r.name) + '</strong><p>' + summary(r) + '</p>')
      .join('')
  )
}
export function card(c, cfg) {
  const suit = c.suit,
    paint = cfg.colors
      ? ['#ff7564', '#6cb7ff', '#ffdb51', '#67e3ba', '#c5a5ff', '#ffb8d2', '#ff995e', '#a6ec7d'][
          suit % 8
        ]
      : 'var(--paper)'
  const color = cfg.colors
    ? '#1a1622'
    : ['♥', '♦'].includes(c.symbol)
      ? '#d42639'
      : c.type === 'trump'
        ? '#946111'
        : '#161423'
  const matches = cfg.rules.filter(
    (r) =>
      !r.off &&
      r.on === 'play' &&
      r.when.some(
        (v) =>
          !v.not &&
          ((v.test === 'value' && v.value === c.value) || (v.test === 'wild' && c.type === 'wild')),
      ),
  )
  const effect = matches.flatMap((r) => r.then)[0]
  const mark =
    effect &&
    { nextDraw: '+' + effect.value, skip: '⊘', reverse: '⇄', choose: '✦', again: '↺' }[effect.op]
  return `<span data-piece="${c.id}" data-from="${c.owner ?? ''}" class="card ${cfg.colors ? 'bright' : ''}" style="--paint:${paint};--color:${color}" title="${esc(matches.map((r) => r.name).join(' · '))}"><b class="${c.value.length > 2 ? 'long' : ''}">${esc(c.value)}</b><i class="${c.symbol.length > 1 ? 'long' : ''}">${esc(c.symbol)}</i><span aria-hidden="true" class="rank-art">${esc(c.value)}</span><small aria-hidden="true">${mark || esc(c.value)}</small></span>`
}
export function seat(p, i, me, turn, cfg) {
  const status = [
    !p.online ? 'Hors ligne' : p.place ? 'Nº ' + p.place : p.count + ' carte' + (p.count > 1 ? 's' : ''),
    p.tricks ? p.tricks + ' pli' + (p.tricks > 1 ? 's' : '') : '',
    cfg.tokens || p.tokens ? p.tokens + ' jetons' : '',
    p.points ? p.points + ' pts' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return `<div class="seat ${cfg.turns && turn === i ? 'current' : ''}">${avatar(p.avatar)}<div><strong>${esc(p.name)}${i === me ? ' (toi)' : ''}</strong><small>${status}</small></div></div>`
}
function boardInfo(r) {
  const { cfg, board: b, me, hand, players } = r
  if (!b) return ''
  const info = [current(r)?.name].filter(Boolean)
  if (b.message) info.push(b.message)
  else if (b.left) info.push('Réserve · ' + b.left[me])
  else if (b.suit) info.push('Famille ' + b.suit + ' · ' + b.count + ' en jeu')
  else if (uses(cfg, 'compareTotal')) info.push('Main · ' + total(hand, cfg.limit) + ' / ' + cfg.limit)
  else if (uses(cfg, 'open')) info.push((b.folded.includes(me) ? 'Couché · ' : '') + 'Pot ' + r.pot)
  else if (uses(cfg, 'allies'))
    info.push(
      'Avec ' +
        players
          .filter((_, j) => j !== me && me % 2 === j % 2)
          .map((p) => p.name)
          .join(', '),
    )
  else if (uses(cfg, 'round')) info.push(b.round + ' / ' + cfg.limit)
  else if (uses(cfg, 'bank')) info.push(r.pile.length + ' en jeu · Objectif ' + cfg.limit)
  else if (r.stock) info.push('Pioche · ' + r.stock)
  return info.join(' · ')
}
function boardDetails(r) {
  const b = r.board
  if (!b) return ''
  const lines =
    (b.groups?.length ? b.groups : null)?.map((g) => [r.players[g.owner].name, g.cards]) ||
    b.reveal?.map((g) => [g.name + ' · ' + g.kind, g.cards]) ||
    []
  return lines.length
    ? '<div class="exposed">' +
        lines
          .map(
            ([who, cards]) =>
              '<div><strong>' +
              esc(who) +
              '</strong> ' +
              cards.map((c) => '<span>' + esc(c.value + c.symbol) + '</span>').join(' ') +
              '</div>',
          )
          .join('') +
        '</div>'
    : ''
}
function commandButton(op, content, cls) {
  return btn('move-' + op.id + '-' + op.slot, content, cls, op.allowed ? '' : 'disabled')
}
function center(r, ops) {
  const { cfg, pile, board: b } = r
  if (b?.count) return '<div class="covered">' + backs(b.count) + '</div>'
  if (ops.some((o) => o.slots)) {
    return (
      '<div class="exchange">' +
      pile
        .map((c, j) => {
          const op = ops.find((o) => o.slots && o.slot === j)
          return op ? commandButton(op, card(c, cfg), 'swap-card') : card(c, cfg)
        })
        .join('') +
      '</div>'
    )
  }
  const visible = b && uses(cfg, 'pileDraw') ? pile.slice(-1) : pile
  const empty = b?.suit
    ? 'Annonce ' + b.suit
    : b?.blind
      ? 'Paquets prêts'
      : b && r.pot
        ? 'Pot · ' + r.pot
        : current(r)?.name || 'Table vide'
  return (
    '<div class="pile ' +
    (visible.length > 5 ? 'packed' : '') +
    '">' +
    (visible.map((c) => card(c, cfg)).join('') || '<span class="vacant">' + esc(empty) + '</span>') +
    '</div>'
  )
}
export function table(room, selected, style) {
  const surround = immersive(style)
  const { cfg, pile, hand, phase, players, me, turn, discard, taker, stock, winner, pot, stage } = room
  const mine = (!cfg.turns || turn === me) && !players[me].place
  const finished = phase === 'finished',
    playing = stage === 'play',
    choosing = stage === 'discard'
  const custom = !normal(room)
  const selectable = choosing || !custom || current(room).moves.some((m) => inputOf(m))
  const playable = selectable && mine && (playing || choosing),
    cards = hand.filter((c) => selected.includes(c.id))
  const ops = commands(room, me, hand, cards)
  const reason = playing && cards.length ? blocked(room, { ...players[me], hand }, cards) : ''
  const valid = choosing ? selected.length === discard : cards.length && !reason
  const prompts = {
    bid: cfg.trumpRanks ? 'Choisis un atout' : 'Choisis ton enchère',
    call: 'Appelle une carte',
    discard: 'Écarte ' + discard + ' cartes',
    color: 'Choisis la famille',
  }
  const status = finished
    ? winner
      ? esc(winner) + ' remporte la manche !'
      : 'Manche terminée'
    : !mine
      ? 'Au tour de ' + esc(players[turn].name)
      : prompts[stage] ||
        (ops.some((o) => o.slots)
          ? !cards.length
            ? 'Choisis une carte'
            : ops.some((o) => o.slots && o.allowed)
              ? 'Touche une pile'
              : 'Choisis une autre carte'
          : !cfg.turns
            ? 'Jeu libre'
            : 'À toi de jouer')
  const choices = {
    bid: () =>
      cfg.auction
        .map((a, i) =>
          i > room.bid
            ? btn('bid-' + i, esc(a.name) + (cfg.trumpRanks ? '' : ' ×' + a.factor), 'primary')
            : '',
        )
        .join('') + btn('decline', 'Passer', 'outline'),
    call: () => room.calls.map((c, i) => btn('call-' + i, esc(c.value + c.symbol), 'primary')).join(''),
    color: () =>
      items(cfg.suits)
        .map((s, i) => btn('color-' + i, esc(s), 'primary'))
        .join(''),
  }
  const info = [
    !finished && esc(boardInfo(room) || ''),
    cfg.trumpRanks && !finished ? 'Avec ' + esc(players[(me + 2) % 4].name) : '',
    room.bid >= 0 && taker !== null
      ? esc(players[taker].name) + ' · ' + esc(cfg.auction[room.bid].name)
      : '',
    room.call ? 'Appel ' + esc(room.call.value + room.call.symbol) : '',
    room.color ? 'Famille ' + esc(room.color) : '',
    room.direction === -1 ? 'Sens inversé' : '',
    esc(room.result?.length > 55 ? 'Résultat détaillé sous la table' : room.result || ''),
  ]
    .filter(Boolean)
    .join(' · ')
  const short = hand.length <= 10
  const drawable = mine && playing && !finished && (stock || cfg.recycle)
  const frame = surround
    ? '<div class="cloth" aria-hidden="true"><div class="weave"></div></div>' + opponents(room)
    : ''
  return `<div class="felt" data-count="${players.length}">${frame}
  <div class="table-info"><h3 aria-live="polite">${status}</h3>${info ? '<span>' + info + '</span>' : ''}</div>
  <div class="plane">
   ${surround ? rotation(room) : ''}
   ${!custom && cfg.draw ? shoe(stock, drawable) : ''}
   ${center(room, ops)}
  </div>
  ${!custom && cfg.tokens && playing && !finished ? `<div class="actions bank">Pot · ${pot} ${btn('bet', 'Miser', 'soft', !players[me].tokens || players[me].place ? 'disabled' : '') + btn('collect', 'Encaisser', 'soft', !pot || players[me].place ? 'disabled' : '')}</div>` : ''}
 </div>
 <div class="dock">
 ${surround ? playerBadge(room, me, 'self') : ''}
 ${
   finished
     ? players[me].host
       ? btn('start', 'Rejouer', 'primary')
       : '<p>En attente de l’hôte.</p>'
     : `
  <div class="actions moves">
   ${mine && choices[stage] ? choices[stage]() : ''}
   ${ops
     .filter((o) => !o.slots)
     .map((o, j) => commandButton(o, esc(o.text), j ? 'outline' : 'primary'))
     .join('')}
   ${(!custom && playing) || (choosing && mine) ? btn(choosing ? 'discard' : 'play', choosing ? 'Écarter ' + selected.length + '/' + discard : 'Jouer' + (selected.length ? ' (' + selected.length + ')' : ''), 'primary', playable && valid ? '' : 'disabled') : ''}
   ${!custom && playing && cfg.draw ? btn('draw', 'Piocher', 'outline', mine && (stock || cfg.recycle) ? '' : 'disabled') : ''}
   ${!custom && playing && cfg.turns && cfg.pass !== 'none' ? btn('pass', 'Passer', 'outline', mine && (cfg.pass === 'turn' || pile.length) ? '' : 'disabled') : ''}
   ${!custom && playing && cfg.collect && pile.length ? btn('trick', 'Ramasser le pli', 'outline') : ''}
  </div>
  ${reason ? '<div role="status" class="reason">' + esc(reason) + '</div>' : ''}
  <div class="hand ${short ? 'fan' : 'many'}" style="--cards:${Math.max(1, hand.length)}">${hand
    .map((c, i) => {
      const x = (i - (hand.length - 1) / 2) / Math.max(1, (hand.length - 1) / 2)
      return btn(
        'card-' + c.id,
        card(c, cfg),
        'hand-card' +
          (surround &&
          playable &&
          single(cfg) &&
          !choosing &&
          blocked(room, { ...players[me], hand }, [c])
            ? ' unavailable'
            : ''),
        `aria-pressed="${selected.includes(c.id)}" style="--angle:${x * 10}deg;--rise:${x * x * 18}px" ${playable ? '' : 'disabled'}`,
      )
    })
    .join('')}</div>`
 }
 </div>
 ${finished && room.result?.length > 55 ? '<div class="exposed">' + esc(room.result) + '</div>' : ''}
 ${boardDetails(room)}
 ${room.trace?.length ? `<div class="trace">${icon('check')}${room.trace.map(esc).join(' · ')}</div>` : ''}`
}
export function toggleCard(room, selected, id) {
  if (selected.includes(id)) return selected.filter((v) => v !== id)
  const inputs = current(room)?.moves.map(inputOf).filter(Boolean) || []
  return ((!normal(room) && inputs.every((t) => ['one', 'slot', 'adjacent'].includes(t))) ||
    single(room.cfg)) &&
    room.stage !== 'discard'
    ? [id]
    : [...selected, id]
}

// A private in-memory table for trying a draft without opening a network room.
export function sandbox(cfg, key, fixture = false) {
  let count = fixture ? 4 : canBot(cfg) ? Math.min(cfg.max, Math.max(3, cfg.min)) : cfg.min
  while (
    count > cfg.min &&
    deckSize(cfg) - reserveSize(cfg, count) - Number(cfg.flip) < count * (cfg.hand || 1)
  )
    count--
  const players = Array.from({ length: count }, (_, i) => ({
    name: ['Camille', 'Mochi', 'Pico', 'Kiwi', 'Nova', 'Milo', 'Cosmo', 'Zig'][i],
    avatar: [1, 3, 0, 2, 4, 5, 0, 1][i],
    online: true,
    host: i === 0,
  }))
  const r = { cfg, players, key }
  const restart = () => {
    deal(r)
    if (fixture) {
      const deck = [...r.stock, ...r.pile, ...players.flatMap((p) => p.hand)].sort(
        (a, b) => a.rank - b.rank || a.suit - b.suit,
      )
      const take = (suit, value) =>
        deck.splice(
          deck.findIndex((c) => c.suit === suit && c.value === value),
          1,
        )[0]
      players[0].hand = [
        [0, '2'],
        [1, '7'],
        [2, '9'],
        [3, '14'],
        [0, '7'],
        [1, '15'],
        [3, '3'],
      ].map(([s, v]) => take(s, v))
      r.pile = [take(0, '9')]
      for (const p of players.slice(1)) p.hand = deck.splice(0, 7)
      r.stock = deck
    }
  }
  restart()
  return {
    r,
    restart,
    move: (m) => act(r, players[0], m),
    robot: () => botMove(r),
    view: () => ({
      ...r,
      me: 0,
      hand: r.board?.blind ? [] : players[0].hand,
      stock: r.stock.length,
      calls: callOptions(cfg, players[0].hand),
      players: players.map((p) => ({ ...p, count: p.hand.length })),
    }),
  }
}
