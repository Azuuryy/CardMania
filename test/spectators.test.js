import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { presets } from '../public/games.js'
import { sandbox } from '../public/table.js'
import { layout, seat } from '../public/scene/layout.js'

test('Les huit places restent distinctes sur un téléphone en spectateur', () => {
  const box = layout({ width: 320, height: 516, players: 9, me: -1 })
  const seats = Array.from({ length: 8 }, (_, i) => seat(box, i))
  for (const a of seats)
    for (const b of seats) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 60)
})
import { read, status, details, buttons, calls } from '../public/scene/center.js'

test('Les 16 tables peuvent être regardées sans avoir de siège', () => {
  for (const [key, cfg] of Object.entries(presets)) {
    const view = sandbox(cfg, key).view()
    const m = read({ ...view, me: -1, hand: [], code: 'ABCDEF' }, [])
    assert.equal(m.mine, false, key)
    assert.equal(m.playable, false, key)
    assert.deepEqual(m.ops, [], key)
    assert.doesNotMatch(status(m).text + details(m), /undefined|À toi de jouer/, key)
    assert.doesNotMatch(buttons(m, []) + calls(m), /button/, key)
  }
})

test(
  'Un spectateur ne reçoit pas les mains partagées et ne peut pas modifier la partie',
  { timeout: 12000 },
  async (t) => {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', CARDMANIA_DB: ':memory:' },
    })
    const peers = []
    t.after(() => {
      for (const ws of peers) ws.terminate()
      server.kill()
    })
    const [line] = await once(server.stdout, 'data')
    const url = 'ws://127.0.0.1:' + line.toString().trim().split(' ').at(-1) + '/ws'
    async function connect() {
      const ws = new WebSocket(url)
      peers.push(ws)
      await once(ws, 'open')
      return ws
    }
    async function request(ws, cmd, matches = () => true) {
      return new Promise((resolve) => {
        const receive = (raw) => {
          const msg = JSON.parse(raw)
          if (msg.session || (msg.room && !matches(msg.room))) return
          ws.off('message', receive)
          resolve(msg)
        }
        ws.on('message', receive)
        ws.send(JSON.stringify(cmd))
      })
    }
    const host = await connect()
    let { room } = await request(host, {
      op: 'create',
      name: 'Hôte',
      key: 'prisme',
      cfg: { ...presets.prisme, teamFormat: '2v2', shareHands: true },
    })
    const code = room.code
    for (let i = 1; i < 4; i++) {
      const guest = await connect()
      ;({ room } = await request(guest, { op: 'join', code, name: 'Ami ' + i }))
    }
    const watcher = await connect()
    const full = await request(watcher, { op: 'join', code, name: 'Public' })
    assert.equal(full.room.me, -1)
    assert.equal(full.room.revision, room.revision)
    assert.match((await request(watcher, { op: 'sit', revision: room.revision })).error, /places/)
    const observed = once(watcher, 'message')
    const started = await request(
      host,
      { op: 'start', revision: room.revision },
      (r) => r.phase === 'playing',
    )
    assert.ok(started.room.players.some((p) => p.shared?.length))
    const view = JSON.parse((await observed)[0]).room
    assert.equal(view.me, -1)
    assert.deepEqual(view.hand, [])
    assert.equal(view.players.length, 4)
    assert.ok(view.players.every((p) => p.count === 7 && !p.shared && !p.hand && !p.token))
    for (const op of ['act', 'team', 'lobby', 'back', 'start', 'sit', 'bot']) {
      const result = await request(watcher, { op, action: 'draw', revision: view.revision })
      assert.ok(result.error, op)
    }
    const left = await request(watcher, { op: 'leave' })
    assert.ok(left.left)
    const after = await request(
      host,
      { op: 'act', action: 'draw', revision: view.revision },
      (r) => r.revision > view.revision,
    )
    assert.equal(after.room.phase, 'playing')
    assert.equal(after.room.hand.length, 8)
    const lobby = await request(host, { op: 'lobby', revision: after.room.revision })
    const transfer = await request(host, { op: 'watch', successor: 1, revision: lobby.room.revision })
    assert.equal(transfer.room.me, -1)
    assert.equal(transfer.room.players[0].host, true)
    const invalid = await request(host, { op: 'sit', team: 1, revision: transfer.room.revision })
    assert.match(invalid.error, /Équipe complète/)
    const sat = await request(host, { op: 'sit', team: 0, revision: transfer.room.revision })
    assert.equal(sat.room.me, 3)
    assert.equal(sat.room.players[sat.room.me].host, false)
    assert.equal(sat.room.players[sat.room.me].team, started.room.players[0].team)
  },
)
