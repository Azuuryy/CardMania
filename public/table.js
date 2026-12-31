import { required, sharedHand, format } from './teams.js'
import { current, inputOf, normal } from './library.js'
import { canBot, deckSize, reserveSize, single, tests, actions, events } from './rules.js'
import { deal, act, botMove, callOptions } from './engine.js'
import { esc } from './html.js'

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
    .map(
      (a) =>
        (cfg?.colors ? actions[a.op][0].replace('famille', 'couleur') : actions[a.op][0]) +
        (a.value !== undefined ? ' ' + a.value : ''),
    )
    .join(' puis ')
  return esc([events[r.on], when, then].filter(Boolean).join(' → '))
}
export function ruleBook(cfg) {
  return (
    `<p>${esc(cfg.notes)}</p>${required(cfg) ? '<p>' + format(cfg) + ' · ' + (cfg.shareHands ? 'Mains visibles entre coéquipiers' : 'Mains privées') + '</p>' : ''}<p>${esc(cfg.ranks)} · ${esc(cfg.suits)}</p><p>${cfg.tokens} jetons par joueur · ${cfg.turns ? 'Tour par tour' : 'Jeu libre'}</p>` +
    cfg.rules
      .filter((r) => !r.off)
      .map((r) => '<strong>' + esc(r.name) + '</strong><p>' + summary(r, cfg) + '</p>')
      .join('')
  )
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
    view: () => ({
      ...r,
      me: 0,
      hand: r.board?.blind ? [] : players[0].hand,
      stock: r.stock.length,
      calls: callOptions(cfg, players[0].hand),
      players: players.map((p) => ({
        ...p,
        shared: sharedHand(r, players[0], p),
        count: p.hand.length,
      })),
    }),
  }
}
