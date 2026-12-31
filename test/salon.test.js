import test from 'node:test'
import assert from 'node:assert/strict'
import { presets } from '../public/games.js'
import { settings } from '../game.js'
import { lobbySeats } from '../public/scene/lobby.js'

const room = (cfg, teams, me = 0) => ({
  cfg,
  me,
  players: teams.map((team, i) => ({ name: 'J' + i, team })),
})
const none = undefined
test('Le joueur local est en bas et les autres suivent l’ordre du jeu', () => {
  const list = lobbySeats(room(presets.prisme, [none, none, none], 1))
  assert.deepEqual(
    list.map((s) => s.i),
    [1, 2, undefined, 0],
  )
  assert.ok(list[2].free)
})
test('Une seule place libre suffit, deux quand on est seul, aucune quand c’est complet', () => {
  const free = (n, cfg = presets.prisme) =>
    lobbySeats(room(cfg, Array(n).fill(none))).filter((s) => s.free).length
  assert.equal(free(1), 2)
  assert.equal(free(1, null), 2)
  assert.equal(free(7), 1)
  assert.equal(free(8), 0)
  assert.equal(free(1, { ...presets.prisme, min: 1, max: 1 }), 0)
})
test('Les équipes alternent autour de la table avec leurs places libres', () => {
  const cfg = { ...presets.prisme, teamFormat: '2v2' }
  const list = lobbySeats(room(cfg, [0, 0, 1]))
  assert.deepEqual(
    list.map((s) => [s.team, s.i ?? 'libre']),
    [
      [0, 0],
      [1, 2],
      [0, 1],
      [1, 'libre'],
    ],
  )
  assert.equal(lobbySeats(room({ ...cfg, teamFormat: '2v2v2v2' }, [3])).length, 8)
})
test('Passer un jeu en solo garde le réglage des mains partagées pour les formats en équipe', () => {
  const cfg = { ...presets.prisme, shareHands: true, teamFormat: 'solo' }
  assert.doesNotThrow(() => settings('prisme', { ...cfg, teamFormats: ['solo', '2v2'] }))
  assert.throws(() => settings('prisme', { ...cfg, teamFormats: ['solo'] }), /équipes/)
  assert.throws(() => settings('prisme', cfg), /équipes/)
})
