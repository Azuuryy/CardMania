import { items, allRanks, tests, actions } from './rules.js'

// Edits of the pack that keep the rest of the game in step. `path` is `ranks`, `trumpRanks` or
// `extras.0.ranks`. What can be undone returns the function that puts it back.
const place = (cfg, path) => {
  const keys = path.split('.'),
    key = keys.pop()
  return [keys.reduce((o, k) => o[k], cfg), key]
}
const read = (cfg, path) => {
  const [o, k] = place(cfg, path)
  return items(o[k])
}
const write = (cfg, path, list) => {
  const [o, k] = place(cfg, path)
  o[k] = list.join(' ')
}
const back = (list, i, x) => list.splice(Math.min(i, list.length), 0, x)

export function addValues(cfg, path, text) {
  const list = read(cfg, path),
    refused = []
  for (const v of text.split(/[\s,;]+/).filter(Boolean)) {
    if (list.includes(v)) refused.push(v + ' est déjà là.')
    else if ([...v].length > 5) refused.push('Cinq caractères au plus par case.')
    else if (list.length >= 32) refused.push('32 valeurs au plus.')
    else if (cfg.actionCards?.some((a) => !a.face && a.name === v))
      refused.push(v + ' est déjà une carte action.')
    else {
      list.push(v)
      if (path === 'ranks' && cfg.trumpRanks) cfg.trumpRanks += ' ' + v
    }
  }
  write(cfg, path, list)
  return refused[0] || ''
}
export function dropValue(cfg, path, i) {
  const list = read(cfg, path)
  if (list.length < 2 || !(i in list)) return null
  const [v] = list.splice(i, 1)
  write(cfg, path, list)
  const trump = path === 'ranks' ? items(cfg.trumpRanks) : [],
    at = trump.indexOf(v)
  if (at >= 0)
    write(
      cfg,
      'trumpRanks',
      trump.filter((x) => x !== v),
    )
  const [owner, key] = place(cfg, path)
  return () => {
    const now = items(owner[key])
    if (now.includes(v)) return
    back(now, i, v)
    owner[key] = now.join(' ')
    if (at < 0) return
    const order = items(cfg.trumpRanks)
    back(order, at, v)
    cfg.trumpRanks = order.join(' ')
  }
}
export function moveValue(cfg, path, from, to) {
  const list = read(cfg, path)
  if (!(from in list) || !(to in list)) return
  list.splice(to, 0, ...list.splice(from, 1))
  write(cfg, path, list)
}

