import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { openSettings } from '../settings.js'

async function serve(t, filename = ':memory:') {
  const store = openSettings(filename)
  const server = createServer(store.handle)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const url = origin + '/api/settings'
  const stop = async () => {
    if (!server.listening) return
    const closed = once(server, 'close')
    server.close()
    await closed
    store.close()
  }
  t.after(stop)
  return {
    stop,
    get: (cookie = '') => fetch(url, { headers: { cookie } }),
    patch: (cookie, data, headers = {}) =>
      fetch(url, {
        method: 'PATCH',
        headers: { cookie, origin, 'content-type': 'application/json', ...headers },
        body: typeof data === 'string' ? data : JSON.stringify(data),
      }),
  }
}
async function guest(server) {
  const response = await server.get()
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {})
  const cookie = response.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly; SameSite=Lax/)
  return cookie.split(';')[0]
}

test('SQLite survives a restart and isolates two browsers sharing a name', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'cardmania-settings-'))
  const filename = join(dir, 'data', 'settings.sqlite')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const first = await serve(t, filename)
  const a = await guest(first)
  const b = await guest(first)
  assert.notEqual(a, b)
  const profile = { name: "D'Artagnan <3", avatar: 0 }
  assert.equal(
    (await first.patch(a, { profile, sound: false, music: true, musicVolume: 12, effectsVolume: 0 }))
      .status,
    204,
  )
  assert.equal((await first.patch(b, { profile, sound: true })).status, 204)
  await Promise.all([first.patch(a, { handOrder: 'rank' }), first.patch(a, { motion: 'full' })])
  assert.equal((await first.patch(a, { musicTrack: 'terrasse' })).status, 204)
  assert.equal((await first.patch(b, { musicTrack: 'playlist' })).status, 204)
  await first.stop()
  const file = readFileSync(filename)
  assert.equal(file.subarray(0, 15).toString(), 'SQLite format 3')
  assert.equal(file.includes(a.split('=')[1]), false)
  const second = await serve(t, filename)
  assert.deepEqual(await (await second.get(a)).json(), {
    profile,
    sound: false,
    music: true,
    musicTrack: 'terrasse',
    musicVolume: 12,
    effectsVolume: 0,
    handOrder: 'rank',
    motion: 'full',
  })
  assert.deepEqual(await (await second.get(b)).json(), { profile, sound: true, musicTrack: 'playlist' })
  await second.stop()
})

test('Only bounded same-origin preference updates are accepted', async (t) => {
  const server = await serve(t)
  const cookie = await guest(server)
  const data = { sound: false }
  assert.equal((await server.patch('', data)).status, 403)
  assert.equal((await server.patch(cookie, data, { origin: 'https://other.invalid' })).status, 403)
  assert.equal((await server.patch(cookie, data, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await server.patch(cookie, 'x'.repeat(2049))).status, 413)
  for (const patch of [
    [],
    null,
    {},
    '{',
    { games: [], ...data },
    { seat: 'test' },
    { sound: 1 },
    { music: 'true' },
    { musicTrack: '../other' },
    { musicTrack: ['minuit'] },
    { effectsVolume: 101 },
    { musicVolume: -1 },
    { musicVolume: 0.5 },
    { motionNotice: 1 },
    { profile: { name: ' ', avatar: 1 } },
    { profile: { name: 'user', avatar: 6 } },
    { profile: { name: 'user', avatar: 1, seat: 'abc' } },
    { tableTheme: 'wat' },
    { handOrder: [1, 2] },
    { motion: 'unknown' },
    '{"__proto__":{}}',
  ])
    assert.equal((await server.patch(cookie, patch)).status, 400)
  assert.deepEqual(await (await server.get(cookie)).json(), {})
})
