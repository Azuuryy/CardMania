import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, blank } from '../public/games.js'
import { tests, actions, events, testAllowed, actionAllowed } from '../public/rules.js'
import { zones, zoneOf, sentence, links, orderOf, stepText } from '../public/rulemap.js'

const rule = (more) => ({ name: 'R', on: 'play', when: [], then: [], any: false, off: false, ...more })

test('chaque règle des modèles est dans une seule zone connue', () => {
  for (const cfg of Object.values(presets))
    for (const r of cfg.rules) assert.ok(Object.hasOwn(zones, zoneOf(r)), cfg.title + ' · ' + r.name)
})
test('les zones suivent le moment, la fin de manche l’emporte sur le moment', () => {
  assert.equal(zoneOf(rule({ on: 'guard', when: [{ test: 'same' }] })), 'guard')
  assert.equal(zoneOf(rule({ on: 'draw', then: [{ op: 'skip' }] })), 'draw')
  assert.equal(zoneOf(rule({ then: [{ op: 'tokens', value: 1 }, { op: 'win' }] })), 'end')
  assert.equal(zoneOf(rule({ on: 'pass', then: [{ op: 'best' }] })), 'end')
})
test('chaque condition et chaque action autorisée donne une phrase lisible', () => {
  const cfg = { ...presets.prisme, phases: [{ id: 'p1', name: 'Annonce', normal: true, moves: [] }] }
  const values = { card: cfg.actionCards[0].id, phase: 'p1', rank: '5', suit: 'Rouge', n: 2, amount: 2 }
  for (const on of Object.keys(events)) {
    for (const [id, [, kind]] of Object.entries(tests))
      if (testAllowed(on, id))
        for (const not of [false, true]) {
          const { when } = sentence(rule({ on, when: [{ test: id, value: values[kind], not }] }), cfg)
          assert.ok(when.length > 3 && !/undefined|null|NaN/.test(when), id + ' : ' + when)
        }
    for (const [op, [, kind]] of Object.entries(actions))
      if (actionAllowed(on, op)) {
        const { then } = sentence(rule({ on, then: [{ op, value: values[kind] }] }), cfg)
        assert.ok(then.length > 3 && !/undefined|null|NaN/.test(then), op + ' : ' + then)
      }
  }
})
test('la phrase nomme les cartes, les phases et relie les conditions', () => {
  const cfg = presets.prisme
  const [a, b] = cfg.actionCards
  const r = rule({
    any: true,
    when: [
      { test: 'card', value: a.id },
      { test: 'left', value: 0, not: true },
    ],
    then: [{ op: 'nextDraw', value: 2 }, { op: 'skip' }],
  })
  assert.deepEqual(sentence(r, cfg), {
    when: 'Carte ' + a.name + ' ou sauf si ma main est vide',
    then: 'Faire piocher au suivant : 2, puis sauter un tour',
  })
  assert.equal(sentence(rule({ then: [{ op: 'skip' }] }), cfg).when, 'À chaque fois')
  assert.match(sentence(rule({ when: [{ test: 'card', value: 'partie' }] }), cfg).when, /retirée/)
  assert.ok(b)
})
test('l’ordre ne compte que les règles ordonnées', () => {
  const list = [rule({ on: 'guard' }), rule(), rule({ scope: 'global' }), rule()]
  assert.deepEqual(
    list.map((_, i) => orderOf(list, i)),
    [0, 1, 0, 2],
  )
})
test('les liens entre phases suivent « aller à » et « phase suivante »', () => {
  const named = (cfg) =>
    new Set(
      links(cfg.phases).map(({ from, to }) =>
        [from, to].map((id) => cfg.phases.find((p) => p.id === id).name).join(' → '),
      ),
    )
  const rami = named(presets.rami)
  assert.ok(
    rami.has('Pioche → Pose et défausse') && rami.has('Pose et défausse → Pioche'),
    [...rami].join(),
  )
  const poker = named(presets.poker)
  assert.ok(
    poker.has('Première mise → Échange') && poker.has('Échange → Dernière mise'),
    [...poker].join(),
  )
  const loop = [
    { id: 'a', name: 'A', moves: [{ id: 'm', steps: [{ op: 'advance' }, { op: 'advance' }] }] },
    { id: 'b', name: 'B', moves: [{ id: 'm', steps: [{ op: 'advance' }] }] },
  ]
  assert.deepEqual(links(loop), [
    { from: 'a', move: 'm', to: 'b' },
    { from: 'b', move: 'm', to: 'a' },
  ])
})
test('chaque étape des modèles se lit sans trou', () => {
  for (const cfg of Object.values(presets))
    for (const s of [
      ...(cfg.opening || []),
      ...cfg.phases.flatMap((p) => p.moves.flatMap((m) => m.steps)),
    ])
      assert.doesNotMatch(stepText(s, cfg), /undefined|null|NaN|^$/)
  assert.deepEqual(blank.rules, [])
})