// The engine separates names with spaces.
const clean = (name) => name.trim().replace(/\s+/g, '-')
const taken = (cfg, name) => items(cfg.suits).includes(name) || cfg.extras.some((g) => g.symbol === name)
function follow(cfg, from, to, ranks) {
  for (const r of cfg.rules)
    for (const p of [...r.when, ...r.then])
      if ((p.test ? tests[p.test] : actions[p.op])?.[1] === 'suit' && p.value === from) p.value = to
  for (const a of cfg.auction || []) if (a.name === from) a.name = to
  const keys = new Map(items(ranks).map((v) => [from + v, to + v]))
  cfg.points = items(cfg.points)
    .map((entry) => {
      const [key, price] = entry.split('=')
      return keys.has(key) ? keys.get(key) + '=' + price : entry
    })
    .join(' ')
}
export function renameSuit(cfg, i, name) {
  const list = items(cfg.suits),
    to = clean(name)
  if (!to || (to !== list[i] && taken(cfg, to))) return false
  follow(cfg, list[i], to, cfg.ranks)
  list[i] = to
  cfg.suits = list.join(' ')
  return true
}
export function renameExtra(cfg, i, name) {
  const group = cfg.extras[i],
    to = clean(name)
  if (!to || (to !== group.symbol && taken(cfg, to))) return false
  follow(cfg, group.symbol, to, group.ranks)
  group.symbol = to
  return true
}
export function moveSuit(cfg, from, to) {
  const list = items(cfg.suits)
  if (!(from in list) || !(to in list)) return
  for (const l of [list, cfg.palette || []]) if (from in l) l.splice(to, 0, ...l.splice(from, 1))
  cfg.suits = list.join(' ')
}
export function dropSuit(cfg, i) {
  const list = items(cfg.suits)
  if (list.length < 2) return null
  const [name] = list.splice(i, 1),
    [tint] = cfg.palette?.splice(i, 1) || []
  // The tint stays available for the next colour.
  if (tint) cfg.palette.push(tint)
  cfg.suits = list.join(' ')
  return () => {
    const now = items(cfg.suits)
    if (now.includes(name)) return
    back(now, i, name)
    cfg.suits = now.join(' ')
    if (tint) {
      cfg.palette.pop()
      cfg.palette.splice(i, 0, tint)
    }
  }
}
export const symbols = {
  '♠': 'Pique',
  '♥': 'Cœur',
  '♣': 'Trèfle',
  '♦': 'Carreau',
  '★': 'Étoile',
  '☾': 'Lune',
}
const colours = ['Rouge', 'Bleu', 'Jaune', 'Vert', 'Violet', 'Rose', 'Orange', 'Citron', 'Blanc']
const signs = [...Object.keys(symbols), '✦', '✚', '☀', '●', '▲', '◆', '■', '✿', '✶', '✪', '✤']
export const freeSuit = (cfg) => (cfg.colors ? colours : signs).find((s) => !taken(cfg, s))
export const freeSign = (cfg) => ['★', '☾', ...signs].find((s) => !taken(cfg, s))
export function freeName(names, wish) {
  const used = new Set(names.map((n) => n.toLowerCase()))
  let name = wish
  for (let n = 2; used.has(name.toLowerCase()); n++) name = wish + ' ' + n
  return name
}
export function playByColour(cfg, on) {
  cfg.colors = on
  items(cfg.suits).forEach((name, i) => {
    const known = on ? colours.includes(name) : [...name].length <= 5 && !colours.includes(name)
    if (!known) renameSuit(cfg, i, freeSuit(cfg))
  })
}

/* Points: `cfg.points` and `cfg.trumpPoints` stay the text the engine reads. */
function table(cfg, field) {
  return new Map(
    items(cfg[field]).flatMap((entry) => {
      const m = /^([^=]+)=(\d{1,3}(?:\.5)?)([!*]?)$/.exec(entry)
      return m ? [[m[1], { points: +m[2], role: m[3] }]] : []
    }),
  )
}
const save = (cfg, field, map) =>
  (cfg[field] = [...map].map(([key, p]) => key + '=' + p.points + p.role).join(' '))
export const pricedKeys = (cfg, field) => [...table(cfg, field).keys()]
export function priceKeys(cfg) {
  const groups = [...items(cfg.suits).map((symbol) => ({ symbol, ranks: cfg.ranks })), ...cfg.extras]
  return [
    ...new Set([
      '*',
      ...allRanks(cfg),
      ...groups.flatMap((g) => items(g.ranks).map((v) => g.symbol + v)),
    ]),
  ]
}
export function priceOf(cfg, field, key) {
  const map = table(cfg, field)
  return { ...(map.get(key) || map.get('*') || { points: 0, role: '' }), own: map.has(key) }
}
export function setPrice(cfg, field, key, patch) {
  const map = table(cfg, field),
    { points, role } = priceOf(cfg, field, key)
  map.set(key, { points, role, ...patch })
  save(cfg, field, map)
}
export function dropPrice(cfg, field, key) {
  const map = table(cfg, field),
    old = map.get(key)
  if (!old) return null
  const i = [...map.keys()].indexOf(key)
  map.delete(key)
  save(cfg, field, map)
  return () => {
    const now = [...table(cfg, field)]
    if (now.some(([k]) => k === key)) return
    back(now, i, [key, old])
    save(cfg, field, now)
  }
}
