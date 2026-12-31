import test from 'node:test'
import assert from 'node:assert/strict'
import { act, botMove, deal, settings } from '../game.js'
import { presets, blank, upgrade } from '../public/games.js'
import { commands } from '../public/formats.js'
import { library } from '../public/library.js'

function table(cfg, n = 2) {
  const r = {
    cfg: settings('libre', JSON.parse(JSON.stringify(cfg))),
    players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })),
  }
  deal(r)
  return r
}
const op = (op, value, condition = 'always') => ({ op, value, if: condition })
const move = (id, ...steps) => ({ id, name: 'Faire ' + id, event: 'manual', when: 'always', steps })
const phase = (id, ...moves) => ({ id, name: 'Étape ' + id, normal: false, moves })
const play = (r, command) => act(r, r.players[r.turn], { action: 'move', command })
test('Les 16 modèles fonctionnent sans titre, identifiant de jeu ou nom de commande imposé', () => {
  assert.equal(Object.keys(presets).length, 16)
  for (const preset of Object.values(presets)) {
    assert.equal(Object.hasOwn(preset, 'format'), false)
    const cfg = structuredClone(preset)
    cfg.title = 'Mon modèle'
    const ids = new Map(cfg.phases.map((p, j) => [p.id, 'test' + j]))
    for (const step of [...cfg.opening, ...cfg.phases.flatMap((p) => p.moves.flatMap((m) => m.steps))]) {
      assert.ok(library[step.op])
      if (step.op === 'go') step.value = ids.get(step.value)
    }
    for (const p of cfg.phases) {
      p.id = ids.get(p.id)
      p.moves.forEach((m, j) => {
        m.id = 'button' + j
        m.name = 'Action ' + j
      })
    }
    const r = table(cfg, cfg.min)
    if (r.board && cfg.turns) {
      for (let j = 0; j < 4 && r.phase === 'playing'; j++) botMove(r)
    } else if (r.board) {
      assert.ok(commands(r, 0, r.players[0].hand, []).length)
    }
  }
})
test('Un jeu vierge combine préparation, phases, événement et condition de score', () => {
  const cfg = {
    ...blank,
    opening: [op('reveal', 2)],
    phases: [
      phase('stock', move('earn', op('bank'), op('clear'), op('go', 'finish'))),
      phase('finish', move('end', op('best'))),
    ],
    rules: [
      {
        name: 'Prime',
        on: 'manual',
        phase: 'stock',
        off: false,
        any: false,
        when: [{ test: 'points', value: 2 }],
        then: [{ op: 'points', value: 3 }],
      },
    ],
  }
  const r = table(cfg)
  assert.equal(r.pile.length, 2)
  assert.throws(() => play(r, 'end'))
  play(r, 'earn')
  assert.equal(r.players[0].points, 5)
  assert.equal(r.board.step, 'finish')
  assert.throws(() => play(r, 'earn'))
  play(r, 'end')
  assert.equal(r.winner, 'J0')
})
test('La séquence de mises marche sans la phase d’échange', () => {
  const cfg = structuredClone(presets.poker)
  cfg.phases.splice(1, 1)
  const r = table(cfg)
  play(r, 'check')
  play(r, 'check')
  assert.equal(r.board.step, 'final')
  play(r, 'check')
  play(r, 'check')
  assert.equal(r.phase, 'finished')
  assert.equal(r.pot, 0)
})
test('Les règles conditionnelles appellent la même bibliothèque que les boutons', () => {
  const r = table({
    ...blank,
    phases: [{ ...phase('base'), normal: true }, phase('result', move('finish', op('best')))],
    rules: [
      {
        name: 'Révéler',
        on: 'play',
        phase: 'base',
        off: false,
        any: false,
        when: [],
        then: [
          { op: 'reveal', value: 2 },
          { op: 'go', value: 'result' },
        ],
      },
    ],
  })
  act(r, r.players[0], { action: 'play', ids: [r.players[0].hand[0].id] })
  assert.equal(r.pile.length, 3)
  assert.equal(r.board.step, 'result')
})
test('Un échec en fin de séquence annule aussi les transferts précédents', () => {
  const r = table({
    ...blank,
    phases: [phase('start', move('broken', op('points', 2), op('pick', 2), op('pay', 9)))],
  })
  const before = structuredClone(r)
  assert.throws(() => play(r, 'broken'), /Jetons/)
  assert.deepEqual(r, before)
})
test('Les anciennes variantes enregistrées retrouvent des phases éditables', () => {
  const { opening, phases, ...rest } = presets.poker
  const migrated = upgrade('libre', { ...rest, format: 'showdown', title: 'Variante', limit: 7 })
  assert.deepEqual(migrated.phases, phases)
  assert.equal(table(migrated).pot, 14)
  assert.equal(migrated.title, 'Variante')
})
test('Contrôle des transitions et des opérations avant la distribution', () => {
  for (const bad of [
    op('go', 'missing'),
    op('inconnue'),
    op('pick', 0),
    op('pick', 3, 'jamais'),
    op('lay', 1, 'toString'),
  ]) {
    assert.throws(() => table({ ...blank, phases: [phase('start', move('button', bad))] }))
  }
  assert.throws(() =>
    table({ ...blank, phases: [phase('start', move('button', op('discard'), op('trade')))] }),
  )
  assert.throws(() =>
    table({ ...blank, phases: [phase('start', move('button', op('win')), move('button', op('end')))] }),
  )
})
