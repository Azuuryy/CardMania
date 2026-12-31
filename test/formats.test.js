import test from 'node:test'
import assert from 'node:assert/strict'
import { settings, deal, act, botMove } from '../game.js'
import { commands, evaluateFive, total } from '../public/formats.js'
import { blocked } from '../public/rules.js'

function game(key, n = 2) {
  const r = { cfg: settings(key), players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })) }
  deal(r)
  return r
}
function move(r, command, cards = [], slot = 0, i = r.turn) {
  act(r, r.players[i], { action: 'move', command, slot, ids: cards.map((c) => c.id) })
}
test('Les robots terminent les donnes de plis, de groupes et de mises', () => {
  for (const key of ['belote', 'bataille', 'rami', 'canasta', 'poker', 'blackjack', 'risque']) {
    const r = game(key, settings(key).max)
    for (let i = 0; i < 500 && r.phase === 'playing'; i++) botMove(r)
    assert.equal(r.phase, 'finished', key)
    // Emptying one's hand names the winner without any other sentence.
    assert.ok(r.winner || r.result, key)
    if (key === 'belote')
      assert.equal(
        r.players.reduce((n, p) => p.points + n, 0),
        162,
      )
    if (key === 'poker')
      assert.equal(
        r.players.reduce((n, p) => p.tokens + n, 0),
        500,
      )
  }
})
test('Atout par contrat et obligation de couper hors partenaire', () => {
  const r = game('belote', 4)
  act(r, r.players[0], { action: 'bid', value: 1 })
  const all = r.players.flatMap((p) => p.hand)
  const find = (symbol, value) => all.find((c) => c.symbol === symbol && c.value === value)
  assert.equal(find('♥', 'V').points, 20)
  assert.equal(find('♥', 'V').rank, 7)
  r.pile = [{ ...find('♠', '7'), owner: 0 }]
  const p = r.players[1],
    discard = find('♦', 'A')
  p.hand = [find('♥', '7'), discard]
  assert.ok(blocked(r, p, [discard]))
  r.pile[0].owner = 3
  assert.equal(blocked(r, p, [discard]), undefined)
})
test('La bataille départage les égalités, conserve les cartes et respecte la limite', () => {
  const r = game('bataille')
  r.cfg.limit = 1
  r.players[0].hand = [{ rank: 1 }, { rank: 0 }, { rank: 4 }]
  r.players[1].hand = [{ rank: 1 }, { rank: 5 }, { rank: 2 }]
  move(r, 'flip')
  assert.equal(r.winner, 'J0')
  assert.equal(r.players[0].hand.length, 6)
})
test('Paires retirées et tirage chez un autre joueur', () => {
  const r = game('pouilleux', 4)
  for (const p of r.players) assert.equal(new Set(p.hand.map((c) => c.value)).size, p.hand.length)
  if (r.phase === 'playing') {
    move(r, 'steal')
    assert.equal(r.players.flatMap((p) => [...p.hand, ...p.won]).length, 49)
  }
})
test('Le huit choisit la famille, Écho permet de rejouer', () => {
  for (const [key, value] of [
    ['huit', '8'],
    ['prisme', 'Écho'],
  ]) {
    const r = game(key)
    const p = r.players[0]
    const action = [...r.stock, ...r.pile, ...r.players.flatMap((q) => q.hand)].find(
      (c) => c.value === value,
    )
    p.hand[0] = { ...action, id: p.hand[0].id }
    r.pile[0].symbol = p.hand[0].symbol
    act(r, p, { action: 'play', ids: [p.hand[0].id] })
    assert.equal(r.turn, 0)
    assert.equal(r.stage, key === 'huit' ? 'color' : 'play')
  }
})
test('Poker fermé · classement, départage, partage et mises limitées', () => {
  const hand = (nums, same = false) =>
    nums.map((rank, i) => ({ rank, symbol: same ? 'A' : String(i % 4) }))
  const score = (ranks, flush) => evaluateFive(hand(ranks, flush)).score
  assert.ok(score([12, 0, 1, 2, 3]) < score([0, 1, 2, 3, 4]))
  assert.ok(score([12, 0, 1, 2, 3], true) > score([7, 7, 7, 7, 12]))
  assert.ok(score([2, 2, 4, 4, 9]) > score([2, 2, 4, 4, 8]))
  const r = game('poker')
  move(r, 'open')
  assert.throws(() => move(r, 'open'))
  assert.throws(() => act(r, r.players[1], { action: 'collect' }))
  move(r, 'call')
  assert.throws(() => move(r, 'swap', r.players[0].hand))
  move(r, 'swap')
  move(r, 'swap')
  for (const p of r.players) p.hand = hand([2, 3, 4, 5, 6])
  move(r, 'check')
  move(r, 'check')
  assert.equal(r.winner, 'J0 et J1')
  assert.deepEqual(
    r.players.map((p) => p.tokens),
    [100, 100],
  )
})
test('Blackjack · as flexibles et victoire naturelle', () => {
  const ace = { key: true, points: 11 },
    ten = { points: 10 }
  assert.equal(total([ace, ace, ten], 21), 12)
  const r = game('blackjack', 1)
  r.players[0].hand = [ace, ten]
  r.pile = [ten]
  r.hidden = [ten]
  move(r, 'stand')
  assert.equal(r.players[0].tokens, 115)
})
test('Menteur · une fausse annonce revient au menteur', () => {
  const r = game('menteur')
  const c = r.players[0].hand.find((x) => x.symbol !== r.board.suit)
  assert.throws(() => move(r, 'claim', [c], 0, 1))
  move(r, 'claim', [c])
  assert.equal(r.pile.length, 0)
  assert.equal(r.board.count, 1)
  assert.equal(JSON.stringify(r.board).includes('"id"'), false)
  move(r, 'accuse')
  assert.equal(r.turn, 1)
  assert.equal(r.players[0].hand.length, 26)
})
test('Échanges à quatre, vote, carré et contre', () => {
  const r = game('kems', 4),
    c = r.players[0].hand[0],
    x = r.pile[1]
  assert.throws(() => move(r, 'trade', [c], 5))
  move(r, 'trade', [c], 1)
  assert.deepEqual(r.pile[1], c)
  assert.ok(r.players[0].hand.some((card) => card.id === x.id))
  move(r, 'vote')
  assert.throws(() => move(r, 'vote'))
  for (let i = 1; i < 4; i++) move(r, 'vote', [], 0, i)
  assert.equal(r.board.votes.length, 0)
  r.players[2].hand.forEach((c) => (c.value = '4'))
  move(r, 'signal')
  assert.equal(r.winner, 'J0 et J2')
})
test('Course simultanée · piles adjacentes et réserves privées', () => {
  const r = game('speed'),
    p = r.players[1]
  p.hand[0].rank = 12
  r.pile[0].rank = 0
  r.pile[1].rank = 6
  assert.throws(() => move(r, 'place', [p.hand[0]], 1, 1))
  assert.throws(() => move(r, 'refresh'))
  move(r, 'place', [p.hand[0]], 0, 1)
  assert.equal(p.hand.length, 5)
  assert.deepEqual(r.board.left, [20, 19])
  assert.equal(commands(r, 1, p.hand, []).filter((o) => o.allowed).length, 1)
})
test('Canasta · empêcher une sortie prématurée et permettre de compléter un groupe', () => {
  const r = game('canasta'),
    p = r.players[0]
  move(r, 'stock')
  p.hand = Array.from({ length: 4 }, (_, id) => ({ id, value: 'V' }))
  assert.throws(() => move(r, 'meld', p.hand.slice(0, 3)))
  r.board.groups.push({ owner: 0, cards: [{ value: 'V' }, { value: 'V' }, { value: 'V' }] })
  move(r, 'meld', p.hand)
  assert.equal(r.winner, 'J0')
})
test('Stop ou encore · série perdue au doublon et objectif modifiable', () => {
  const r = game('risque')
  r.cfg.limit = 1
  r.stock.push(...[1, 2, 3].map(() => ({ symbol: '♥' })))
  move(r, 'risk')
  move(r, 'risk')
  assert.equal(r.turn, 1)
  assert.equal(r.players[0].points, 0)
  move(r, 'risk')
  move(r, 'bank')
  assert.equal(r.winner, 'J1')
})
