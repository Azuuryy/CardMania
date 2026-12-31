import test from 'node:test'
import assert from 'node:assert/strict'
import { settings, deal, act, deck, botMove } from '../game.js'
import { allowed } from '../public/games.js'

function game(key, n, params) {
  const r = {
    cfg: settings(key, params),
    players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })),
  }
  deal(r)
  return r
}
test('Président : contrôle du tour, propriété des cartes, passe et relance', () => {
  const r = game('president', 3),
    [a, b, c] = r.players
  assert.throws(() => act(r, b, { action: 'pass' }))
  assert.throws(() => act(r, a, { action: 'play', ids: [b.hand[0].id] }))
  assert.throws(() => act(r, a, { action: 'play', ids: [a.hand[0].id, a.hand[0].id] }))
  act(r, a, { action: 'play', ids: [a.hand[0].id] })
  act(r, b, { action: 'pass' })
  act(r, c, { action: 'pass' })
  assert.equal(r.turn, 0)
  assert.deepEqual(r.pile, [])
  assert.deepEqual(r.skips, [])
})
test('Variantes de même valeur et de groupes', () => {
  const cfg = settings('president'),
    cards = [{ rank: 1 }, { rank: 1 }]
  assert.ok(!allowed(cfg, cards, cards))
  assert.ok(allowed({ ...cfg, equal: true }, cards, cards))
  assert.ok(!allowed({ ...cfg, groups: false }, [], cards))
  assert.ok(!allowed(cfg, cards, [{ rank: 3 }]))
})
test('les robots terminent le Président', () => {
  const r = game('president', 6)
  for (let i = 0; i < 400 && r.phase === 'playing'; i++) botMove(r)
  assert.equal(r.phase, 'finished')
  assert.ok(r.winner)
})
test('Prisme : variante par couleur et recyclage de la défausse', () => {
  const r = game('prisme', 2, { ranks: '1 2 3', suits: 'X', hand: 1, match: 'suit' })
  assert.ok(!allowed(r.cfg, [{ rank: 1, suit: 1 }], [{ rank: 1, suit: 2 }]))
  act(r, r.players[0], { action: 'draw' })
  assert.equal(r.phase, 'finished')
  const s = game('prisme', 2, { ranks: '1 2 3 4 5', suits: 'X', hand: 2 })
  const id = s.pile[0].id
  act(s, s.players[0], { action: 'play', ids: [s.players[0].hand[0].id] })
  act(s, s.players[1], { action: 'draw' })
  assert.ok(s.players[1].hand.some((c) => c.id === id))
})
test('Tarot : distribution, chien, écart, pli', () => {
  for (const n of [3, 4, 5]) {
    const r = game('tarot', n)
    assert.equal(deck(r.cfg).length, 78)
    const size = n === 5 ? 3 : 6
    assert.equal(r.stock.length, size)
    assert.ok(r.players.every((p) => p.hand.length === (78 - size) / n))
    const p = r.players[1]
    act(r, p, { action: 'dog' })
    assert.throws(() => act(r, p, { action: 'discard', ids: [] }))
    act(r, p, { action: 'discard', ids: p.hand.slice(0, size).map((c) => c.id) })
    for (const q of r.players) act(r, q, { action: 'play', ids: [q.hand[0].id] })
    assert.throws(() => act(r, r.players[0], { action: 'play', ids: [r.players[0].hand[0].id] }))
    act(r, p, { action: 'trick' })
    assert.equal(r.turn, 1)
    assert.equal(p.tricks, 1)
  }
})
test('table libre : conservation des jetons et paquet personnalisé', () => {
  const r = game('libre', 2, { ranks: 'Lune Feu', suits: 'X Y', hand: 1, tokens: 24 })
  assert.equal(r.stock.length, 2)
  const [a, b] = r.players
  for (const amount of [-1, 0, 25, 0.5]) assert.throws(() => act(r, a, { action: 'bet', amount }))
  act(r, a, { action: 'bet', amount: 13 })
  act(r, b, { action: 'collect' })
  assert.equal(a.tokens + b.tokens + r.pot, 48)
  assert.equal(b.tokens, 37)
  assert.throws(() => game('libre', 2, { ranks: 'A B', hand: 20 }))
  assert.throws(() => settings('libre', { ranks: 'A A' }))
})

test('Prisme : effets choisis par valeur, résolution serveur et validation', () => {
  for (const effect of ['skip', 'reverse', 'draw']) {
    const r = game('prisme', 4, { suits: 'X', hand: 2, skip: '', reverse: '', draw: '' })
    const [a, b] = r.players
    r.cfg = settings('prisme', { ...r.cfg, [effect]: a.hand[0].value })
    act(r, a, { action: 'play', ids: [a.hand[0].id] })
    assert.equal(r.turn, { skip: 2, reverse: 3, draw: 1 }[effect])
    assert.equal(b.hand.length, effect === 'draw' ? 4 : 2)
  }
  assert.throws(() => settings('prisme', { skip: '1', reverse: '1' }))
})
