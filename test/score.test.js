import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { settings, deal, act, botMove } from '../game.js'
import { presets, blank } from '../public/games.js'
import { limit, joinTeam } from '../public/teams.js'
import { gains, settle, rotate, standings, unit, objective, renew } from '../public/score.js'

const names = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Flo']
function table(key, n, changes = {}) {
  const cfg = settings(key, { ...presets[key], ...changes })
  const r = { phase: 'lobby', cfg, players: [] }
  for (let i = 0; i < (n ?? limit(cfg)); i++) {
    const p = { name: names[i], bot: true }
    joinTeam(r, p)
    r.players.push(p)
  }
  deal(r)
  return r
}
function finish(r) {
  for (let i = 0; i < 4000 && r.phase === 'playing'; i++) botMove(r)
  assert.equal(r.phase, 'finished')
  return r
}
const sum = (list) => list.reduce((a, b) => a + b, 0)

test('Tarot · la mise passe du camp battu au camp gagnant', () => {
  for (const n of [3, 4, 5]) {
    const r = finish(table('tarot', n))
    const { seats, stake, made, points, goal } = r.account
    const list = gains(r),
      sign = made ? 1 : -1
    assert.equal(made, points >= goal)
    assert.ok(seats.includes(r.taker))
    assert.equal(sum(list), 0)
    list.forEach((v, i) => seats.includes(i) || assert.equal(v, -sign * stake))
    // With a partner, the taker carries twice as much.
    const rest = n - seats.length
    assert.equal(list[r.taker], sign * stake * (seats.length > 1 ? rest - 1 : rest))
    assert.deepEqual(
      r.champs,
      r.players.map((_, i) => i).filter((i) => seats.includes(i) === made),
    )
  }
})
test('Belote · chaque joueur reçoit le score de son équipe, un contrat chuté le donne en face', () => {
  const r = finish(table('belote'))
  const all = sum(r.account.totals)
  const taking = r.players[r.taker].team
  for (const made of [true, false]) {
    r.account.made = made
    const list = gains(r)
    r.players.forEach((p, i) =>
      assert.equal(list[i], made ? r.account.totals[p.team] : p.team === taking ? 0 : all),
    )
  }
})
test('Jetons, places et victoires ont chacun leur décompte', () => {
  const poker = finish(table('poker', 3))
  assert.equal(unit(poker.cfg), 'Jetons')
  assert.deepEqual(
    gains(poker),
    poker.players.map((p) => p.tokens - 100),
  )
  const president = finish(table('president', 4))
  assert.equal(unit(president.cfg), 'Points')
  assert.deepEqual(
    gains(president),
    president.players.map((p) => 4 - p.place),
  )
  const tilt = finish(table('prisme', 3))
  assert.equal(unit(tilt.cfg), 'Victoires')
  assert.deepEqual(
    gains(tilt),
    tilt.players.map((p) => Number(p.name === tilt.winner)),
  )
})
test('Les 16 jeux donnent un nombre entier à chacun', () => {
  for (const key of Object.keys(presets)) {
    const r = table(key, presets[key].teamFormat ? undefined : Math.max(2, presets[key].min))
    r.phase = 'finished'
    assert.ok(gains(r).every(Number.isInteger), key)
  }
})
test('Une manche est comptée une seule fois puis le joueur suivant commence', () => {
  const r = finish(table('tarot', 4))
  settle(r)
  const first = r.players.map((p) => p.total)
  settle(r)
  assert.deepEqual(
    r.players.map((p) => p.total),
    first,
  )
  assert.equal(r.round, 1)
  rotate(r)
  deal(r)
  assert.deepEqual(
    r.players.map((p) => p.name),
    ['Bob', 'Cleo', 'Dan', 'Ana'],
  )
  assert.equal(r.gains, null)
  assert.equal(r.account, null)
  finish(r)
  settle(r)
  assert.equal(r.round, 2)
  const ana = r.players[3]
  assert.equal(ana.total, first[0] + ana.gain)
})
test('La partie s’arrête au score choisi, sauf égalité en tête', () => {
  const play = (winAt, totals, gain = totals.map(() => 0)) => {
    const r = {
      cfg: { ...presets.prisme, winAt },
      phase: 'finished',
      round: 3,
      champs: gain.flatMap((v, i) => (v ? [i] : [])),
      players: totals.map((total, i) => ({ name: names[i], total })),
    }
    settle(r)
    return r
  }
  assert.equal(play(undefined, [50, 0], [1, 0]).final, null)
  assert.equal(play(0, [50, 0], [1, 0]).final, null)
  assert.equal(play(5, [3, 0], [1, 0]).final, null)
  assert.deepEqual(play(5, [0, 4], [0, 1]).final, [1])
  // Beyond the goal, the best total wins. A tie asks for one more round.
  assert.deepEqual(play(5, [6, 7]).final, [1])
  assert.equal(play(5, [7, 7]).final, null)
  const over = play(5, [0, 4], [0, 1])
  renew(over)
  assert.equal(over.round, 0)
  assert.equal(over.final, null)
  assert.deepEqual(
    over.players.map((p) => p.total),
    [0, 0],
  )
  const going = play(5, [3, 0], [1, 0])
  renew(going)
  assert.equal(going.players[0].total, 4)
  const belote = finish(table('belote'))
  belote.cfg.winAt = 50
  settle(belote)
  assert.equal(belote.final.length, 2)
  assert.equal(belote.players[belote.final[0]].team, belote.players[belote.final[1]].team)
})
test('Le score à atteindre se valide et s’écrit dans l’unité du jeu', () => {
  const ok = (winAt) => settings('prisme', { ...presets.prisme, winAt })
  for (const v of [undefined, 0, 1, 100000]) ok(v)
  for (const v of [-1, 1.5, 100001, '5', null]) assert.throws(() => ok(v), /score à atteindre/)
  assert.equal(objective(presets.prisme), '')
  assert.equal(objective({ ...presets.prisme, winAt: 1 }), '1 victoire')
  assert.equal(objective({ ...presets.prisme, winAt: 5 }), '5 victoires')
  assert.equal(objective({ ...presets.poker, winAt: 200 }), '200 jetons')
  assert.match(objective(presets.belote), /^1.000 points$/)
})
test('La feuille de score regroupe les équipes et classe par total', () => {
  const solo = {
    cfg: presets.prisme,
    players: [3, 9, 5].map((total, i) => ({ name: names[i], total, gain: i })),
  }
  assert.deepEqual(
    standings(solo).map((row) => [row.seats, row.gain, row.total]),
    [
      [[1], 1, 9],
      [[2], 2, 5],
      [[0], 0, 3],
    ],
  )
  const r = finish(table('belote'))
  settle(r)
  const rows = standings(r)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.flatMap((row) => row.seats).sort(), [0, 1, 2, 3])
  for (const row of rows) for (const i of row.seats) assert.equal(r.players[i].total, row.total)
})

