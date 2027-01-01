import { uses } from './library.js'

export const formats = ['2v2', '3v3', '2v2v2', '4v4', '2v2v2v2']
export function format(cfg) {
  if (!cfg) return 'solo'
  if (cfg.teamFormat !== undefined) return cfg.teamFormat
  if (!needsTeams(cfg)) return 'solo'
  return cfg.min === cfg.max && [6, 8].includes(cfg.min) ? [cfg.min / 2, cfg.min / 2].join('v') : '2v2'
}
export function needsTeams(cfg) {
  return (
    cfg.trumpRanks ||
    uses(cfg, 'teams') ||
    cfg.phases?.some((phase) =>
      phase.moves.some((move) => ['allySet', 'enemySet', 'noAlly', 'noEnemy'].includes(move.when)),
    ) ||
    uses(cfg, 'allies') ||
    uses(cfg, 'enemies') ||
    cfg.rules.some((r) => !r.off && r.when.some((t) => ['teamCut', 'teamOver'].includes(t.test)))
  )
}
export function sizes(cfg) {
  const mode = format(cfg)
  return formats.includes(mode) ? mode.split('v').map(Number) : []
}
export const required = (cfg) => sizes(cfg).reduce((a, b) => a + b, 0)
export const limit = (cfg) => required(cfg) || cfg?.max || 8
export const minimum = (cfg) => required(cfg) || cfg?.min || 1
export const label = (i) => 'Équipe ' + 'ABCD'[i]
export const modeName = (mode) => (mode === 'solo' ? 'Chacun pour soi' : mode.replaceAll('v', ' v '))
// Formats allowed by the player limits and the rules themselves.
export function possible(cfg) {
  const modes = formats.filter((mode) => {
    const n = required({ teamFormat: mode })
    return n >= cfg.min && n <= cfg.max
  })
  if (!needsTeams(cfg)) modes.unshift('solo')
  return modes
}
export const available = (cfg) =>
  Object.fromEntries(
    possible(cfg)
      .filter((mode) => !cfg.teamFormats || cfg.teamFormats.includes(mode))
      .map((mode) => [mode, modeName(mode)]),
  )
export function distributeTeams(r, players = r.players) {
  const groups = sizes(r.cfg).length
  players.forEach((p, i) => (p.team = groups ? i % groups : undefined))
}
export function spaces(r) {
  return sizes(r.cfg).map((n, t) => n - r.players.filter((p) => p.team === t).length)
}
export function joinTeam(r, p) {
  const free = spaces(r)
  if (free.length) p.team = free.indexOf(Math.max(...free))
}
export function changeTeam(r, actor, { index, team, swap }) {
  const p = r.players[index],
    other = r.players[swap]
  const free = spaces(r)
  if (
    r.phase !== 'lobby' ||
    !Number.isInteger(index) ||
    !p ||
    !Number.isInteger(team) ||
    free[team] === undefined ||
    p.team === team ||
    (actor !== r.host && actor !== p)
  )
    throw Error('Changement d’équipe impossible.')
  if (swap !== undefined) {
    if (actor !== r.host || !Number.isInteger(swap) || other?.team !== team)
      throw Error('Échange impossible.')
    other.team = p.team
  } else if (!free[team]) throw Error('Équipe complète.')
  p.team = team
}
export function sharedHand(r, me, p) {
  if (
    r.phase === 'playing' &&
    !r.board?.blind &&
    r.cfg.shareHands === true &&
    p !== me &&
    me.team != null &&
    p.team === me.team
  )
    return p.hand
}
export function winners(r, players) {
  if (!required(r.cfg)) return players
  return r.players.filter((p) => players.some((q) => q.team === p.team))
}
// The winners by name for the players, by seat for the score sheet.
export function crown(r, players) {
  r.champs = players.map((p) => r.players.indexOf(p))
  r.winner = players.map((p) => p.name).join(' et ')
}
export function totals(r, score) {
  const totals = new Map()
  const key = (p) => p.team ?? p
  for (const p of r.players) totals.set(key(p), (totals.get(key(p)) ?? 0) + score(p))
  return totals
}
export function leaders(r, score) {
  const sums = totals(r, score)
  const high = Math.max(...sums.values())
  return r.players.filter((p) => sums.get(p.team ?? p) === high)
}
