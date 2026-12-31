import { randomInt } from 'node:crypto'
import { presets, items, allowed, effects } from './public/games.js'

export function check(value, message = 'Action impossible.') {
  if (!value) throw new Error(message)
}

export function clean(value, max) {
  check(
    typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max,
    'Texte invalide.',
  )
  return value.trim()
}

export function settings(key, input = {}) {
  check(Object.hasOwn(presets, key), 'Jeu inconnu.')
  const cfg = { ...presets[key] }
  for (const field of ['title', 'notes', 'ranks', 'suits']) {
    if (input[field] === undefined || (key === 'tarot' && ['ranks', 'suits'].includes(field))) continue
    cfg[field] = clean(input[field], field === 'title' ? 32 : field === 'notes' ? 900 : 180)
  }
  for (const field of ['equal', 'groups', 'turns']) {
    if (typeof input[field] === 'boolean' && (field !== 'turns' || key === 'libre'))
      cfg[field] = input[field]
  }
  if (['either', 'rank', 'suit'].includes(input.match)) cfg.match = input.match
  for (const [field, min, max] of [
    ['tokens', 0, 9999],
    ['hand', 1, 30],
  ]) {
    if (input[field] === undefined || (field === 'hand' && !cfg.hand)) continue
    check(
      Number.isInteger(input[field]) && input[field] >= min && input[field] <= max,
      'Quantité invalide.',
    )
    cfg[field] = input[field]
  }
  for (const [field, limit] of [
    ['ranks', 24],
    ['suits', 6],
  ]) {
    const list = items(cfg[field])
    check(
      list.length <= limit &&
        new Set(list).size === list.length &&
        list.every((x) => [...x].length <= 4),
      'Utilise des symboles distincts de 4 caractères maximum, jusqu’à 24 valeurs et 6 familles.',
    )
  }
  if (cfg.mode === 'match') {
    const used = new Set()
    for (const effect of Object.keys(effects)) {
      const value = input[effect] ?? cfg[effect]
      cfg[effect] = items(cfg.ranks).includes(value) ? value : ''
      if (!cfg[effect]) continue
      check(!used.has(value), 'Choisis une valeur différente pour chaque effet.')
      used.add(value)
    }
  }
  return cfg
}

function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export function deck(cfg) {
  const ranks = items(cfg.ranks)
  const cards = items(cfg.suits).flatMap((symbol, suit) =>
    ranks.map((value, rank) => ({ value, rank, symbol, suit })),
  )
  if (cfg.mode === 'tarot') {
    for (let i = 1; i <= 21; i++) cards.push({ value: String(i), rank: i, symbol: '★', suit: 4 })
    cards.push({ value: 'Exc', rank: 0, symbol: '☾', suit: 5 })
  }
  return shuffle(cards).map((c, id) => ({ ...c, id }))
}

function sort(p) {
  p.hand.sort((a, b) => a.rank - b.rank || a.suit - b.suit)
}

export function deal(r) {
  const { cfg, players } = r,
    n = players.length
  check(n >= cfg.min && n <= cfg.max, 'Nombre de joueurs incorrect.')
  const cards = deck(cfg)
  const dog = cfg.mode === 'tarot' ? (n === 5 ? 3 : 6) : 0
  const count = cfg.hand ? cfg.hand * n : cards.length - dog
  check(
    count >= n && count + Number(cfg.mode === 'match') <= cards.length,
    'Paquet trop petit. Réduis la main ou ajoute des cartes.',
  )
  Object.assign(r, {
    stock: cards,
    pile: [],
    pot: 0,
    turn: 0,
    direction: 1,
    phase: 'playing',
    log: [],
    skips: [],
    lead: null,
    winner: null,
    discard: 0,
    dog,
    used: [],
  })
  for (const p of players) Object.assign(p, { hand: [], tokens: cfg.tokens, tricks: 0 })
  for (let i = 0; i < count; i++) players[i % n].hand.push(cards.pop())
  players.forEach(sort)
  if (cfg.mode === 'match') r.pile.push(cards.pop())
  r.log.push('Distribution terminée.')
}

function advance(r) {
  const n = r.players.length
  do {
    r.turn = (r.turn + r.direction + n) % n
  } while (r.skips.includes(r.turn))
  if (r.turn === r.lead) {
    r.pile = []
    r.skips = []
    r.lead = null
    r.log.push(r.players[r.turn].name + ' relance.')
  }
}

