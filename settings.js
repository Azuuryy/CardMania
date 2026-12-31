import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { validTrack } from './public/music.js'

const volume = (v) => Number.isInteger(v) && v >= 0 && v <= 100
const fields = {
  profile: (p) =>
    p &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 18 &&
    Number.isInteger(p.avatar) &&
    p.avatar >= 0 &&
    p.avatar < 6 &&
    Object.keys(p).length === 2,
  sound: (v) => typeof v === 'boolean',
  music: (v) => typeof v === 'boolean',
  musicTrack: validTrack,
  musicVolume: volume,
  effectsVolume: volume,
  motion: (v) => ['system', 'full', 'reduced'].includes(v),
  motionNotice: (v) => v === true,
  tableTheme: (v) => ['club', 'walnut', 'ember', 'pop', 'orbit'].includes(v),
  handOrder: (v) => ['', 'rank', 'suit'].includes(v),
}

function valid(patch) {
  return (
    patch &&
    typeof patch === 'object' &&
    !Array.isArray(patch) &&
    Object.keys(patch).length > 0 &&
    Object.entries(patch).every(([key, value]) => Object.hasOwn(fields, key) && fields[key](value))
  )
}

// A browser owns its preferences independently of the public player name or a room seat.
export function openSettings(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA busy_timeout = 1000;
    CREATE TABLE IF NOT EXISTS preferences (
      browser TEXT PRIMARY KEY,
      settings TEXT NOT NULL CHECK (json_valid(settings))
    ) STRICT;
  `)
  const read = db.prepare('SELECT settings FROM preferences WHERE browser = ?')
  // An atomic partial update preserves changes made in other tabs.
  const write = db.prepare(`
    INSERT INTO preferences(browser, settings) VALUES (?, ?)
    ON CONFLICT(browser) DO UPDATE SET settings = json_patch(preferences.settings, excluded.settings)
  `)

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    const { host, origin, cookie = '' } = req.headers
    const secure =
      process.env.NODE_ENV === 'production' && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
    const name = secure ? '__Host-cm-settings' : 'cm-settings'
    const token = cookie
      .split(/;\s*/)
      .find((c) => c.startsWith(name + '='))
      ?.slice(name.length + 1)
    const known = /^[a-f0-9]{64}$/.test(token)
    const id = known ? token : randomBytes(32).toString('hex')
    const hash = createHash('sha256').update(id).digest('hex')
    try {
      if (req.method === 'GET') {
        const row = read.get(hash)
        res.setHeader(
          'Set-Cookie',
          name +
            '=' +
            id +
            '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax' +
            (secure ? '; Secure' : ''),
        )
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(row?.settings ?? '{}')
      }
      if (req.method !== 'PATCH') return res.writeHead(405, { Allow: 'GET, PATCH' }).end()
      if (!known || (origin !== 'https://' + host && (secure || origin !== 'http://' + host)))
        return res.writeHead(403).end()
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
        return res.writeHead(415).end()
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 2048) return res.writeHead(413).end()
        chunks.push(chunk)
      }
      let patch
      try {
        patch = JSON.parse(Buffer.concat(chunks).toString())
      } catch {
        return res.writeHead(400).end()
      }
      if (!valid(patch)) return res.writeHead(400).end()
      write.run(hash, JSON.stringify(patch))
      res.writeHead(204).end()
    } catch (error) {
      console.error('Réglages indisponibles', error.code)
      res.writeHead(503).end()
    }
  }
  return { handle, close: () => db.close() }
}
