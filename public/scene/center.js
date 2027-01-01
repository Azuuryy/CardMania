// Reads a game state and says what the table must show. The rules stay in the engine.
import {
  items,
  blocked,
  single,
  canInterrupt,
  canPass,
  canDraw,
  canPay,
  mayReport,
  legalPlay,
  stranded,
} from '../rules.js'
import { current, inputOf, normal, uses } from '../library.js'
import { commands, total } from '../formats.js'
import { paintAt, ink } from '../policy.js'
import { avatar, icon } from '../art.js'
import { glyph, sprite } from '../desk.js'
import { esc, btn } from '../html.js'
import { label, required } from '../teams.js'
import { camp, objective, standings, unit } from '../score.js'
import { mini, rulesOf } from './faces.js'

const join = (r, seats) => seats.map((i) => r.players[i].name).join(' et ')
export function outcome(r) {
  const { account, champs, players, cfg } = r
  if (r.final)
    return (required(cfg) ? label(players[r.final[0]].team) : join(r, r.final)) + ' gagne la partie !'
  if (account?.seats)
    return 'Contrat ' + (account.made ? 'réussi' : 'chuté') + ' · ' + join(r, account.seats)
  const team = required(cfg) && champs?.length ? players[champs[0]].team : null
  if (team != null && champs.every((i) => players[i].team === team))
    return label(team) + ' remporte la manche !'
  return r.winner
    ? r.winner + (r.winner.includes(' et ') ? ' remportent' : ' remporte') + ' la manche !'
    : 'Manche terminée'
}

export function read(r, selected) {
  const { cfg, hand, players, me, turn, stage, phase, board: b, pile, stock } = r
  const finished = phase === 'finished',
    self = { ...players[me], hand }
  const mine = me >= 0 && !finished && (!cfg.turns || turn === me) && !self.place
  const playing = stage === 'play',
    choosing = stage === 'discard',
    custom = !normal(r)
  const selectable = choosing || !custom || current(r).moves.some((m) => inputOf(m))
  const cuts =
    !mine && playing && !custom && r.cfg.interrupt && r.cfg.interrupt !== 'off'
      ? new Set(hand.filter((c) => canInterrupt(r, me, c) && !blocked(r, self, [c])).map((c) => c.id))
      : null
  const cutting = !!cuts?.size
  const playable = cutting || (mine && selectable && (playing || choosing))
  const cards = hand.filter((c) => selected.includes(c.id))
  const ops = finished || me < 0 ? [] : commands(r, me, hand, cards)
  const reason =
    cutting && cards.length && (cards.length !== 1 || !cuts.has(cards[0].id))
      ? 'Choisis une seule carte pour couper'
      : !finished && playing && cards.length
        ? blocked(r, self, cards) || ''
        : ''
  const slotted = !finished && !!current(r)?.moves.some((m) => ['slot', 'adjacent'].includes(inputOf(m)))
  const drawOp = ops.find((o) => !o.slots && o.move.steps.some((s) => s.op === 'pick'))
  const natural = !custom && cfg.draw
  const drawable = mine && playing && !custom && (r.debt ? canPay(r, self) : natural && canDraw(r, self))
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
    cuts,
    cutting,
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
      !!(natural || r.debt || (stock && ['pick', 'reveal', 'pileDraw'].some((op) => uses(cfg, op)))),
    // One card per player, gathered by the winner.
    trick: !slotted && (!!b?.blind || uses(cfg, 'trick')),
    covered: b?.count || 0,
    picking: mine && stage === 'color',
    rows,
  }
}

