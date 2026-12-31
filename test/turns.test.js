import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, settings } from '../game.js'
import { presets, upgrade } from '../public/games.js'
import { pack, unpack } from '../public/gamefile.js'
import { read, buttons, playableCards } from '../public/scene/center.js'

function game(key, n, patch = {}) {
  const cfg = settings('libre', { ...presets[key], ...patch })
  const r = { cfg, players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })) }
  deal(r)
  return r
}
function hands(r, ...values) {
  let id = 1000
  for (const [i, row] of values.entries())
    r.players[i].hand = row.split(' ').map((value) => ({
      id: id++,
      value,
      symbol: r.cfg.suits.split(' ')[i % 4],
      rank: r.cfg.ranks.split(' ').indexOf(value),
      type: 'normal',
    }))
}
const play = (r, i, n = 1, at = 0) =>
  act(r, r.players[i], { action: 'play', ids: r.players[i].hand.slice(at, at + n).map((c) => c.id) })
const pass = (r, i = r.turn) => act(r, r.players[i], { action: 'pass' })
const view = (r, me) => ({ ...r, me, hand: r.players[me].hand, stock: r.stock.length })

test('Président · deux poses de même valeur imposent cette valeur, même contre le 2', () => {
  for (const v of ['3', '7', '9', 'V', 'A']) {
    const r = game('president', 4)
    hands(r, v + ' 5', v + ' 6', '2 ' + v + ' 4', '2 10')
    play(r, 0)
    play(r, 1)
    assert.equal(r.turn, 2)
    assert.throws(() => play(r, 2))
    assert.throws(() => pass(r))
    assert.deepEqual([...playableCards(read(view(r, 2), []))], [r.players[2].hand[1].id])
    play(r, 2, 1, 1)
    assert.equal(r.turn, 0, 'le troisième déclenche la même règle, J3 saute')
    assert.deepEqual(r.skips, [])
  }
})
test('Président · un seul saut automatique, aucun retrait, puis montée et retour dans le pli', () => {
  const r = game('president', 4)
  hands(r, '9 4', '9 3', 'D 7', '10 8')
  play(r, 0)
  play(r, 1)
  assert.equal(r.turn, 3)
  assert.deepEqual(r.skips, [])
  play(r, 3)
  pass(r)
  pass(r)
  assert.equal(r.turn, 2)
  play(r, 2)
  assert.equal(r.pile[0].value, 'D')
})
test('Président · la taille du groupe est obligatoire, une paire ne constitue pas deux poses', () => {
  const r = game('president', 4)
  hands(r, '9 9 5', '9 9 3', '9 R R', '2 2 6')
  play(r, 0, 2)
  assert.equal(r.turn, 1)
  play(r, 1, 2)
  assert.equal(r.turn, 3)
  assert.throws(() => play(r, 3))
  play(r, 3, 2)
  assert.equal(r.turn, 3)
  assert.deepEqual(r.pile, [])
  assert.deepEqual(r.skips, [])
})
test('Président · le 2 ferme et relance, même si son auteur vient de finir', () => {
  const r = game('president', 4)
  hands(r, '6 7', '8', '2', '3 5')
  play(r, 0)
  pass(r)
  play(r, 2)
  assert.equal(r.players[2].place, 1)
  assert.equal(r.turn, 3)
  assert.deepEqual(r.pile, [])
  assert.deepEqual(r.skips, [])
  play(r, 3)
})
test('Président · une passe casse la série. Quand le meneur sort, son voisin relance', () => {
  const r = game('president', 4)
  hands(r, '8 5', '7 8', '8', '10 9')
  play(r, 0)
  pass(r)
  play(r, 2)
  assert.equal(r.turn, 3)
  play(r, 3)
  pass(r)
  assert.equal(r.turn, 3)
  assert.deepEqual(r.pile, [])
  const s = game('president', 4)
  hands(s, '7', '8 3', '9 3', '10 3')
  play(s, 0)
  pass(s)
  pass(s)
  pass(s)
  assert.equal(s.turn, 1)
  assert.deepEqual(s.pile, [])
})
test('Les variantes historiques gardent leur surenchère et leurs réglages', () => {
  for (const equal of [true, false]) {
    const cfg = upgrade('president', { mode: 'climb', equal })
    assert.equal(cfg.rules[2].when[0].test, equal ? 'atLeast' : 'higher')
    assert.equal(cfg.rules.length, 4)
  }
})

