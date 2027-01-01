import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

// While a deployment switches servers, a proxy must not remember that a new file was missing.
test('Un fichier introuvable n’est jamais gardé en cache', { timeout: 8000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', CARDMANIA_DB: ':memory:' },
  })
  t.after(() => server.kill())
  const [line] = await once(server.stdout, 'data')
  const url = 'http://127.0.0.1:' + line.toString().trim().split(' ').at(-1)
  const missing = await fetch(url + '/bientot.js')
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('cache-control'), 'no-store')
  const present = await fetch(url + '/score.js')
  assert.equal(present.status, 200)
  assert.equal(present.headers.get('cache-control'), 'no-store')
})
