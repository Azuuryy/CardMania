import { required, sharedHand, format } from './teams.js'
import { current, inputOf, normal } from './library.js'
import {
  passes,
  interrupts,
  cutMatches,
  canBot,
  deckSize,
  reserveSize,
  single,
  tests,
  actions,
  events,
} from './rules.js'
import { deal, act, botMove, callOptions, inspectionView, sideCards } from './engine.js'
import { settle, renew, objective } from './score.js'
import { esc } from './html.js'
import { stackText, peekLabel } from './rulemap.js'

export const styles = { club: 'Club', walnut: 'Noyer', ember: 'Braise', pop: 'Pop', orbit: 'Orbite' }
export function summary(r, cfg) {
  const when = r.when
    .map((c) => {
      const value =
        c.test === 'card' ? cfg?.actionCards?.find((a) => a.id === c.value)?.name || 'retirée' : c.value
      const title =
        cfg?.colors && c.test === 'matchRank'
          ? 'Même numéro ou action'
          : cfg?.colors
            ? tests[c.test][0].replace('famille', 'couleur').replace('Famille', 'Couleur')
            : tests[c.test][0]
      return (c.not ? 'Non · ' : '') + title + (value !== undefined ? ' ' + value : '')
    })
    .join(r.any ? ' ou ' : ' et ')
  const then = r.then
    .map((a) =>
      a.op === 'stackDraw' && cfg
        ? stackText(a, cfg)
        : a.op === 'peek'
          ? peekLabel(a)
          : (cfg?.colors ? actions[a.op][0].replace('famille', 'couleur') : actions[a.op][0]) +
            (a.value !== undefined ? ' ' + a.value : ''),
    )
    .join(' puis ')
  return esc([events[r.on], when, then].filter(Boolean).join(' → '))
}
export function ruleBook(cfg) {
  return (
    `<p>${esc(cfg.notes)}</p>${required(cfg) ? '<p>' + format(cfg) + ' · ' + (cfg.shareHands ? 'Mains visibles entre coéquipiers' : 'Mains privées') + '</p>' : ''}<p>${esc(cfg.ranks)} · ${esc(cfg.suits)}</p><p>${cfg.tokens} jetons par joueur · ${cfg.turns ? 'Tour par tour' : 'Jeu libre'}</p>` +
    (cfg.winAt
      ? '<p>Premier à ' +
        objective(cfg) +
        ', compté à la fin de chaque manche. Une égalité se rejoue.</p>'
      : '') +
    (cfg.turns && cfg.pass !== 'none' ? '<p>' + esc(passes[cfg.pass]) + '</p>' : '') +
    (cfg.interrupt && cfg.interrupt !== 'off'
      ? '<p>Coupe hors tour · ' +
        esc(cutMatches[cfg.cutMatch ?? 'face']) +
        ' · ' +
        esc(interrupts[cfg.interrupt]) +
        (cfg.selfCut ? ' · Tu peux aussi couper sur ta propre carte.' : '') +
        '</p>'
      : '') +
    (cfg.drawPolicy
      ? '<p>Pioche · ' +
        {
          end: 'fin du tour',
          last: 'seule la carte piochée peut être jouée',
          any: 'toute pose légale reste possible',
          until: 'jusqu’à une pose possible',
        }[cfg.drawPolicy.after] +
        (cfg.drawPolicy.when === 'blocked' ? ' · seulement sans pose possible' : '') +
        ' · ' +
        (cfg.drawPolicy.limit || 'sans limite') +
        '</p>'
      : '') +
    (cfg.announcement
      ? '<p>Avant de poser, prépare « ' +
        esc(cfg.announcement.label) +
        ' ». L’annonce part si la pose te laisse exactement ' +
        cfg.announcement.count +
        ' carte(s). Oubli signalé · +' +
        cfg.announcement.penalty +
        ' avant ' +
        (cfg.announcement.seconds ? cfg.announcement.seconds + ' s' : 'le prochain coup') +
        '.</p>'
      : '') +
    cfg.rules
      .filter((r) => !r.off)
      .map((r) => '<strong>' + esc(r.name) + '</strong><p>' + summary(r, cfg) + '</p>')
      .join('')
  )
}
export function toggleCard(room, selected, id) {
  if (room.cfg.turns && room.me !== room.turn && room.cfg.interrupt && room.cfg.interrupt !== 'off')
    return selected.includes(id) ? [] : [id]
  if (selected.includes(id)) return selected.filter((v) => v !== id)
  const inputs = current(room)?.moves.map(inputOf).filter(Boolean) || []
  return ((!normal(room) && inputs.every((t) => ['one', 'slot', 'adjacent'].includes(t))) ||
    single(room.cfg)) &&
    room.stage !== 'discard'
    ? [id]
    : [...selected, id]
}

// Practice links use the example deck only. Play both moves through the regular engine.
export function disputeExample(r, hasColor) {
  const deck = [...r.stock, ...r.pile, ...r.players.flatMap((p) => p.hand)]
  const take = (test) => {
    const index = deck.findIndex(test)
    if (index < 0) throw new Error('Exemple de contestation indisponible.')
    return deck.splice(index, 1)[0]
  }
  const number = (suit) => take((c) => !c.actionId && c.suit === suit)
  const wave = take((c) => c.actionId === 'wave')
  r.pile = [number(0)]
  const actor = r.players.at(-1)
  actor.hand = [wave, number(hasColor ? 0 : 1), number(1), number(2), number(3)]
  for (const p of r.players.slice(0, -1)) p.hand = deck.splice(0, r.cfg.hand)
  r.stock = deck
  r.turn = r.players.indexOf(actor)
  r.log.push('Exemple de contestation · couleur initiale ' + r.pile[0].symbol + '.')
  act(r, actor, { action: 'play', ids: [wave.id] })
  act(r, actor, { action: 'color', value: actor.hand.find((c) => c.suit === 1).symbol })
}

// A private in-memory table for trying a draft without opening a network room.
export function sandbox(cfg, key, fixture = false) {
  let count =
    required(cfg) || (fixture ? 4 : canBot(cfg) ? Math.min(cfg.max, Math.max(3, cfg.min)) : cfg.min)
  while (
    !required(cfg) &&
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
    renew(r)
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
        [0, 'Inversion'],
        [0, '7'],
        [1, 'Pioche double'],
        [4, 'Libre'],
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
    view: () => {
      settle(r)
      const { disputeProof, inspections, dog, setAside, lastTrick, ...visible } = r
      return {
        ...visible,
        inspection: inspectionView(r, 0),
        side: sideCards(r, 0),
        me: 0,
        hand: r.board?.blind ? [] : players[0].hand,
        stock: r.stock.length,
        recyclable: !!r.used.length,
        calls: callOptions(cfg, players[0].hand),
        players: players.map(({ hand, ...p }, i) => ({
          ...p,
          shared: sharedHand(r, players[0], players[i]),
          count: hand.length,
        })),
      }
    },
  }
}
