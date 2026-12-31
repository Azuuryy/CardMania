import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, blank } from '../public/games.js'
import { settings } from '../game.js'
import { validate, parsePoints } from '../public/rules.js'
import { syncLinks } from '../public/arrange.js'
import {
  addValues,
  dropValue,
  moveValue,
  renameSuit,
  moveSuit,
  dropSuit,
  playByColour,
  freeSuit,
  freeName,
  priceKeys,
  priceOf,
  setPrice,
  dropPrice,
} from '../public/pack.js'

const copy = (key, patch) => settings(key, { ...structuredClone(presets[key]), ...patch })
const small = (patch) => ({ ...structuredClone(blank), ranks: '1 2 3', suits: '♠ ♥', ...patch })

test('Une saisie ajoute une case par valeur, dans l’ordre', () => {
  const cfg = small()
  assert.equal(addValues(cfg, 'ranks', ' 4 5,6;7 '), '')
  assert.equal(cfg.ranks, '1 2 3 4 5 6 7')
})
test('Une valeur refusée est expliquée et n’empêche pas les autres', () => {
  const cfg = small()
  assert.match(addValues(cfg, 'ranks', '4 2 5'), /2 est déjà là/)
  assert.equal(cfg.ranks, '1 2 3 4 5')
  assert.match(addValues(cfg, 'ranks', 'abcdef'), /Cinq caractères/)
  addValues(cfg, 'ranks', Array.from({ length: 40 }, (_, i) => 'v' + i).join(' '))
  assert.equal(cfg.ranks.split(' ').length, 32)
  assert.match(addValues(cfg, 'ranks', 'z'), /32 valeurs/)
  const tilt = copy('prisme'),
    name = tilt.actionCards.find((a) => !a.face && [...a.name].length <= 5)?.name
  if (name) assert.match(addValues(tilt, 'ranks', name), /carte action/)
})
test('Les valeurs de l’atout suivent celles du paquet', () => {
  const key = Object.keys(presets).find((k) => presets[k].trumpRanks)
  const cfg = copy(key),
    before = structuredClone(cfg)
  addValues(cfg, 'ranks', '6')
  assert.ok(cfg.trumpRanks.endsWith(' 6'))
  validate(cfg)
  dropValue(cfg, 'ranks', cfg.ranks.split(' ').indexOf('6'))
  assert.deepEqual(cfg, before)
  const undo = dropValue(cfg, 'ranks', 2)
  assert.deepEqual(cfg.trumpRanks.split(' ').sort(), cfg.ranks.split(' ').sort())
  undo()
  assert.deepEqual(cfg, before)
})
test('La dernière valeur reste, une annulation garde ce qui a changé depuis', () => {
  const cfg = small()
  const undo = dropValue(cfg, 'ranks', 1)
  addValues(cfg, 'ranks', '9')
  undo()
  assert.equal(cfg.ranks, '1 2 3 9')
  assert.equal(dropValue(small({ ranks: '1' }), 'ranks', 0), null)
})
test('Retirer une valeur met sa règle en pause, l’annulation la rétablit', () => {
  const cfg = small()
  cfg.rules = [
    {
      name: 'Deux',
      on: 'play',
      when: [{ test: 'value', value: '2' }],
      then: [{ op: 'skip' }],
      off: false,
      any: false,
    },
  ]
  const undo = dropValue(cfg, 'ranks', 1)
  syncLinks(cfg)
  assert.equal(cfg.rules[0].detached, true)
  undo()
  syncLinks(cfg)
  assert.equal(cfg.rules[0].off, false)
})
test('Déplacer une case change la force, y compris dans une famille spéciale', () => {
  const cfg = small({ extras: [{ symbol: '★', ranks: '1 2 3', type: 'trump', copies: 1 }] })
  moveValue(cfg, 'ranks', 0, 2)
  assert.equal(cfg.ranks, '2 3 1')
  moveValue(cfg, 'ranks', 0, 5)
  assert.equal(cfg.ranks, '2 3 1')
  moveValue(cfg, 'extras.0.ranks', 2, 0)
  assert.equal(cfg.extras[0].ranks, '3 1 2')
})
test('Renommer une couleur garde ses règles, ses points et ses contrats', () => {
  const cfg = small({
    colors: true,
    suits: 'Rouge Bleu',
    points: 'Rouge2=5! 2=1 Bleu2=3',
    auction: [{ name: 'Rouge', factor: 1, stock: 'keep' }],
  })
  cfg.rules = [
    {
      name: 'R',
      on: 'play',
      when: [{ test: 'suit', value: 'Rouge' }],
      then: [{ op: 'skip' }],
      off: false,
      any: false,
    },
  ]
  assert.equal(renameSuit(cfg, 0, 'Rouge  vif '), true)
  assert.equal(cfg.suits, 'Rouge-vif Bleu')
  assert.equal(cfg.rules[0].when[0].value, 'Rouge-vif')
  assert.equal(cfg.points, 'Rouge-vif2=5! 2=1 Bleu2=3')
  assert.equal(cfg.auction[0].name, 'Rouge-vif')
  assert.equal(renameSuit(cfg, 0, 'Bleu'), false)
  assert.equal(renameSuit(cfg, 0, '  '), false)
  assert.equal(cfg.suits, 'Rouge-vif Bleu')
})
test('Une couleur se déplace et se retire avec sa teinte', () => {
  const cfg = small({
    colors: true,
    suits: 'A B C',
    palette: ['#000001', '#000002', '#000003', '#000004'],
  })
  moveSuit(cfg, 0, 1)
  assert.equal(cfg.suits, 'B A C')
  assert.deepEqual(cfg.palette.slice(0, 3), ['#000002', '#000001', '#000003'])
  const undo = dropSuit(cfg, 0)
  assert.equal(cfg.suits, 'A C')
  assert.deepEqual(cfg.palette.slice(0, 2), ['#000001', '#000003'])
  undo()
  assert.equal(cfg.suits, 'B A C')
  assert.deepEqual(cfg.palette, ['#000002', '#000001', '#000003', '#000004'])
  assert.equal(dropSuit(small({ suits: '♠' }), 0), null)
})
test('Passer des symboles aux couleurs garde les liens et un paquet valable', () => {
  const cfg = copy('prisme')
  cfg.rules.push({
    name: 'R',
    on: 'play',
    when: [{ test: 'suit', value: cfg.suits.split(' ')[0] }],
    then: [{ op: 'skip' }],
    off: false,
    any: false,
  })
  const count = cfg.suits.split(' ').length
  playByColour(cfg, false)
  validate(cfg)
  assert.equal(cfg.colors, false)
  assert.equal(cfg.suits.split(' ').length, count)
  assert.equal(cfg.rules.at(-1).when[0].value, cfg.suits.split(' ')[0])
  playByColour(cfg, true)
  validate(cfg)
  assert.equal(cfg.rules.at(-1).when[0].value, cfg.suits.split(' ')[0])
})
test('Une nouvelle famille ou une nouvelle carte action a un nom libre', () => {
  const cfg = small({
    suits: '♠ ♥ ♣ ♦',
    extras: [{ symbol: '★', ranks: '1', type: 'trump', copies: 1 }],
  })
  for (let i = 0; i < 4; i++) {
    const s = freeSuit(cfg)
    assert.ok(s && !cfg.suits.split(' ').includes(s) && s !== '★')
    cfg.suits += ' ' + s
  }
  assert.equal(freeName(['Nouvelle', 'nouvelle 2'], 'Nouvelle'), 'Nouvelle 3')
  assert.equal(freeName([], 'Nouvelle'), 'Nouvelle')
})
test('Le barème se lit et s’écrit carte par carte', () => {
  const cfg = copy('tarot'),
    before = cfg.points
  assert.ok(priceKeys(cfg).includes('★1'))
  assert.deepEqual(priceOf(cfg, 'points', 'R'), {
    points: parsePoints(before).get('R').points,
    role: '!',
    own: true,
  })
  const other = priceOf(cfg, 'points', '♠3')
  assert.equal(other.own, false)
  setPrice(cfg, 'points', 'R', { points: 7.5 })
  assert.equal(priceOf(cfg, 'points', 'R').points, 7.5)
  assert.equal(priceOf(cfg, 'points', 'R').role, '!')
  setPrice(cfg, 'points', 'R', { points: priceOf({ points: before }, 'points', 'R').points })
  assert.equal(cfg.points, before)
  setPrice(cfg, 'points', '♠3', { role: '*' })
  validate(cfg)
  const undo = dropPrice(cfg, 'points', '♠3')
  assert.equal(cfg.points, before)
  undo()
  assert.equal(priceOf(cfg, 'points', '♠3').role, '*')
})
test('Un barème abîmé ne bloque pas la page', () => {
  assert.deepEqual(priceOf({ points: 'A=1.25 B= 2=3!' }, 'points', '2'), {
    points: 3,
    role: '!',
    own: true,
  })
  assert.deepEqual(priceOf({ points: '' }, 'points', '2'), { points: 0, role: '', own: false })
})
