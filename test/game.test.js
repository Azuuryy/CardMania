import test from 'node:test'
import { sideCards } from '../public/engine.js'
import assert from 'node:assert/strict'
import { settings, deal, act, deck, botMove } from '../game.js'
import { blank, presets, upgrade } from '../public/games.js'
import { blocked, matches, strongest } from '../public/rules.js'

function game(name, n, patch = {}) {
  const cfg = settings('libre', { ...presets[name], ...patch })
  const r = { cfg, players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })) }
  deal(r)
  return r
}
const play = (r, p, card) => act(r, p, { action: 'play', ids: [card.id] })
const effect = (on, when, then, any = false) => ({ name: 'Essai', on, when, then, any, off: false })
test('Les configurations sont indépendantes de leur illustration', () => {
  for (const data of Object.values(presets)) {
    const cfg = JSON.parse(JSON.stringify({ ...data, title: 'Autre nom' }))
    for (const key of Object.keys(presets)) assert.deepEqual(settings(key, cfg), cfg)
  }
})
test('Tour, appartenance et relance', () => {
  const r = game('president', 3),
    [a, b, c] = r.players
  assert.throws(() => act(r, b, { action: 'pass' }))
  assert.throws(() => play(r, a, b.hand[0]))
  assert.throws(() => act(r, a, { action: 'play', ids: [a.hand[0].id, a.hand[0].id] }))
  play(r, a, a.hand[0])
  act(r, b, { action: 'pass' })
  act(r, c, { action: 'pass' })
  assert.equal(r.turn, 0)
  assert.deepEqual(r.pile, [])
  assert.deepEqual(r.skips, [])
})
test('Gardes modifiables, désactivables et cumulatives', () => {
  const r = game('president', 3),
    p = r.players[0]
  r.cfg.rules[2].when[0].test = 'higher' // variante à surenchère stricte
  const card = { value: '4', rank: 1 }
  r.pile = [card, card]
  assert.equal(blocked(r, p, [card, card]), r.cfg.rules[2].name)
  r.cfg.rules[2].when[0].test = 'atLeast'
  assert.ok(!blocked(r, p, [card, card]))
  assert.ok(blocked(r, p, [card]))
  r.cfg.rules[1].off = true
  assert.ok(!blocked(r, p, [card]))
})
test('Classement jusqu’au dernier, puis échange à la manche suivante', () => {
  const r = game('president', 5)
  for (let i = 0; i < 600 && r.phase === 'playing'; i++) botMove(r)
  assert.ok(r.winner)
  assert.deepEqual(r.players.map((p) => p.place).sort(), [1, 2, 3, 4, 5])
  deal(r)
  assert.ok(r.log.at(-1).includes('Échanges'))
  assert.ok(r.players.every((p) => !p.place))
  assert.equal(new Set(r.players.flatMap((p) => p.hand.map((c) => c.id))).size, 52)
})
test('Famille ou valeur, inversion logique et première pose', () => {
  const r = game('prisme', 3),
    p = r.players[0]
  const c = { value: 'A', symbol: 'X' },
    d = { value: '2', symbol: 'Y' }
  r.pile = [c]
  assert.ok(blocked(r, p, [d]))
  assert.ok(!blocked(r, p, [{ ...d, value: 'A' }]))
  assert.ok(!blocked(r, p, [{ ...d, symbol: 'X' }]))
  const rule = r.cfg.rules[1]
  rule.any = false
  assert.ok(!matches(rule, r, p, [c]))
  rule.when.at(-1).not = true
  assert.ok(matches(rule, r, p, [c]))
})
test('Choix du joker et validation de la nouvelle couleur', () => {
  const r = game('prisme', 3),
    p = r.players[0]
  p.hand[0] = { ...deck(r.cfg).find((c) => c.actionId === 'free'), id: p.hand[0].id }
  play(r, p, p.hand[0])
  assert.equal(r.stage, 'color')
  assert.throws(() => act(r, p, { action: 'color', value: 'inconnue' }))
  act(r, p, { action: 'color', value: 'Bleu' })
  assert.equal(r.turn, 1)
  assert.equal(r.color, 'Bleu')
  assert.ok(!blocked(r, r.players[1], [{ symbol: 'Bleu', value: '1' }]))
})
test('Effets successifs, règles désactivées et ordre', () => {
  const r = game('libre', 4, {
    ...blank,
    collect: false,
    rules: [
      effect(
        'play',
        [{ test: 'left', value: 4 }],
        [{ op: 'reverse' }, { op: 'nextDraw', value: 3 }, { op: 'skip' }],
      ),
      { ...effect('play', [], [{ op: 'win' }]), off: true },
      effect('play', [{ test: 'clockwise', not: true }], [{ op: 'points', value: 5 }]),
    ],
  })
  const p = r.players[0]
  play(r, p, p.hand[0])
  assert.equal(r.direction, -1)
  assert.equal(r.players[3].hand.length, 8)
  assert.equal(r.turn, 2)
  assert.equal(p.points, 5)
  assert.equal(r.phase, 'playing')
})
test('Recyclage de la défausse', () => {
  const s = game('prisme', 2, {
    ranks: '1 2 3 4 5',
    suits: 'X',
    hand: 2,
    extras: [],
    actionCards: [],
    rules: presets.prisme.rules.slice(0, 3),
  })
  const id = s.pile[0].id
  play(s, s.players[0], s.players[0].hand[0])
  act(s, s.players[1], { action: 'draw' })
  assert.ok(s.players[1].hand.some((c) => c.id === id))
})
test('Enchères, appel, réserve, écart et score de 3 à 5 joueurs', () => {
  for (const n of [3, 4, 5]) {
    const r = game('tarot', n)
    assert.equal(deck(r.cfg).length, 78)
    const size = n === 5 ? 3 : 6
    assert.equal(r.reserve.length, size)
    assert.ok(r.players.every((p) => p.hand.length === (78 - size) / n))
    assert.throws(() => act(r, r.players[1], { action: 'bid', value: 0 }))
    for (let i = 0; i < n; i++) botMove(r)
    if (n === 5) {
      assert.equal(r.stage, 'call')
      botMove(r)
    }
    assert.equal(r.stage, 'discard')
    assert.throws(() => act(r, r.players[0], { action: 'discard', ids: [] }))
    botMove(r)
    for (let i = 0; i < 78; i++) botMove(r)
    assert.equal(r.phase, 'finished')
    assert.ok(r.winner)
    assert.equal(
      r.players.reduce((n, p) => n + p.points, 0),
      91,
    )
    assert.equal(
      r.players.reduce((n, p) => n + p.tricks, 0),
      (78 - size) / n,
    )
  }
})
test('Passe générale et contrat sans écart', () => {
  const r = game('tarot', 4)
  r.players.forEach((p) => act(r, p, { action: 'bid', value: -1 }))
  assert.equal(r.phase, 'playing')
  assert.equal(r.turn, 1)
  assert.equal(r.offers, 0)
  assert.equal(r.reserve.length, 6)
  assert.equal(r.players.every((p) => p.hand.length === 18), true)
  act(r, r.players[1], { action: 'bid', value: 3 })
  assert.equal(r.stage, 'play')
  assert.equal(r.players[1].won.length, 0)
})
test('Fin des enchères · plusieurs passes générales, ancienne variante et contrat pris', () => {
  for (const n of [3, 4, 5]) {
    const r = game('tarot', n)
    for (let j = 0; j < 2 * n; j++) {
      act(r, r.players[r.turn], { action: 'bid', value: -1 })
      assert.equal(r.offers, (j + 1) % n)
      assert.equal(r.stage, 'bid')
      assert.equal(r.turn, (j + 1 + Math.floor((j + 1) / n)) % n)
    }
    act(r, r.players[r.turn], { action: 'bid', value: 0 })
    for (let j = 1; j < n; j++) act(r, r.players[r.turn], { action: 'bid', value: -1 })
    assert.equal(r.taker, 2)
    assert.equal(r.stage, n === 5 ? 'call' : 'discard')
  }
  const old = game('tarot', 3, { rules: presets.tarot.rules.filter((v) => v.on !== 'auctionEnd') })
  old.players.forEach((p) => act(old, p, { action: 'bid', value: -1 }))
  assert.equal(old.phase, 'finished')
})
test('Chien et écart · choix du preneur et masquage par siège', () => {
  const r = game('tarot', 4)
  const hidden = Array(6).fill(null)
  const dog = [...r.reserve]
  assert.deepEqual(sideCards(r, 1), { dog: hidden })
  r.players.forEach((p, i) => act(r, p, { action: 'bid', value: i === 1 ? 0 : -1 }))
  assert.deepEqual(sideCards(r, 1).dog, dog)
  assert.deepEqual(sideCards(r, -1), { dog: hidden })
  const p = r.players[1]
  assert.throws(() => act(r, p, { action: 'discard', ids: [] }))
  botMove(r)
  const { discard } = sideCards(r, 1)
  assert.equal(discard.length, 6)
  assert.ok(discard.every((c) => !p.hand.includes(c)))
  for (const seat of [-1, 0, 2, 3])
    assert.deepEqual(sideCards(r, seat), { dog: hidden, discard: hidden })
  for (let i = 0; i < 4; i++) botMove(r)
  assert.equal(sideCards(r, 0).trick.length, 4)
  assert.deepEqual(sideCards(r, 1).discard, discard)
  r.cfg.showDiscard = r.cfg.showDog = true
  assert.deepEqual(sideCards(r, -1).discard, discard)
  assert.deepEqual(sideCards(r, -1).dog, dog)
  deal(r)
  assert.deepEqual(sideCards(r, 1), { dog: hidden })
  for (const value of [2, 3]) {
    const q = game('tarot', 4, { showDog: true })
    act(q, q.players[0], { action: 'bid', value })
    while (q.stage === 'bid') act(q, q.players[q.turn], { action: 'bid', value: -1 })
    assert.deepEqual(sideCards(q, 0), { dog: hidden })
  }
})
test('Fin des enchères · la règle fonctionne aussi à la belote', () => {
  const rules = presets.belote.rules.concat(presets.tarot.rules.filter((v) => v.on === 'auctionEnd'))
  const r = game('belote', 4, { rules })
  r.players.forEach((p) => act(r, p, { action: 'bid', value: -1 }))
  assert.equal(r.stage, 'bid')
  assert.equal(r.offers, 0)
  assert.equal(r.turn, 1)
})
test('Fournir, couper, monter et exception', () => {
  const r = game('tarot', 4),
    p = r.players[0]
  const trump = { type: 'trump', symbol: '★', rank: 4 },
    high = { ...trump, rank: 7 }
  const heart = { symbol: '♥', rank: 10 },
    other = { symbol: '♦', rank: 11 }
  r.pile = [heart, trump]
  p.hand = [heart, other, high]
  assert.ok(blocked(r, p, [high]))
  p.hand = [other, { ...trump, rank: 2 }, high]
  assert.ok(blocked(r, p, [other]))
  assert.ok(blocked(r, p, [p.hand[1]]))
  assert.ok(!blocked(r, p, [high]))
  assert.ok(!blocked(r, p, [{ type: 'free' }]))
  assert.equal(strongest([...r.pile, high, other]), high)
})
test('Jetons, paquet personnalisé, déclencheur de mise et ramassage', () => {
  const r = game('libre', 2, {
    ranks: 'Lune Feu',
    suits: 'X Y',
    hand: 1,
    tokens: 24,
    rules: [
      effect('bet', [{ test: 'pot', value: 10 }], [{ op: 'points', value: 1 }]),
      effect('collect', [], [{ op: 'win' }]),
    ],
  })
  const [a, b] = r.players
  for (const amount of [-1, 0, 25, 0.5]) assert.throws(() => act(r, a, { action: 'bet', amount }))
  act(r, a, { action: 'bet', amount: 13 })
  assert.equal(a.points, 1)
  act(r, b, { action: 'collect' })
  assert.equal(a.tokens + b.tokens + r.pot, 48)
  play(r, a, a.hand[0])
  act(r, b, { action: 'trick' })
  assert.equal(r.winner, b.name)
})
test('Validation côté serveur des opérations et limites', () => {
  for (const patch of [
    { ranks: 'A A' },
    { copies: 0 },
    { copies: -1 },
    { copies: 1.5 },
    { copies: Number.MAX_SAFE_INTEGER + 1 },
    { copies: Number.MAX_SAFE_INTEGER }, // the total must also be exact
    { extras: [{ symbol: '★', ranks: 'A', type: 'free', copies: 0 }] },
    { actionCards: [{ id: 'x', name: 'Stop', copies: 1.2, icon: '' }] },
    { rules: [effect('play', [], [{ op: 'unknown' }])] },
    { rules: [effect('play', [], [{ op: 'nextDraw', value: 1000 }])] },
    { rules: [effect('guard', [], [])] },
    { rules: [effect('play', [{ test: 'value', value: 'Z' }], [{ op: 'skip' }])] },
  ]) {
    assert.throws(() => settings('libre', { ...blank, ...patch }))
  }
  assert.throws(() => game('libre', 2, { ranks: 'A B', hand: 20 }))
})
test('Les anciens jeux sauvegardés sont convertis sans perdre les choix', () => {
  const cfg = upgrade('president', { title: 'Ancien', mode: 'climb', equal: true, groups: false })
  assert.equal(settings('president', cfg).title, 'Ancien')
  assert.equal(cfg.rules[0].when[0].test, 'count')
  assert.ok(cfg.rules.some((r) => r.when[0].test === 'atLeast'))
})