export function playableCards(m) {
  const { r, self, cfg } = m
  if (m.cuts) return m.cuts
  if (!m.mine || !m.playing || m.custom) return null
  return new Set(
    self.hand
      .filter((c) => {
        if (cfg.drawPolicy || r.pickState || r.debt) return !!legalPlay(r, self, c)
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
  if (r.me < 0)
    return {
      text: cfg.turns ? 'Au tour de ' + r.players[r.turn].name : 'Jeu libre',
      tone: '',
    }
  if (r.debt) {
    const prompt = r.debt.dispute
      ? 'À toi de décider · +'
      : canPay(r, m.self)
        ? legalPlay(r, m.self)
          ? 'Réponds ou pioche '
          : 'Pioche '
        : 'Réponse obligatoire · +'
    return { text: (m.mine ? prompt : r.players[r.turn].name + ' · +') + r.debt.total, tone: 'yes' }
  }
  if (m.cutting) return { text: 'Tu peux couper', tone: 'yes' }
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
  if (r.pickState && !r.pickState.paid && r.cfg.drawPolicy?.after === 'last')
    return { text: 'Joue la carte piochée ou termine', tone: 'yes' }
  if (!m.custom && m.playing && stranded(r, m.self)) return { text: 'Aucune pose possible', tone: 'no' }
  if (r.matchOnly) return { text: r.pile.at(-1).value + ' obligatoire', tone: 'yes' }
  if (ops.some((o) => o.slots))
    return {
      text: !cards.length
        ? 'Choisis une carte'
        : ops.some((o) => o.slots && o.allowed)
          ? 'Touche une pile'
          : 'Choisis une autre carte',
      tone: 'yes',
    }
  if (!cfg.turns) return { text: 'Jeu libre', tone: 'yes', usual: true }
  const hint =
    m.playable && cards.length === 1
      ? rulesOf(cards[0], cfg)
          .filter((v) => (v.any || v.when.length === 1) && (!v.phase || v.phase === r.board?.step))
          .map((v) => v.name)
          .join(' · ')
      : ''
  return hint && hint.length <= 32
    ? { text: hint, tone: 'yes' }
    : { text: 'À toi de jouer', tone: 'yes', usual: true }
}

function boardInfo(r) {
  const { cfg, board: b, me, hand, players } = r
  if (!b) return ''
  const info = [current(r)?.name].filter(Boolean)
  if (b.message) info.push(b.message)
  else if (me >= 0 && b.left) info.push('Réserve · ' + b.left[me])
  else if (b.suit) info.push('Famille ' + b.suit + ' · ' + b.count + ' en jeu')
  else if (me >= 0 && uses(cfg, 'compareTotal'))
    info.push('Main · ' + total(hand, cfg.limit) + ' / ' + cfg.limit)
  else if (uses(cfg, 'open')) info.push((b.folded.includes(me) ? 'Couché · ' : '') + 'Pot ' + r.pot)
  else if (me >= 0 && uses(cfg, 'allies'))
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
// What the opponents just said, as plain text.
export const notice = (r, n) =>
  r.players[n.seat].name + ' · ' + (n.said ? r.cfg.announcement.label : 'annonce oubliée')
export function news(m) {
  const { r, finished } = m,
    latest = r.notices?.at(-1)
  return finished ? '' : [latest && notice(r, latest), r.verdict].filter(Boolean).join(' · ')
}
// Lasting facts of the round, written on the felt.
export function details(m) {
  const { r, cfg } = m,
    { players, me, taker } = r
  // Once it is over, the score sheet says it all.
  if (m.finished) return ''
  const offer = r.bid >= 0 && taker !== null && cfg.auction[r.bid]
  const who = offer && (taker === me ? 'toi' : esc(players[taker].name))
  return [
    offer &&
      `<b class="contract">${cfg.trumpRanks ? 'Atout ' + esc(offer.name) : esc(offer.name) + ' ×' + offer.factor}</b> ${r.stage === 'bid' ? 'proposé ' : ''}par ${who}`,
    esc(boardInfo(r)),
    r.matchOnly && !m.mine ? 'Valeur imposée · ' + esc(r.pile.at(-1).value) : '',
    r.call ? 'Appel ' + esc(r.call.value + r.call.symbol) : '',
    r.color
      ? cfg.colors
        ? `<span class="active-tone" style="--tone:${paintAt(cfg, Math.max(0, items(cfg.suits).indexOf(r.color)))}">Couleur · ${esc(r.color)}</span>`
        : 'Famille ' + esc(r.color)
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

// Preparing an announcement is local. It can precede selection, including a direct drag.
export function calls(m) {
  const { r, cfg, self, cutting, playing, playable, finished } = m
  const a = cfg.announcement
  if (r.me < 0 || !a || finished || self.place) return ''
  const needed = self.hand.length - a.count
  const canArm =
    playing && playable && needed > 0 && (cutting ? needed === 1 : legalPlay(r, self, undefined, needed))
  const arm = canArm
    ? btn(
        'arm',
        glyph('megaphone') + '<span>' + esc(a.label) + '</span>',
        'arm-call',
        `aria-pressed="${!!r.armed}" title="${r.armed ? 'Annuler la préparation' : 'Préparer l’annonce avant la pose'}"`,
      )
    : ''
  const targets = (r.notices || []).filter((n) => mayReport(r, r.me, n))
  const flag = glyph('flag')
  const reports = targets.length
    ? targets
        .map((n) => {
          const name = esc(r.players[n.seat].name)
          return btn(
            (n.said ? 'challenge-' : 'report-') + n.id,
            flag + '<span>Contester<small>' + name + '</small></span>',
            'report-call',
            `title="Contester l’annonce de ${name}"`,
          )
        })
        .join('')
    : btn('no-report', flag + 'Contester', 'report-call', 'disabled title="Aucune annonce à contester"')
  return arm + '<div class="reports">' + reports + '</div>'
}

export function buttons(m, selected) {
  const { r, cfg, ops, mine, custom, playing, choosing, finished, playable } = m
  const { players, me, pile, pot, discard } = r
  if (me < 0)
    return (
      '<p class="wait">' + (finished ? 'Spectateur · En attente du salon' : 'Mode spectateur') + '</p>'
    )
  if (finished)
    return (
      (players[me].host
        ? btn('start', icon('play') + (r.final ? 'Nouvelle partie' : 'Manche suivante'), 'main')
        : '<p class="wait">' +
          esc(players.find((p) => p.host)?.name ?? 'L’hôte') +
          ' lance la suite</p>') +
      (r.code
        ? btn(
            'back',
            'Retour au salon',
            '',
            'title="Ramener tout le monde au salon et remettre les scores à zéro"',
          )
        : '')
    )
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
    if (!r.debt && !r.pickState && cfg.tokens)
      out.push(
        btn('bet', 'Miser', '', !players[me].tokens || players[me].place ? 'disabled' : ''),
        btn('collect', 'Encaisser', '', !pot || players[me].place ? 'disabled' : ''),
      )
    if (r.debt) {
      if (mine && r.debt.dispute) out.push(btn('dispute-' + r.debt.id, 'Contester +' + r.debt.value))
      if (mine)
        out.push(
          btn(
            'pay-' + r.debt.id,
            glyph('layers-plus') + 'Piocher ' + r.debt.total,
            'draw-action',
            m.drawable ? '' : 'disabled',
          ),
        )
    } else {
      if (cfg.draw && (!r.pickState || m.drawable))
        out.push(
          btn('draw', glyph('layers-plus') + 'Piocher', 'draw-action', m.drawable ? '' : 'disabled'),
        )
      if (mine && (r.pickState || stranded(r, m.self))) out.push(btn('finish', 'Terminer mon tour'))
    }
    if (!r.debt && !r.pickState && cfg.turns && cfg.pass !== 'none')
      out.push(
        btn(
          'pass',
          cfg.pass === 'hand' ? 'Se coucher' : cfg.pass === 'forfeit' ? 'Forfait' : 'Passer',
          '',
          mine && canPass(r) ? '' : 'disabled',
        ),
      )
    if (!r.debt && !r.pickState && cfg.collect && pile.length) out.push(btn('trick', 'Ramasser le pli'))
  }
  if ((!custom && playing) || (choosing && mine))
    out.push(
      btn(
        choosing ? 'discard' : 'play',
        choosing
          ? 'Écarter ' + selected.length + '/' + discard
          : m.cutting
            ? 'Couper'
            : icon('play') + 'Jouer' + (selected.length > 1 ? ' ' + selected.length : ''),
        choosing || m.cutting ? 'main' : 'main play-action',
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
  if (m.finished) return ''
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
  if (r.debt && !m.finished)
    out.push('<span class="draw-total" role="status">+' + r.debt.total + '</span>')
  if (cfg.tokens || r.pot) out.push('<span class="pot">Pot · ' + r.pot + '</span>')
  if (!m.slotted && !m.trick && !m.covered && r.pile.length > shown)
    out.push('<span class="heap-count">' + r.pile.length + ' cartes</span>')
  return out.join('')
}
const groups = (m) =>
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
export const tray = (m) => (m.finished ? '' : groups(m))

// Some games count half points.
const decimal = (n) => String(Math.round(n * 10) / 10).replace('.', ',')
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + decimal(Math.abs(n))
// How the score of the round was reached, in the words of the game.
function count(r) {
  const { account, cfg, taker } = r
  const deal = account && cfg.auction[r.bid]
  if (account?.seats) {
    const { points, goal, keys, stake } = account
    const sum = cfg.baseScore + ' de base ' + '+ ' + decimal(Math.abs(points - goal)) + ' d’écart'
    return [
      `<b class="contract">${esc(deal.name)} ×${deal.factor}</b> ${decimal(points)} points sur ${goal} à faire, avec ${keys} ${keys > 1 ? 'cartes clés' : 'carte clé'}`,
      `(${sum}) × ${deal.factor} = <b>${decimal(stake)} par adversaire</b>`,
    ]
  }
  if (account?.totals && deal)
    return [
      `<b class="contract">${cfg.trumpRanks ? 'Atout ' : ''}${esc(deal.name)}</b> ${esc(r.players[taker].name)} · contrat ${account.made ? 'réussi' : 'chuté'}`,
      esc(account.totals.map((n, t) => label(t) + ' ' + decimal(n)).join(' · ')) +
        (account.made ? '' : ' · tous les points vont en face'),
    ]
  return r.result ? [esc(r.result)] : []
}
export function sheet(m) {
  if (!m.finished) return ''
  const { r, cfg } = m,
    rows = standings(r),
    lines = count(r),
    name = unit(cfg),
    goal = objective(cfg),
    n = r.round || 1
  const stage = r.final
    ? `Partie terminée en ${n} manche${n > 1 ? 's' : ''} · objectif ${goal}`
    : `Manche ${n}${goal ? ' · Partie en ' + goal : ''}`
  const ahead = rows.some((row) => row.total < rows[0].total)
  const line = ({ title, seats, gain, total, team }) => {
    const side = team == null ? camp(r, seats[0]) : join(r, seats)
    const won = seats.some((i) => r.champs?.includes(i))
    return `<tr class="${seats.includes(r.me) ? 'mine' : ''}" data-group="${team ?? ''}"><th scope="row"><div><span class="faces">${seats.map((i) => avatar(r.players[i].avatar)).join('')}</span><span class="who"><strong>${esc(title)}</strong>${side ? '<small>' + esc(side) + '</small>' : ''}</span>${won ? '<span class="won" role="img" aria-label="Gagne la manche">' + glyph('star') + '</span>' : ''}</div></th><td class="${gain > 0 ? 'plus' : gain < 0 ? 'minus' : ''}">${signed(gain)}</td><td>${ahead && total === rows[0].total ? '<span class="first" role="img" aria-label="En tête">' + glyph('crown') + '</span>' : ''}${total < 0 ? signed(total) : decimal(total)}</td></tr>`
  }
  return `<div>${r.final ? '<span class="cup">' + glyph('trophy') + '</span>' : ''}<p class="round">${stage}</p><h3>${esc(outcome(r))}</h3>${lines.length ? '<div class="count">' + lines.map((t) => '<p>' + t + '</p>').join('') + '</div>' : ''}
    <table><thead><tr><th scope="col">${name}</th><th scope="col">Manche</th><th scope="col">Total</th></tr></thead><tbody>${rows.map(line).join('')}</tbody></table>${m.rows.length ? '<div class="shown">' + groups(m) + '</div>' : ''}</div>`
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
  return `<svg viewBox="-112 -112 224 224"><circle class="drop" cy="7" r="102"/>${slices.join('')}<g class="hub"><circle r="24"/><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24"><use href="${sprite}#${cfg.colors ? 'palette' : 'shapes'}"/></svg></g></svg>`
}
