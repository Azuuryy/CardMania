import test from 'node:test'
import assert from 'node:assert/strict'
import { settings, deal, act } from '../game.js'
import { presets } from '../public/games.js'
import {
  formats,
  limit,
  spaces,
  joinTeam,
  changeTeam,
  sharedHand,
  leaders,
  available,
  possible,
} from '../public/teams.js'
import { blocked } from '../public/rules.js'
import { ordered } from '../public/desk.js'

function lobby(teamFormat = '2v2', key = 'prisme', n) {
  const cfg = settings(key, { ...presets[key], teamFormat, shareHands: true })
  const r = { phase: 'lobby', cfg, players: [] }
  for (let i = 0; i < (n ?? limit(cfg)); i++) {
    const p = { name: 'J' + i }
    joinTeam(r, p)
    r.players.push(p)
  }
  r.host = r.players[0]
  return r
}
test('Équipes complètes et nombre exact de joueurs pour chaque format', () => {
  for (const mode of formats) {
    const r = lobby(mode)
    const last = r.players.pop()
    assert.throws(() => deal(r))
    r.players.push(last)
    assert.ok(spaces(r).every((n) => n === 0))
    deal(r)
    assert.deepEqual(
      r.players.map((p) => p.team),
      r.players.map((_, i) => i % mode.split('v').length),
    )
    assert.throws(() => changeTeam(r, r.host, { index: 0, team: 1, swap: 1 }))
  }
  for (const invalid of [
    { teamFormat: '1v7' },
    { teamFormat: 'solo', shareHands: true },
    { teamFormat: '3v3', max: 5 },
    { teamFormat: '2v2', shareHands: 'oui' },
  ]) {
    assert.throws(() => settings('prisme', { ...presets.prisme, ...invalid }))
  }
  assert.throws(() => settings('kems', { ...presets.kems, teamFormat: 'solo' }))
})
test('Les invités peuvent changer de place libre, seul l’hôte échange deux joueurs', () => {
  const r = lobby('2v2', 'prisme', 3)
  const guest = r.players[2]
  assert.throws(() => changeTeam(r, guest, { index: 0, team: 1 }))
  changeTeam(r, guest, { index: 2, team: 1 })
  assert.throws(() => changeTeam(r, r.host, { index: 0, team: 1 }))
  assert.throws(() => changeTeam(r, guest, { index: 2, team: 0, swap: 0 }))
  changeTeam(r, r.host, { index: 2, team: 0, swap: 0 })
  assert.deepEqual(
    r.players.map((p) => p.team),
    [1, 1, 0],
  )
})
test('Partage entre alliés seulement, jamais à l’aveugle ni après la manche', () => {
  const r = lobby('2v2v2')
  deal(r)
  for (const me of r.players)
    for (const p of r.players)
      assert.equal(sharedHand(r, me, p), p !== me && me.team === p.team ? p.hand : undefined)
  r.cfg.shareHands = false
  assert.equal(sharedHand(r, r.host, r.players[3]), undefined)
  r.cfg.shareHands = true
  r.board = { blind: true }
  assert.equal(sharedHand(r, r.host, r.players[3]), undefined)
  r.board = null
  r.phase = 'finished'
  assert.equal(sharedHand(r, r.host, r.players[3]), undefined)
})
test('Une victoire directe inclut tous les coéquipiers et le score additionne leurs points', () => {
  const r = lobby('3v3')
  changeTeam(r, r.host, { index: 1, team: 0, swap: 2 })
  deal(r)
  const points = [3, 3, 7, 0, 3, 0]
  assert.deepEqual(
    leaders(r, (q) => points[r.players.indexOf(q)]).map((p) => p.name),
    ['J0', 'J1', 'J4'],
  )
  r.host.hand = [{ ...r.pile[0], id: 99 }]
  act(r, r.host, { action: 'play', ids: [99] })
  assert.equal(r.winner, 'J0 et J1 et J4')
})
test('Kems et belote suivent les groupes du salon même entre voisins', () => {
  const k = lobby('2v2', 'kems')
  changeTeam(k, k.host, { index: 1, team: 0, swap: 2 })
  deal(k)
  k.players[1].hand.forEach((c) => (c.value = '8'))
  act(k, k.host, { action: 'move', command: 'signal' })
  assert.equal(k.winner, 'J0 et J1')
  const r = lobby('2v2', 'belote')
  changeTeam(r, r.host, { index: 1, team: 0, swap: 2 })
  deal(r)
  r.pile = [{ owner: 1, symbol: '♠', type: 'normal', rank: 4 }]
  const c = { type: 'normal', symbol: '♥' }
  r.host.hand = [c, { type: 'trump', symbol: '♦' }]
  assert.equal(blocked(r, r.host, [c]), undefined)
  r.pile[0].owner = 2
  assert.match(blocked(r, r.host, [c]), /Couper/)
})
test('Un tri personnel respecte les arrivées et ne modifie pas la main du serveur', () => {
  const cards = [1, 3, 5, 7].map((id) => ({ id }))
  assert.deepEqual(
    ordered(cards, [3, 2, 1]).map((c) => c.id),
    [3, 1, 5, 7],
  )
  assert.deepEqual(
    cards.map((c) => c.id),
    [1, 3, 5, 7],
  )
})

test('Un jeu peut limiter les formats proposés sans oublier ceux qui ne tiennent plus', () => {
  const c = { ...presets.prisme, teamFormats: ['2v2', '4v4'], teamFormat: '2v2' }
  assert.deepEqual(Object.keys(available(c)), ['2v2', '4v4'])
  assert.deepEqual(Object.keys(available({ ...c, max: 5 })), ['2v2'])
  assert.deepEqual(possible({ ...c, max: 5 }), ['solo', '2v2'])
  assert.deepEqual(available({ ...c, teamFormats: undefined }), available(presets.prisme))
  assert.doesNotThrow(() => settings('prisme', c))
  assert.throws(() => settings('prisme', { ...c, teamFormat: 'solo' }), /format/i)
  for (const bad of [[], ['9v9'], ['2v2', '2v2'], 'solo', null])
    assert.throws(() => settings('prisme', { ...c, teamFormats: bad }), /format/i)
})
