// Reads a game state and says what the table must show. The rules stay in the engine.
import { items, blocked, single } from '../rules.js'
import { current, inputOf, normal, uses } from '../library.js'
import { commands, total } from '../formats.js'
import { paintAt, ink } from '../policy.js'
import { glyph } from '../desk.js'
import { esc, btn } from '../html.js'
import { mini, rulesOf } from './faces.js'

const long = 55
export const outcome = (r) =>
  r.winner
    ? r.winner + (r.winner.includes(' et ') ? ' remportent' : ' remporte') + ' la manche !'
    : 'Manche terminée'

export function read(r, selected) {
  const { cfg, hand, players, me, turn, stage, phase, board: b, pile, stock } = r
  const finished = phase === 'finished',
    self = { ...players[me], hand }
  const mine = !finished && (!cfg.turns || turn === me) && !self.place
  const playing = stage === 'play',
    choosing = stage === 'discard',
    custom = !normal(r)
  const selectable = choosing || !custom || current(r).moves.some((m) => inputOf(m))
  const playable = mine && selectable && (playing || choosing)
  const cards = hand.filter((c) => selected.includes(c.id))
  const ops = finished ? [] : commands(r, me, hand, cards)
  const reason = !finished && playing && cards.length ? blocked(r, self, cards) || '' : ''
  const slotted = !finished && !!current(r)?.moves.some((m) => ['slot', 'adjacent'].includes(inputOf(m)))
  const drawOp = ops.find((o) => !o.slots && o.move.steps.some((s) => s.op === 'pick'))
  const natural = !custom && cfg.draw
  const drawable = natural && mine && playing && !!(stock || cfg.recycle)
  const rows =
    (b?.groups?.length ? b.groups : null)?.map((g) => [players[g.owner].name, g.cards]) ||
    b?.reveal?.map((g) => [g.name + ' · ' + g.kind, g.cards]) ||
    []
  return {
    r,
    cfg,
    finished,
    self,
    mine,
    playing,
    choosing,
    custom,
    playable,
    cards,
    ops,
    reason,
    slotted,
    slots: slotted ? pile.length : 0,
    drawOp,
    drawable,
    stock:
      !finished &&
      !slotted &&
      !!(natural || (stock && ['pick', 'reveal', 'pileDraw'].some((op) => uses(cfg, op)))),
    // One card per player, gathered by the winner.
    trick: !slotted && (!!b?.blind || uses(cfg, 'trick')),
    covered: b?.count || 0,
    picking: mine && stage === 'color',
    rows,
    result: finished && r.result?.length > long ? r.result : '',
  }
}

export function playableCards(m) {
  const { r, self, cfg } = m
  if (!m.mine || !m.playing || m.custom) return null
  return new Set(
    self.hand
      .filter((c) => {
        if (single(cfg)) return !blocked(r, self, [c])
        const same = self.hand.filter((x) => x.value === c.value && x !== c)
        for (let k = 0; k <= same.length; k++)
          if (!blocked(r, self, [c, ...same.slice(0, k)])) return true
        return false
      })
      .map((c) => c.id),
  )
}

