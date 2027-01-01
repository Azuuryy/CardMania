// Scores carried from one round to the next. The engine says who won, this file says what it is worth.
import { uses } from './library.js'
import { label, required } from './teams.js'

const pointOps = ['score', 'teams', 'best', 'bank', 'points']
const byPoints = (cfg) => pointOps.some((op) => uses(cfg, op))
const byPlace = (cfg) => uses(cfg, 'rank') || uses(cfg, 'ranked')
export const unit = (cfg) =>
  cfg.tokens ? 'Jetons' : byPoints(cfg) || byPlace(cfg) ? 'Points' : 'Victoires'

// What ends the game, in words. Nothing when the rounds go on for as long as the players like.
export function objective(cfg) {
  const n = cfg.winAt || 0
  const word = unit(cfg).toLowerCase()
  return n ? n.toLocaleString('fr-FR') + ' ' + (n === 1 ? word.slice(0, -1) : word) : ''
}
// Seats that reached the goal, once one total stands alone in front. A tie asks for another round.
function victors(r) {
  const [first, second] = standings(r)
  return r.cfg.winAt && first.total >= r.cfg.winAt && first.total !== second?.total ? first.seats : null
}

// A contract is paid by every opponent. With a partner, the taker holds all shares but one.
function contract(r) {
  const { seats, stake, made } = r.account,
    { players } = r
  const foes = players.length - seats.length,
    sign = made ? stake : -stake
  return players.map((_, i) => {
    if (!seats.includes(i)) return -sign
    if (required(r.cfg)) return (sign * foes) / seats.length
    return sign * (seats.length === 1 ? foes : i === r.taker ? foes - 1 : 1)
  })
}
// What this round is worth for each seat. Members of a team all carry the score of the team.
export function gains(r) {
  const { cfg, players, account, champs } = r
  if (account?.seats) return contract(r)
  if (account?.totals) {
    const all = account.totals.reduce((a, b) => a + b, 0)
    return players.map((p) =>
      account.made !== false ? account.totals[p.team] : p.team === account.taking ? 0 : all,
    )
  }
  const team = (own) =>
    players.map((p) =>
      p.team == null ? own(p) : players.reduce((n, q) => n + (q.team === p.team ? own(q) : 0), 0),
    )
  if (cfg.tokens) return team((p) => p.tokens - cfg.tokens)
  if (byPoints(cfg)) return team((p) => p.points || 0)
  if (byPlace(cfg) && players.some((p) => p.place))
    return team((p) => (p.place ? players.length - p.place : 0))
  return players.map((_, i) => Number(!!champs?.includes(i)))
}
export function settle(r) {
  if (r.phase !== 'finished' || r.gains) return
  r.gains = gains(r)
  r.round = (r.round || 0) + 1
  r.players.forEach((p, i) => {
    p.gain = r.gains[i]
    p.total = (p.total || 0) + p.gain
  })
  r.final = victors(r)
}
// Dealing after the final victory opens a new game.
export function renew(r) {
  if (r.final) forget(r)
}
// Seats keep their order around the table, the next one opens the round.
export function rotate(r) {
  if (r.phase === 'finished') r.players.push(r.players.shift())
}
export function forget(r) {
  Object.assign(r, { round: 0, gains: null, account: null, champs: [], final: null })
  for (const p of r.players) Object.assign(p, { gain: 0, total: 0 })
}
// Side of a seat once somebody has taken. A called partner stays secret until the count.
export function camp(r, i) {
  if (r.taker == null || r.stage === 'bid') return ''
  if (i === r.taker) return 'Preneur'
  if (required(r.cfg)) return ''
  if (r.account?.seats) return r.account.seats.includes(i) ? 'Partenaire' : 'Défense'
  return r.call || r.stage === 'call' ? '' : 'Défense'
}
// One line per team, or per player, best total first.
export function standings(r) {
  const rows = []
  r.players.forEach((p, i) => {
    const row = required(r.cfg) && rows.find((v) => v.team === p.team)
    if (row) row.seats.push(i)
    else
      rows.push({
        team: required(r.cfg) ? p.team : undefined,
        title: required(r.cfg) ? label(p.team) : p.name,
        seats: [i],
        gain: p.gain || 0,
        total: p.total || 0,
      })
  })
  return rows.sort((a, b) => b.total - a.total)
}
