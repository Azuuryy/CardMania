import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, deck, settings } from '../game.js'
import { blank, upgrade } from '../public/games.js'
import { deckSize, blocked } from '../public/rules.js'
import { pack, unpack } from '../public/gamefile.js'
import { moveRule, syncLinks } from '../public/arrange.js'

const rule = (name, op, scope = 'ordered', when = []) => ({
  name,
  when,
  then: [{ op, ...(op === 'points' ? { value: 3 } : {}) }],
  on: 'play',
  any: false,
  off: false,
  scope,
})
function play(rules) {
  const r = {
    cfg: settings('libre', { ...blank, rules }),
    players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
  }
  deal(r)
  act(r, r.players[0], { action: 'play', ids: [r.players[0].hand[0].id] })
  return r
}
test('Grand paquet · copies, export, import, distribution et pioche', () => {
  const cfg = settings('libre', {
    ...blank,
    copies: 99,
    extras: [{ symbol: '★', ranks: 'X Y', type: 'trump', copies: 13 }],
    actionCards: [
      { id: 'sun', name: 'Soleil', icon: '', copies: 10 },
      { id: 'moon', name: 'Lune', icon: '', copies: 301, neutral: true },
    ],
  })
  const restored = unpack(pack({ key: 'libre', cfg })).cfg
  const size = 52 * 99 + 2 * 13 + 4 * 10 + 301
  assert.equal(deckSize(restored), size)
  const r = { cfg: restored, players: [{ name: 'Ada' }, { name: 'Lou' }] }
  deal(r)
  const all = [...r.stock, ...r.players.flatMap((p) => p.hand)]
  assert.equal(new Set(all.map((c) => c.id)).size, size)
  assert.equal(new Set(all).size, size)
  assert.equal(all.filter((c) => c.actionId === 'moon').length, 301)
  assert.equal(all.filter((c) => c.actionId === 'sun').length, 40)
  assert.equal(all.filter((c) => c.type === 'trump').length, 26)
  assert.equal(r.stock.length, size - 10)
  act(r, r.players[0], { action: 'draw' })
  assert.equal(r.stock.length, size - 11)
  assert.equal(r.players[0].hand.length, 6)
})

test('Un paquet impossible à matérialiser est refusé avant allocation', () => {
  const cfg = settings('libre', { ...blank, copies: 2 ** 32 })
  assert.throws(() => deck(cfg), /Mémoire/)
})

test('Tilt · quinze faces par couleur et trois jokers, actions indépendantes des numéros', () => {
  const cfg = settings('prisme'),
    cards = deck(cfg)
  assert.equal(deckSize(cfg), 63)
  assert.equal(cards.length, 63)
  assert.equal(cards.filter((c) => c.actionId).length, 19)
  assert.ok(!cards.some((c) => ['12', '13', '14', '15'].includes(c.value)))
  const a = cards.find((c) => c.actionId === 'pause')
  const b = cards.find((c) => c.actionId === 'pause' && c.symbol !== a.symbol)
  assert.ok(!blocked({ cfg, pile: [a], players: [] }, {}, [b]))
  assert.ok(blocked({ cfg, pile: [a], players: [] }, {}, [{ ...b, actionId: 'reverse' }]))
  const huit = deck(settings('huit'))
  assert.equal(huit.length, 52)
  assert.equal(huit.filter((c) => c.actionId === 'change').length, 4)
})
test('Les règles liées sont suspendues puis restaurées, sans réactiver les règles coupées manuellement', () => {
  const cfg = settings('huit'),
    old = cfg.ranks
  cfg.rules[3].off = true
  cfg.ranks = old.replace('8 ', '')
  syncLinks(cfg)
  assert.equal(cfg.rules[1].off, true)
  assert.equal(cfg.rules[3].off, true)
  settings('huit', cfg)
  cfg.ranks = old
  syncLinks(cfg)
  assert.equal(cfg.rules[1].off, false)
  assert.equal(cfg.rules[3].off, true)
  const tilt = settings('prisme')
  tilt.actionCards.splice(1, 1)
  assert.throws(() => settings('prisme', tilt), /absente/)
  syncLinks(tilt)
  assert.equal(tilt.rules[3].off, true)
  settings('prisme', tilt)
})
test('L’ordre détermine le premier effet prioritaire, les universelles restent indépendantes', () => {
  const rules = [
    rule('Passer', 'skip', 'first'),
    rule('Bonus', 'points', 'global'),
    rule('Rejouer', 'again', 'first'),
  ]
  const r = play(rules)
  assert.equal(r.turn, 2)
  assert.equal(r.players[0].points, 3)
  assert.deepEqual(r.trace, ['Bonus', 'Passer'])
  assert.equal(moveRule(rules, 2, 0), 0)
  assert.equal(rules[1].name, 'Bonus')
  const s = play(rules)
  assert.equal(s.turn, 0)
  assert.deepEqual(s.trace, ['Bonus', 'Rejouer'])
})
test('Les universelles observent le même état avant mutation', () => {
  const rules = [
    rule('Bonus', 'points', 'global'),
    rule('Saut', 'skip', 'global', [{ test: 'points', value: 3 }]),
  ]
  for (const group of [rules, [...rules].reverse()]) assert.deepEqual(play(group).trace, ['Bonus'])
})
test('Conflits universels rejetés, conditions disjointes autorisées', () => {
  const rules = [rule('Stop', 'skip', 'global'), rule('Encore', 'again', 'global')]
  assert.throws(() => play(rules), /Conflit/)
  rules[0].when = [{ test: 'value', value: '3' }]
  rules[1].when = [{ test: 'value', value: '4' }]
  assert.doesNotThrow(() => play(rules))
  for (const r of rules) {
    r.on = 'guard'
    r.then = []
  }
  assert.throws(() => play(rules), /Conflit/)
  assert.throws(() => settings('libre', { ...blank, palette: ['red; color:black'] }), /Palette/)
})
test('Les anciennes variantes standard conservent leurs effets et leurs quantités', () => {
  const old = settings('prisme')
  delete old.actionCards
  old.ranks += ' 12 13 14 15'
  old.suits = '● ▲ ◆ ✦'
  old.extras = [{ symbol: '✧', ranks: 'Libre', type: 'wild', copies: 3 }]
  old.rules = [rule('Arrêt', 'skip', 'ordered', [{ test: 'value', value: '13' }])]
  const migrated = settings('prisme', upgrade('prisme', old))
  assert.equal(deckSize(migrated), 63)
  assert.deepEqual(migrated.rules[0].when, [{ test: 'card', value: 'pause' }])
  assert.equal(old.rules[0].when[0].value, '13')
})
