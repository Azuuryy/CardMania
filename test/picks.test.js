import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { presets } from '../public/games.js'

test(
  'Le coéquipier voit la carte choisie, les autres seulement combien, et à son tour uniquement',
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
      const u = { ws: new WebSocket(url), errors: [] }
      users.push(u)
      u.ws.on('message', (raw) => {
        const msg = JSON.parse(raw)
        if (msg.error) u.errors.push(msg.error)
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
    const cfg = { ...presets.prisme, teamFormat: '2v2', shareHands: true }
    const host = await user({ op: 'create', name: 'Hôte', key: 'prisme', cfg })
    const { code } = host.room
    for (let i = 1; i < 4; i++) await user({ op: 'join', code, name: 'Ami ' + i })
    const watcher = await user({ op: 'join', code, name: 'Public' })
    await host.until((r) => r.players.length === 4)
    host.send({ op: 'start' })
    for (const u of users) await u.until((r) => r.phase === 'playing')

    const { turn, revision } = host.room
    const active = users[turn]
    const mate = users.findIndex((u, i) => i !== turn && active.room.players[i]?.shared)
    const foe = [0, 1, 2, 3].find((i) => i !== turn && i !== mate)
    const seen = (u) => u.room.players[turn].picked
    const [a, b] = active.room.hand.map((c) => c.id)
    assert.deepEqual(seen(users[mate]), [])
    assert.equal(seen(users[foe]), 0)

    // Unknown cards are dropped, and the round itself does not change.
    active.send({ op: 'pick', ids: [a, b, 99999] })
    await users[mate].until((r) => r.players[turn].picked.length === 2)
    await users[foe].until((r) => r.players[turn].picked === 2)
    await watcher.until((r) => r.players[turn].picked === 2)
    assert.deepEqual(seen(users[mate]).sort(), [a, b].sort())
    assert.equal(users[foe].room.revision, revision)

    // Someone waiting for their turn shows nothing. The public cannot choose.
    users[foe].send({ op: 'pick', ids: [users[foe].room.hand[0].id] })
    watcher.send({ op: 'pick', ids: [a] })
    active.send({ op: 'pick', ids: [a] })
    await users[mate].until((r) => r.players[turn].picked.length === 1)
    assert.equal(users[mate].room.players[foe].picked, 0)

    // The choice ends with the turn.
    active.send({ op: 'act', action: 'draw' })
    await users[mate].until((r) => r.revision > revision)
    if (users[mate].room.turn !== turn) assert.deepEqual(seen(users[mate]), [])
    active.send({ op: 'pick', ids: [] })
    active.send({ op: 'pick', ids: 'oops' })
    active.send({ op: 'chat', text: 'fin' })
    await users[foe].until((r) => r.chat.length)
    assert.equal(seen(users[foe]), 0)
    assert.deepEqual(
      users.flatMap((u) => u.errors),
      [],
    )
  },
)