test(
  'En ligne, les manches s’additionnent et le retour au salon repart de zéro',
  { timeout: 12000 },
  async (t) => {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', CARDMANIA_DB: ':memory:' },
    })
    const users = []
    t.after(() => {
      for (const u of users) u.ws.terminate()
      server.kill()
    })
    const [line] = await once(server.stdout, 'data')
    const url = 'ws://127.0.0.1:' + line.toString().trim().split(' ').at(-1) + '/ws'
    async function user(first) {
      const u = { ws: new WebSocket(url) }
      users.push(u)
      u.ws.on('message', (raw) => {
        const msg = JSON.parse(raw)
        if (msg.room) u.room = msg.room
        u.wake?.()
      })
      u.send = (msg) => u.ws.send(JSON.stringify({ revision: u.room?.revision, ...msg }))
      u.until = async (ok) => {
        while (!u.room || !ok(u.room)) await new Promise((resolve) => (u.wake = resolve))
        return u.room
      }
      await once(u.ws, 'open')
      u.send(first)
      await u.until(() => true)
      return u
    }
    const host = await user({ op: 'create', name: 'Hôte', key: 'blackjack', cfg: presets.blackjack })
    const friend = await user({ op: 'join', code: host.room.code, name: 'Ami' })
    const both = (ok) => Promise.all(users.map((u) => u.until(ok)))
    const total = (name) => host.room.players.find((p) => p.name === name)
    const before = { Hôte: 0, Ami: 0 }
    await both((r) => r.players.length === 2)
    for (const round of [1, 2]) {
      host.send({ op: 'start' })
      await both((r) => r.phase === 'playing')
      // The friend opens the second round.
      assert.equal(host.room.players[0].name, round === 1 ? 'Hôte' : 'Ami')
      while (host.room.phase === 'playing') {
        const active = users.find((u) => u.room.me === u.room.turn)
        const { revision } = active.room
        active.send({ op: 'act', action: 'move', command: 'stand', slot: 0, ids: [] })
        await both((r) => r.revision > revision)
      }
      assert.equal(host.room.round, round)
      for (const name in before) {
        const p = total(name)
        assert.equal(p.gain, p.tokens - 100)
        assert.equal(p.total, before[name] + p.gain)
        before[name] = p.total
      }
    }
    friend.send({ op: 'back' })
    await both((r) => r.phase === 'lobby')
    assert.equal(host.room.round, 0)
    assert.deepEqual(
      host.room.players.map((p) => p.total),
      [0, 0],
    )
    // The opener wins each of these rounds: 1 to 0, 1 all, then 2 to 1 ends the game.
    const win = {
      name: 'Première carte',
      on: 'play',
      any: false,
      off: false,
      when: [{ test: 'left', value: 4 }],
      then: [{ op: 'win' }],
    }
    const cfg = { ...blank, title: 'Course', min: 2, rules: [win], winAt: 2 }
    host.send({ op: 'config', key: 'prisme', cfg })
    await both((r) => r.cfg.winAt === 2)
    for (const round of [1, 2, 3, 1]) {
      host.send({ op: 'start' })
      await both((r) => r.phase === 'playing')
      assert.equal(host.room.final, null)
      const active = users.find((u) => u.room.me === u.room.turn)
      active.send({ op: 'act', action: 'play', ids: [active.room.hand[0].id] })
      await both((r) => r.phase === 'finished')
      assert.equal(host.room.round, round)
      assert.deepEqual(host.room.final, round === 3 ? [active.room.me] : null)
    }
    assert.equal(
      host.room.players.reduce((n, p) => n + p.total, 0),
      1,
    )
  },
)