function cutGame(interrupt = 'cutter', patch = {}) {
  const r = game('prisme', 4, { interrupt, copies: 2, ...patch })
  hands(r, '5 6', '5 7', '5 8', '5 9')
  for (const p of r.players) p.hand[0].symbol = 'Rouge'
  r.pile = [{ ...r.players[0].hand[1], symbol: 'Rouge' }]
  return r
}
test('Coupe sur une carte identique · le serveur, la main et le dépôt appliquent les mêmes limites', () => {
  const r = cutGame()
  assert.throws(() => play(r, 2))
  play(r, 0)
  const c = r.players[2].hand[0],
    ids = [c.id]
  const m = read(view(r, 2), ids)
  assert.equal(m.mine, false)
  assert.deepEqual([...playableCards(m)], ids)
  assert.match(buttons(m, ids), /Couper/)
  assert.throws(() => act(r, r.players[2], { action: 'draw' }))
  assert.throws(() => play(r, 2, 2))
  c.symbol = 'Bleu'
  assert.throws(() => play(r, 2))
  c.symbol = 'Rouge'
  play(r, 2)
  assert.equal(r.turn, 3)
  assert.equal(r.pile[0].owner, 2)
})
test('Couper sa propre carte est facultatif et respecte la reprise et la carte demandée', () => {
  for (const selfCut of [undefined, false, true]) {
    const r = cutGame('cutter', { selfCut })
    const p = r.players[0]
    const copy = { ...p.hand[0], id: 501 }
    p.hand.push(copy)
    play(r, 0)
    const m = read(view(r, 0), [copy.id])
    assert.equal(m.cutting, !!selfCut)
    if (!selfCut) {
      assert.throws(() => play(r, 0, 1, 1), /Attends ton tour/)
      continue
    }
    assert.deepEqual([...playableCards(m)], [copy.id])
    assert.throws(() => play(r, 0, 2))
    copy.symbol = 'Bleu'
    assert.throws(() => play(r, 0, 1, 1))
    copy.symbol = 'Rouge'
    play(r, 0, 1, 1)
    assert.equal(r.turn, 1)
    assert.equal(r.pile.at(-1).id, copy.id)
  }
  for (const mode of ['origin', 'cutter']) {
    const r = cutGame(mode, { selfCut: true, cutMatch: 'rank' })
    r.players[2].hand.push({ ...r.players[2].hand[0], symbol: 'Bleu', id: 502 })
    play(r, 0)
    play(r, 2)
    play(r, 2, 1, 1)
    assert.equal(r.turn, mode === 'origin' ? 1 : 3)
    assert.equal(r.lastPlay.origin, 0)
  }
})
test('Coupe · conserver le premier auteur sur toute la chaîne, fermer après pioche', () => {
  const r = cutGame('origin')
  play(r, 0)
  play(r, 2)
  play(r, 3)
  assert.equal(r.turn, 1)
  act(r, r.players[1], { action: 'draw' })
  r.players[0].hand[0] = { ...r.pile[0], id: 501 }
  assert.throws(() => play(r, 0))
  const off = cutGame('off')
  play(off, 0)
  assert.throws(() => play(off, 2))
})
test('Coupe · la valeur seule est facultative, les joueurs retirés restent exclus', () => {
  const r = game('president', 4, { interrupt: 'cutter', cutMatch: 'rank' })
  hands(r, '6 4', '6 8', '7 5', '7 9')
  play(r, 0)
  pass(r)
  play(r, 2)
  r.players[1].hand[0].value = '7'
  assert.throws(() => play(r, 1))
  const s = game('president', 4, { interrupt: 'cutter', cutMatch: 'rank' })
  hands(s, '6 4', '6 8', '6 5', '6 9')
  play(s, 0)
  play(s, 2)
  assert.equal(s.turn, 3)
})
test('Tilt et 8 américain · saut à 2, 3 et 4, pioche indépendante ou cumulée', () => {
  for (const [key, pause, draw] of [
    ['prisme', 'pause', 'draw'],
    ['huit', 'pause', 'double'],
  ]) {
    for (const n of [2, 3, 4])
      for (const dir of [1, -1])
        for (const kind of ['pause', 'draw', 'both']) {
          const r = game(key, n)
          const card = r.players[0].hand[0]
          Object.assign(card, {
            actionId: kind === 'pause' ? pause : draw,
            symbol: r.pile[0].symbol,
            type: 'action',
          })
          if (kind === 'both')
            r.cfg.rules
              .find((rule) => rule.then.some((s) => s.op === 'nextDraw'))
              .then.push({ op: 'skip' })
          r.direction = dir
          play(r, 0)
          assert.equal(r.turn, (n + (kind === 'draw' ? 1 : 2) * dir) % n)
          assert.equal(r.players[(n + dir) % n].hand.length, kind === 'pause' ? 7 : 9)
        }
  }
})
test('Passer une fois, se retirer du pli, de la manche ou déclarer forfait', () => {
  for (const mode of ['turn', 'round', 'hand', 'forfeit']) {
    const r = game('president', 4, { pass: mode })
    hands(r, '5 6', '7 8', '9 10', 'V D')
    play(r, 0)
    pass(r)
    if (mode === 'forfeit') {
      assert.equal(r.phase, 'finished')
      assert.equal(r.winner, 'J0 et J2 et J3')
      continue
    }
    play(r, 2)
    if (mode === 'hand') {
      pass(r)
      assert.throws(() => play(r, 1))
      assert.equal(r.turn, 0)
      pass(r)
      assert.equal(r.phase, 'finished')
      assert.deepEqual(
        r.players.map((p) => p.place),
        [2, 4, 1, 3],
      )
      deal(r)
      assert.ok(r.players.every((p) => !p.folded && !p.place))
    } else {
      pass(r)
      pass(r)
      if (mode === 'turn') {
        assert.equal(r.turn, 1)
        pass(r)
      }
      assert.equal(r.turn, 2)
      assert.deepEqual(r.pile, [])
    }
  }
})
test('Poker · se coucher exclut de l’échange et du pot, y compris au tour suivant', () => {
  const r = game('poker', 3)
  const move = (command) => act(r, r.players[r.turn], { action: 'move', command })
  move('fold')
  move('check')
  move('check')
  assert.equal(r.turn, 1)
  move('swap')
  move('swap')
  assert.equal(r.turn, 1)
  move('open')
  move('fold')
  assert.equal(r.phase, 'finished')
  assert.equal(r.winner, 'J1')
  assert.deepEqual(
    r.players.map((p) => p.tokens),
    [95, 110, 95],
  )
})
test('Les réglages passent par un fichier de jeu, les choix inconnus sont refusés', () => {
  const cfg = {
    ...presets.president,
    interrupt: 'origin',
    cutMatch: 'rank',
    selfCut: true,
    pass: 'hand',
  }
  const file = pack({ key: 'president', cfg })
  assert.deepEqual(unpack(file).cfg, JSON.parse(JSON.stringify(cfg)))
  for (const bad of [
    { interrupt: '?' },
    { cutMatch: '?' },
    { selfCut: 'true' },
    { pass: '?' },
    { turns: false },
  ])
    assert.throws(() => settings('libre', { ...cfg, ...bad }))
})
test('Le 2 ne se substitue pas à la réponse imposée mais ferme dès le premier saut', () => {
  const r = game('president', 4)
  hands(r, '5 7', '5 10', '2 D', '2 3')
  play(r, 0)
  play(r, 1)
  assert.equal(r.turn, 3)
  assert.equal(r.matchOnly, false)
  play(r, 3)
  assert.equal(r.turn, 3)
  play(r, 3)
  assert.equal(r.turn, 0)
})
test('Président · un triple posé en une fois ne bloque pas la valeur', () => {
  const r = game('president', 3)
  hands(r, '5 5 5 7', '6 6 6 3', '8 9')
  play(r, 0, 3)
  assert.equal(r.matchOnly, false)
  play(r, 1, 3)
  assert.equal(r.turn, 2)
})
test('Une coupe conserve les effets, leur cible dépend de la reprise, et une autre action ne coupe pas', () => {
  for (const mode of ['origin', 'cutter']) {
    const r = cutGame(mode)
    for (const [i, p] of r.players.entries())
      Object.assign(p.hand[0], {
        type: 'action',
        value: 'Bonus',
        actionId: i === 2 ? 'reverse' : 'draw',
      })
    play(r, 0)
    assert.equal(r.players[1].hand.length, 4)
    assert.throws(() => play(r, 2))
    r.players[2].hand[0].actionId = 'draw'
    play(r, 2)
    const target = mode === 'origin' ? 1 : 3
    assert.equal(r.turn, target)
    assert.equal(r.players[target].hand.length, target === 1 ? 6 : 4)
  }
})
test('Une coupe attend le choix de couleur et respecte la reprise initiale', () => {
  const r = cutGame('origin')
  for (const p of r.players) Object.assign(p.hand[0], { type: 'wild', actionId: 'free', symbol: '' })
  play(r, 0)
  assert.throws(() => play(r, 2))
  act(r, r.players[0], { action: 'color', value: 'Bleu' })
  play(r, 2)
  assert.equal(r.turn, 2)
  act(r, r.players[2], { action: 'color', value: 'Vert' })
  assert.equal(r.turn, 1)
  assert.equal(r.color, 'Vert')
})
test('Un saut de tour dans une phase saute bien le suivant même si le coup ne contient pas déjà « suivant »', () => {
  for (const ops of [['skip'], ['next', 'skip'], ['skip', 'next']]) {
    const r = game('president', 4, {
      rules: [],
      phases: [
        {
          id: 'p',
          name: 'Phase',
          normal: false,
          moves: [
            { id: 'm', name: 'Saut', event: 'play', when: 'always', steps: ops.map((op) => ({ op })) },
          ],
        },
      ],
    })
    act(r, r.players[0], { action: 'move', command: 'm' })
    assert.equal(r.turn, 2, ops.join(' '))
  }
})
test('Passer une fois ne vide pas la défausse quand une carte fait sauter le tour adverse', () => {
  const r = game('prisme', 2, { pass: 'turn' })
  Object.assign(r.players[0].hand[0], { actionId: 'pause', symbol: r.pile[0].symbol })
  play(r, 0)
  assert.equal(r.turn, 0)
  assert.equal(r.pile.length, 1)
})
test('Le forfait en équipe donne la victoire aux adversaires uniquement', () => {
  const r = game('prisme', 4, { pass: 'forfeit', teamFormat: '2v2' })
  pass(r)
  assert.equal(r.winner, 'J1 et J3')
})
