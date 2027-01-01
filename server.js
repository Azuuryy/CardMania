import {
  changeTeam,
  joinTeam,
  format,
  limit,
  distributeTeams,
  sharedHand,
  required,
  spaces,
} from './public/teams.js'
import { canBot } from './public/rules.js'
import { nextReaction, inspectionView, sideCards } from './public/engine.js'
import { settle, rotate, renew, forget } from './public/score.js'
import { callOptions } from './game.js'
import { createServer } from 'node:http'
import { openSettings } from './settings.js'
import { tracks } from './public/music.js'
import { randomInt, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { WebSocketServer, WebSocket } from 'ws'
import { check, clean, settings, deal, act, botMove } from './game.js'

const files = {
  '/reactions.json': ['public/reactions.json', 'application/json'],
  '/html.js': ['public/html.js', 'text/javascript'],
  '/scene.css': ['public/scene.css', 'text/css'],
  '/scene/layout.js': ['public/scene/layout.js', 'text/javascript'],
  '/scene/motion.js': ['public/scene/motion.js', 'text/javascript'],
  '/scene/faces.js': ['public/scene/faces.js', 'text/javascript'],
  '/scene/scene.js': ['public/scene/scene.js', 'text/javascript'],
  '/scene/center.js': ['public/scene/center.js', 'text/javascript'],
  '/scene/input.js': ['public/scene/input.js', 'text/javascript'],
  '/audio/cards.wav': ['public/audio/cards.wav', 'audio/wav'],
  '/music.js': ['public/music.js', 'text/javascript'],
  ...Object.fromEntries(
    Object.keys(tracks).map((id) => [`/audio/${id}.mp3`, [`public/audio/${id}.mp3`, 'audio/mpeg']]),
  ),
  '/scene/effects.js': ['public/scene/effects.js', 'text/javascript'],
  '/gamefile.js': ['public/gamefile.js', 'text/javascript'],
  '/importer.js': ['public/importer.js', 'text/javascript'],
  '/lobby.css': ['public/lobby.css', 'text/css'],
  '/map.css': ['public/map.css', 'text/css'],
  '/rulemap.js': ['public/rulemap.js', 'text/javascript'],
  '/pack.css': ['public/pack.css', 'text/css'],
  '/pack.js': ['public/pack.js', 'text/javascript'],
  '/packview.js': ['public/packview.js', 'text/javascript'],
  '/toolbar.js': ['public/toolbar.js', 'text/javascript'],
  '/tokens.js': ['public/tokens.js', 'text/javascript'],
  '/mapview.js': ['public/mapview.js', 'text/javascript'],
  '/scene/lobby.js': ['public/scene/lobby.js', 'text/javascript'],
  '/score.js': ['public/score.js', 'text/javascript'],
  '/teams.js': ['public/teams.js', 'text/javascript'],
  '/play.css': ['public/play.css', 'text/css'],
  '/policy.js': ['public/policy.js', 'text/javascript'],
  '/arrange.js': ['public/arrange.js', 'text/javascript'],
  '/effects.css': ['public/effects.css', 'text/css'],
  '/icons.svg': ['node_modules/lucide-static/sprite.svg', 'image/svg+xml'],
  '/icons-license': ['node_modules/lucide-static/LICENSE', 'text/plain'],
  '/desk.js': ['public/desk.js', 'text/javascript'],
  '/desk.css': ['public/desk.css', 'text/css'],
  '/library.js': ['public/library.js', 'text/javascript'],
  '/workshop.js': ['public/workshop.js', 'text/javascript'],
  '/formats.js': ['public/formats.js', 'text/javascript'],
  '/engine.js': ['public/engine.js', 'text/javascript'],
  '/rules.js': ['public/rules.js', 'text/javascript'],
  '/studio.js': ['public/studio.js', 'text/javascript'],
  '/studio.css': ['public/studio.css', 'text/css'],
  '/table.js': ['public/table.js', 'text/javascript'],
  '/': ['public/index.html', 'text/html'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/games.js': ['public/games.js', 'text/javascript'],
  '/art.js': ['public/art.js', 'text/javascript'],
  '/style.css': ['public/style.css', 'text/css'],
  '/dm.woff2': [
    'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
    'font/woff2',
  ],
}
const preferences = openSettings(process.env.CARDMANIA_DB || 'data/cardmania.sqlite')
const http = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/api/settings') return preferences.handle(req, res)
  if (path === '/healthz') {
    const revision = process.env.CARDMANIA_REVISION
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    return res.end(JSON.stringify({ revision: /^[a-f0-9]{40}$/.test(revision) ? revision : 'local' }))
  }
  if (!Object.hasOwn(files, path)) return res.writeHead(404, { 'Cache-Control': 'no-store' }).end()
  const [file, mime] = files[path]
  try {
    let data = await readFile(new URL(file, import.meta.url))
    // Outlined pictograms go past their box: a symbol cuts them unless told otherwise.
    if (path === '/icons.svg')
      data = data.toString().replaceAll('<symbol ', '<symbol overflow="visible" ')
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control':
        path === '/icons.svg' || mime.startsWith('audio/') ? 'public, max-age=86400' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    })
    res.end(data)
  } catch {
    res.writeHead(500, { 'Cache-Control': 'no-store' }).end()
  }
})
http.on('close', preferences.close)
const rooms = new Map()
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 65536 })
const send = (ws, data) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data))
}
const audienceLimit = 24
const members = (r) => [...r.players, ...r.spectators]
// Cards being chosen by the player whose turn it is. Only an open hand says which ones.
function picked(r, me, p) {
  const live = r.phase === 'playing' && (!r.cfg.turns || r.players[r.turn] === p)
  const ids = live && p.picked ? p.hand.filter((c) => p.picked.includes(c.id)).map((c) => c.id) : []
  return r.players.includes(me) && sharedHand(r, me, p) ? ids : ids.length
}
function snapshot(r, me) {
  const seat = r.players.indexOf(me)
  const { code, key, cfg, phase, turn, pile, pot, winner, discard, taker, log, chat, revision } = r
  return {
    code,
    board: r.board,
    lastPlay: r.lastPlay,
    matchOnly: r.matchOnly,
    debt: r.debt,
    inspection: inspectionView(r, seat),
    verdict: r.verdict,
    notices: r.notices,
    pickState: r.players[r.turn] === me ? r.pickState : null,
    recyclable: !!r.used?.length,
    skips: r.skips,
    stage: r.stage,
    direction: r.direction,
    color: r.color,
    result: r.result,
    trace: r.trace,
    bid: r.bid,
    call: r.call,
    calls: r.stage === 'call' && r.players[r.turn] === me ? callOptions(cfg, me.hand) : [],
    key,
    cfg,
    phase,
    turn,
    pile,
    pot,
    winner,
    champs: r.champs,
    account: r.account,
    round: r.round,
    final: r.final,
    discard,
    taker,
    side: sideCards(r, seat),
    chat,
    revision,
    log: log.slice(-12),
    stock: r.stock?.length,
    me: seat,
    spectators: r.spectators.filter((p) => p.ws).map((p) => p.name),
    hand: seat < 0 || r.board?.blind ? [] : me.hand,
    players: r.players.map((p) => ({
      name: p.name,
      team: p.team,
      shared: seat < 0 ? undefined : sharedHand(r, me, p),
      avatar: p.avatar,
      host: r.host === p,
      bot: p.bot,
      online: !!p.ws || p.bot,
      count: p.hand?.length,
      picked: p === me ? undefined : picked(r, me, p),
      tricks: p.tricks,
      tokens: p.tokens,
      points: p.points,
      gain: p.gain,
      total: p.total,
      place: p.place,
      folded: p.folded,
    })),
  }
}
// Presence and chat must not restart a bot's turn or invalidate an ongoing play.
function broadcast(r) {
  for (const p of members(r)) if (p.ws) send(p.ws, { room: snapshot(r, p) })
}
function update(r) {
  clearTimeout(r.timer)
  clearTimeout(r.reactionTimer)
  if (!r.players.some((p) => !p.bot)) {
    rooms.delete(r.code)
    for (const p of r.spectators) {
      clearTimeout(p.timeout)
      p.ws?.close(4001, 'Salon fermé')
    }
    return
  }
  settle(r)
  const wake = nextReaction(r)
  if (wake)
    r.reactionTimer = setTimeout(() => {
      wake.fire()
      if (!wake.displayOnly) r.revision++
      update(r)
    }, wake.delay)
  r.log = r.log.slice(-30)
  broadcast(r)
  if (r.phase === 'playing' && r.players[r.turn]?.bot) {
    r.timer = setTimeout(
      () => {
        try {
          botMove(r)
          r.revision++
        } catch {
          r.phase = 'finished'
          r.winner = null
          r.champs = []
          r.log.push('Manche interrompue.')
        }
        update(r)
      },
      r.notices.some((n) => !n.said && !n.until) ? 3100 : r.trace?.length ? 1450 : 950,
    )
  }
}
function leave(r, p) {
  clearTimeout(p.timeout)
  if (r.spectators.includes(p)) {
    r.spectators.splice(r.spectators.indexOf(p), 1)
    return broadcast(r)
  }
  if (!r.players.includes(p)) return
  r.players.splice(r.players.indexOf(p), 1)
  if (p === r.host) r.host = r.players.find((q) => q.ws) || r.players.find((q) => !q.bot)
  if (r.phase !== 'lobby') lobby(r)
  r.log.push(p.name + ' a quitté le salon.')
  r.revision++
  update(r)
}
function changeRole(r, p, { op, successor, team }) {
  check(r.phase === 'lobby', 'Attends le retour au salon.')
  if (op === 'watch') {
    check(r.players.includes(p))
    check(r.spectators.length < audienceLimit, 'Trop de spectateurs.')
    if (p === r.host) {
      const next = r.players.find((q) => q !== p && q.ws)
      check(next && r.players.indexOf(next) === successor, 'Le prochain hôte a changé. Réessaie.')
      r.host = next
    }
    r.players.splice(r.players.indexOf(p), 1)
    p.team = undefined
    r.spectators.push(p)
  } else {
    check(r.spectators.includes(p))
    check(r.players.length < limit(r.cfg), 'Toutes les places sont prises.')
    if (team != null) check(Number.isInteger(team) && spaces(r)[team] > 0, 'Équipe complète.')
    r.spectators.splice(r.spectators.indexOf(p), 1)
    if (team == null) joinTeam(r, p)
    else p.team = team
    r.players.push(p)
  }
}
function lobby(r) {
  Object.assign(r, {
    phase: 'lobby',
    board: null,
    hidden: [],
    stage: null,
    lastPlay: null,
    matchOnly: false,
    pickState: null,
    notices: [],
    debt: null,
    disputeProof: null,
    inspections: [],
    verdict: null,
    skips: [],
    trace: [],
    pile: [],
    turn: 0,
    log: [],
    stock: [],
    winner: null,
    result: '',
    color: null,
    bid: -1,
    taker: null,
    call: null,
    pot: 0,
    discard: 0,
    direction: 1,
  })
  forget(r)
  for (const p of r.players)
    Object.assign(p, {
      picked: [],
      hand: [],
      won: [],
      place: 0,
      tricks: 0,
      tokens: 0,
      points: 0,
      folded: false,
    })
}
function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code
  do {
    code = Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join('')
  } while (rooms.has(code))
  return code
}
wss.on('connection', (ws, req) => {
  if (
    req.headers.origin &&
    !['https://', 'http://'].some((s) => s + req.headers.host === req.headers.origin)
  )
    return ws.close(1008)
  let r,
    p,
    last = Date.now(),
    budget = 40
  ws.alive = true
  ws.on('pong', () => {
    ws.alive = true
  })
  ws.on('error', () => ws.terminate())
  ws.on('message', (buf) => {
    budget = Math.min(40, budget + (Date.now() - last) / 125) - 1
    last = Date.now()
    if (budget < 0) return ws.close(1008)
    try {
      const m = JSON.parse(buf)
      const op = m.op
      if (!p) {
        check(['create', 'join', 'resume'].includes(op))
        if (op === 'resume') {
          r = rooms.get(m.code)
          const seat = r && members(r).find((q) => !q.bot && q.token === m.token)
          if (!seat || seat.ws) return send(ws, { expired: true })
          clearTimeout(seat.timeout)
          p = seat
          p.picked = []
          p.ws = ws
        } else {
          const name = clean(m.name, 18)
          let watch = false
          if (op === 'create') {
            check(rooms.size < 500, 'Serveur complet.')
            r = {
              code: newCode(),
              players: [],
              spectators: [],
              key: m.key ?? null,
              cfg: m.key == null ? null : settings(m.key, m.cfg),
              chat: [],
              revision: 0,
            }
            lobby(r)
            rooms.set(r.code, r)
          } else {
            r = rooms.get(m.code)
            check(r, 'Salon introuvable. Vérifie le code.')
            watch = m.watch === true || r.phase !== 'lobby' || r.players.length >= limit(r.cfg)
            if (watch) check(r.spectators.length < audienceLimit, 'Trop de spectateurs.')
          }
          p = {
            name,
            avatar: Number.isInteger(m.avatar) && m.avatar >= 0 && m.avatar < 6 ? m.avatar : 0,
            ws,
            token: randomUUID(),
            hand: [],
          }
          if (watch) r.spectators.push(p)
          else {
            joinTeam(r, p)
            r.players.push(p)
            r.host ??= p
            r.revision++
          }
          send(ws, { session: { code: r.code, token: p.token } })
        }
      } else if (op === 'leave') {
        leave(r, p)
        r = p = null
        return send(ws, { left: true })
      } else if (op === 'chat') {
        r.chat.push({ name: p.name, text: clean(m.text, 180), watching: r.spectators.includes(p) })
        r.chat = r.chat.slice(-35)
        return broadcast(r)
      } else if (op === 'pick') {
        // A choice in progress is not a move: a late one is ignored, the revision stays.
        const ids = Array.isArray(m.ids) ? m.ids : []
        if (r.phase !== 'playing' || !r.players.includes(p) || (ids.length && m.revision !== r.revision))
          return
        const next = p.hand.filter((c) => ids.includes(c.id)).map((c) => c.id)
        if (next.join() === (p.picked || []).join()) return
        p.picked = next
        for (const q of members(r)) if (q !== p && q.ws) send(q.ws, { room: snapshot(r, q) })
        return
      } else {
        check(m.revision === r.revision, 'La table a changé. Réessaie.')
        if (op === 'watch' || op === 'sit') {
          changeRole(r, p, m)
          r.revision++
          return update(r)
        }
        check(r.players.includes(p), 'Tu es spectateur.')
        if (op === 'back') {
          check(r.phase === 'finished', 'La manche est encore en cours.')
          lobby(r)
        } else if (op === 'act') act(r, p, m)
        else if (op === 'team') changeTeam(r, p, m)
        else {
          check(p === r.host, 'Action réservée à l’hôte.')
          if (op === 'lobby') lobby(r)
          else if (op === 'start') {
            check(r.cfg, 'Choisis un jeu avant de lancer la partie.')
            check(r.phase !== 'playing' && r.players.every((q) => q.ws || q.bot))
            for (const q of r.players) q.picked = []
            rotate(r)
            renew(r)
            deal(r)
          } else {
            check(r.phase === 'lobby')
            if (op === 'config') {
              const cfg = settings(m.key, m.cfg)
              check(
                r.players.length <= limit(cfg) && !(!canBot(cfg) && r.players.some((q) => q.bot)),
                'Retire des joueurs ou les robots avant de changer de jeu.',
              )
              if (format(r.cfg) !== format(cfg)) distributeTeams({ cfg, players: r.players })
              Object.assign(r, { key: m.key, cfg })
            } else if (op === 'mix') {
              check(required(r.cfg))
              const order = [...r.players]
              for (let i = order.length - 1; i > 0; i--) {
                const j = randomInt(i + 1)
                ;[order[i], order[j]] = [order[j], order[i]]
              }
              distributeTeams(r, order)
            } else if (op === 'bot') {
              check(r.cfg && canBot(r.cfg) && r.players.length < limit(r.cfg))
              const names = ['Pico', 'Mochi', 'Nova', 'Kiwi', 'Cosmo', 'Milo', 'Zig']
              const name = names.find((n) => !r.players.some((q) => q.bot && q.name === n))
              const bot = { name, avatar: r.players.length % 6, bot: true, hand: [] }
              const free = spaces(r)[m.team]
              joinTeam(r, bot)
              if (Number.isInteger(m.team) && free > 0) bot.team = m.team
              r.players.push(bot)
            } else if (op === 'remove') {
              const target = r.players[m.index]
              check(target?.bot)
              r.players.splice(r.players.indexOf(target), 1)
            } else throw new Error('Action inconnue.')
          }
        }
        r.revision++
      }
      if (r.spectators.includes(p)) return broadcast(r)
      update(r)
    } catch (e) {
      send(ws, { error: e.constructor === Error ? e.message : 'Demande invalide.' })
    }
  })
  ws.on('close', () => {
    if (!p) return
    p.ws = null
    p.timeout = setTimeout(() => leave(r, p), 60000)
    broadcast(r)
  })
})
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) ws.terminate()
    else {
      ws.alive = false
      ws.ping()
    }
  }
}, 25000).unref()
http.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('CardMania sur le port ' + http.address().port)
})