export function status(m) {
  const { r, cfg, ops, cards } = m
  if (m.finished) return { text: outcome(r), tone: 'win' }
  if (!m.mine)
    return {
      text: cfg.turns
        ? r.players[r.me].place && r.turn === r.me
          ? 'Tu as terminé'
          : 'Au tour de ' + r.players[r.turn].name
        : 'Tu as terminé',
      tone: '',
    }
  const prompts = {
    bid: cfg.trumpRanks ? 'Choisis un atout' : 'Choisis ton enchère',
    call: 'Appelle une carte',
    discard: 'Écarte ' + r.discard + ' cartes',
    color: cfg.colors ? 'Choisis une couleur' : 'Choisis la famille',
  }
  if (prompts[r.stage]) return { text: prompts[r.stage], tone: 'yes' }
  if (m.reason && !m.custom) return { text: m.reason, tone: 'no' }
  if (ops.some((o) => o.slots))
    return {
      text: !cards.length
        ? 'Choisis une carte'
        : ops.some((o) => o.slots && o.allowed)
          ? 'Touche une pile'
          : 'Choisis une autre carte',
      tone: 'yes',
    }
  if (!cfg.turns) return { text: 'Jeu libre', tone: 'yes' }
  const hint =
    m.playable && cards.length === 1
      ? rulesOf(cards[0], cfg)
          .filter((v) => (v.any || v.when.length === 1) && (!v.phase || v.phase === r.board?.step))
          .map((v) => v.name)
          .join(' · ')
      : ''
  return { text: hint && hint.length <= 32 ? hint : 'À toi de jouer', tone: 'yes' }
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
          .filter((_, j) => j !== me && players[me].team === players[j].team)
          .map((p) => p.name)
          .join(', '),
    )
  else if (uses(cfg, 'round')) info.push(b.round + ' / ' + cfg.limit)
  else if (uses(cfg, 'bank')) info.push(r.pile.length + ' en jeu · Objectif ' + cfg.limit)
  return info.join(' · ')
}
export function details(m) {
  const { r, cfg, finished } = m,
    { players, me, taker } = r
  return [
    !finished && esc(boardInfo(r)),
    cfg.trumpRanks && !finished
      ? 'Avec ' + esc(players.find((p, j) => j !== me && p.team === players[me].team)?.name)
      : '',
    r.bid >= 0 && taker !== null ? esc(players[taker].name) + ' · ' + esc(cfg.auction[r.bid].name) : '',
    r.call ? 'Appel ' + esc(r.call.value + r.call.symbol) : '',
    r.color
      ? cfg.colors
        ? `<span class="active-tone" style="--tone:${paintAt(cfg, Math.max(0, items(cfg.suits).indexOf(r.color)))}">Couleur · ${esc(r.color)}</span>`
        : 'Famille ' + esc(r.color)
      : '',
    r.direction === -1 && !finished ? 'Sens inversé' : '',
    m.result ? '' : esc(r.result || ''),
  ]
    .filter(Boolean)
    .join(' · ')
}

export function buttons(m, selected) {
  const { r, cfg, ops, mine, custom, playing, choosing, finished, playable } = m
  const { players, me, pile, stock, pot, discard } = r
  if (finished)
    return players[me].host
      ? btn('start', 'Rejouer', 'main')
      : '<p class="wait">En attente de l’hôte.</p>'
  const valid = choosing ? selected.length === discard : m.cards.length && !m.reason
  const out = []
  if (mine && r.stage === 'bid') {
    cfg.auction.forEach((a, i) => {
      if (i > r.bid)
        out.push(btn('bid-' + i, esc(a.name) + (cfg.trumpRanks ? '' : ' ×' + a.factor), 'main'))
    })
    out.push(btn('decline', 'Passer'))
  }
  if (mine && r.stage === 'call')
    r.calls.forEach((c, i) => out.push(btn('call-' + i, esc(c.value + c.symbol), 'main')))
  ops
    .filter((o) => !o.slots)
    .forEach((o, j) =>
      out.push(
        btn('move-' + o.id + '-' + o.slot, esc(o.text), j ? '' : 'main', o.allowed ? '' : 'disabled'),
      ),
    )
  if (!custom && playing) {
    if (cfg.tokens)
      out.push(
        btn('bet', 'Miser', '', !players[me].tokens || players[me].place ? 'disabled' : ''),
        btn('collect', 'Encaisser', '', !pot || players[me].place ? 'disabled' : ''),
      )
    if (cfg.draw) out.push(btn('draw', 'Piocher', '', mine && (stock || cfg.recycle) ? '' : 'disabled'))
    if (cfg.turns && cfg.pass !== 'none')
      out.push(btn('pass', 'Passer', '', mine && (cfg.pass === 'turn' || pile.length) ? '' : 'disabled'))
    if (cfg.collect && pile.length) out.push(btn('trick', 'Ramasser le pli'))
  }
  if ((!custom && playing) || (choosing && mine))
    out.push(
      btn(
        choosing ? 'discard' : 'play',
        choosing
          ? 'Écarter ' + selected.length + '/' + discard
          : 'Jouer' + (selected.length > 1 ? ' ' + selected.length : ''),
        'main',
        playable && valid ? '' : 'disabled',
      ),
    )
  return out.join('')
}
export function sorting(m, mode) {
  if (m.finished || m.self.hand.length < 2) return ''
  return [
    ['rank', 'valeur', 'arrow-down-1-0'],
    ['suit', m.cfg.colors ? 'couleur' : 'famille', 'shapes'],
  ]
    .map(([key, title, name]) =>
      btn(
        'sort-' + key,
        glyph(name),
        'square',
        `aria-pressed="${mode === key}" aria-label="Trier par ${title}" title="Trier par ${title}"`,
      ),
    )
    .join('')
}