function playEffect(r, card) {
  const { cfg, players } = r
  if (cfg.reverse === card.value) {
    r.direction *= -1
    r.log.push('Le sens du jeu est inversé.')
  } else if (cfg.skip === card.value) {
    advance(r)
    r.log.push(players[r.turn].name + ' saute son tour.')
  } else if (cfg.draw === card.value) {
    const next = players[(r.turn + r.direction + players.length) % players.length]
    let count = 0
    while (count < 2) {
      if (!r.stock.length) r.stock = shuffle(r.used.splice(0))
      if (!r.stock.length) break
      next.hand.push(r.stock.pop())
      count++
    }
    sort(next)
    r.log.push(next.name + ' pioche ' + count + (count === 1 ? ' carte.' : ' cartes.'))
  }
}

export function act(r, p, { action, ids, amount }) {
  check(r.phase === 'playing', 'La partie n’est pas en cours.')
  const { mode, turns } = r.cfg,
    i = r.players.indexOf(p),
    n = r.players.length
  const note = (msg) => r.log.push(p.name + ' ' + msg)
  const take = () => {
    check(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length)
    const cards = ids.map((id) => p.hand.find((c) => c.id === id))
    check(cards.every(Boolean), 'Ces cartes ne sont plus en main.')
    return cards
  }
  const remove = () => {
    p.hand = p.hand.filter((c) => !ids.includes(c.id))
  }
  if (action === 'bet' || action === 'collect') {
    check(r.cfg.tokens)
    if (action === 'bet') {
      check(Number.isInteger(amount) && amount > 0 && amount <= p.tokens, 'Mise invalide.')
      p.tokens -= amount
      r.pot += amount
      note('mise ' + amount + (amount > 1 ? ' jetons.' : ' jeton.'))
    } else {
      check(r.pot)
      note('récupère ' + r.pot + (r.pot > 1 ? ' jetons.' : ' jeton.'))
      p.tokens += r.pot
      r.pot = 0
    }
    return
  }
  if (action === 'dog') {
    check(mode === 'tarot' && r.dog && !r.pile.length)
    p.hand.push(...r.stock.splice(0))
    sort(p)
    r.discard = r.dog
    r.taker = i
    r.dog = 0
    note('prend le chien.')
    return
  }
  if (r.discard) {
    check(i === r.taker && action === 'discard' && take().length === r.discard, 'Écart en attente.')
    remove()
    r.discard = 0
    note('termine son écart.')
    return
  }
  if (action === 'trick') {
    check((mode === 'free' && r.pile.length) || (mode === 'tarot' && r.pile.length === n))
    p.tricks++
    r.pile = []
    r.turn = i
    note('ramasse le pli.')
    if (mode === 'tarot' && !p.hand.length) r.phase = 'finished'
    return
  }
  check(!turns || r.turn === i, 'Attends ton tour.')
  check(mode !== 'tarot' || r.pile.length < n, 'Ramassez le pli.')
  if (action === 'play') {
    const cards = take()
    check(allowed(r.cfg, r.pile, cards), 'Combinaison non autorisée.')
    remove()
    if (mode === 'climb') {
      r.lead = i
      r.pile = []
    }
    if (mode === 'match') r.used.push(...r.pile.splice(0))
    if (mode === 'tarot') r.dog = 0
    r.pile.push(...cards)
    note('joue ' + cards.map((c) => c.value + c.symbol).join(' ') + '.')
    if (!p.hand.length && ['match', 'climb'].includes(mode)) {
      r.phase = 'finished'
      r.winner = p.name
      return
    }
    if (mode === 'match') playEffect(r, cards[0])
  } else if (action === 'pass') {
    check((mode === 'climb' && r.pile.length) || (mode === 'free' && turns))
    if (mode === 'climb') r.skips.push(i)
    note('passe.')
  } else if (action === 'draw') {
    check(['free', 'match'].includes(mode))
    if (mode === 'match' && !r.stock.length) r.stock = shuffle(r.used.splice(0))
    if (!r.stock.length && mode === 'match') {
      r.phase = 'finished'
      r.log.push('Pioche épuisée. Manche nulle.')
      return
    }
    check(r.stock.length, 'Pioche vide.')
    p.hand.push(r.stock.pop())
    sort(p)
    note('pioche.')
  } else throw new Error('Action inconnue.')
  if (turns) advance(r)
}

export function botMove(r) {
  const p = r.players[r.turn],
    top = r.pile.at(-1)
  if (r.cfg.mode === 'tarot' && r.pile.length === r.players.length) return
  for (const card of p.hand) {
    const cards =
      r.cfg.mode === 'climb' && top
        ? p.hand.filter((c) => c.rank === card.rank).slice(0, r.pile.length)
        : [card]
    if (allowed(r.cfg, r.pile, cards)) return act(r, p, { action: 'play', ids: cards.map((c) => c.id) })
  }
  act(r, p, { action: r.cfg.mode === 'match' ? 'draw' : 'pass' })
}