// Everything lying on the felt that is not a visible card.
export function felt(m, shown) {
  const { r, cfg } = m,
    b = r.board
  if (m.finished && !shown) return ''
  const out = []
  if (m.covered)
    out.push(
      `<div class="covered" role="img" aria-label="${m.covered} carte${m.covered > 1 ? 's cachées' : ' cachée'}">${'<i></i>'.repeat(Math.min(6, m.covered))}<b>${m.covered}</b></div>`,
    )
  else if (!r.pile.length && !m.finished) {
    const text = b?.suit
      ? 'Annonce ' + b.suit
      : b?.blind
        ? 'Paquets prêts'
        : r.stage === 'bid'
          ? 'Enchères'
          : r.stage === 'play' && !b
            ? 'À poser ici'
            : current(r)?.name || ''
    if (text) out.push('<span class="vacant">' + esc(text) + '</span>')
  }
  if (cfg.tokens || r.pot) out.push('<span class="pot">Pot · ' + r.pot + '</span>')
  if (!m.slotted && !m.trick && !m.covered && r.pile.length > shown)
    out.push('<span class="heap-count">' + r.pile.length + ' cartes</span>')
  return out.join('')
}
export function tray(m) {
  if (!m.rows.length && !m.result) return ''
  return (
    (m.result ? '<p>' + esc(m.result) + '</p>' : '') +
    m.rows
      .map(
        ([who, cards]) =>
          '<div class="group"><strong>' +
          esc(who) +
          '</strong><span>' +
          cards.map((c) => mini(c, m.cfg)).join('') +
          '</span></div>',
      )
      .join('')
  )
}
export function mates(m) {
  const list = m.r.players.filter((p) => p.shared)
  if (!list.length || m.finished) return ''
  return (
    '<summary>Équipe</summary>' +
    list
      .map(
        (p) =>
          `<section class="mate-hand"><h4>${esc(p.name)} · ${p.shared.length}</h4><div>${p.shared.map((c) => mini(c, m.cfg)).join('')}</div></section>`,
      )
      .join('')
  )
}

// Slices sit where the joker prints its colours, so the wheel reads as the card opening up.
export function wheel(cfg) {
  const names = items(cfg.suits),
    part = 360 / names.length
  const at = (deg, r) => {
    const a = ((deg - 90) * Math.PI) / 180
    return [Math.cos(a) * r, Math.sin(a) * r].map((v) => v.toFixed(2))
  }
  const slices = names.map((s, i) => {
    const mid = i * part,
      [x, y] = at(mid, 64),
      [ox, oy] = at(mid, 7)
    const red = s === '♥' || s === '♦'
    const fill = cfg.colors ? paintAt(cfg, i) : i % 2 ? '#ffe9a3' : '#fffbee'
    const tone = cfg.colors ? ink(fill) : red ? '#d9322d' : '#161420'
    const length = [...s].length
    const size = length < 3 ? 40 : Math.min(17, 78 / length, names.length > 5 ? 11 : 17)
    const shape =
      names.length === 1
        ? '<circle r="100"'
        : `<path d="M0 0L${at(mid - part / 2, 100).join(' ')}A100 100 0 ${part > 180 ? 1 : 0} 1 ${at(mid + part / 2, 100).join(' ')}Z"`
    return `<g role="button" tabindex="0" class="color-pick" data-action="color-${i}" aria-label="Choisir ${esc(s)}" style="--ox:${ox}px;--oy:${oy}px">${shape} fill="${fill}"/><text x="${x}" y="${y}" font-size="${size}" fill="${tone}">${esc(s)}</text></g>`
  })
  return `<svg viewBox="-112 -112 224 224"><circle class="drop" cy="7" r="102"/>${slices.join('')}<g class="hub"><circle r="24"/><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24"><use href="/icons.svg#${cfg.colors ? 'palette' : 'shapes'}"/></svg></g></svg>`
}
