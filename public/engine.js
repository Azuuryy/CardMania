import { required, sizes, spaces, distributeTeams, winners, crown, leaders } from './teams.js'
function randomInt(limit) {
  const sample = new Uint32Array(1)
  const cutoff = 2 ** 32 - (2 ** 32 % limit)
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= cutoff)
  return sample[0] % limit
}

import { definitions, stackId, criteriaOf } from './policy.js'
import { normal } from './library.js'
import { transaction, runSteps, initBoard, moveBoard, boardBot } from './formats.js'
import {
  items,
  deckSize,
  matches,
  blocked,
  parsePoints,
  reserveSize,
  strongest,
  single,
  sameFace,
  canInterrupt,
  canPass,
  canDraw,
  canPay,
  legalPlay,
  mayReport,
  stranded,
} from './rules.js'

export function check(value, message = 'Action impossible.') {
  if (!value) throw Error(message)
}
export function clean(value, max) {
  check(
    typeof value === 'string' && value.trim().length && value.trim().length <= max,
    'Texte invalide.',
  )
  return value.trim()
}
function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}
// The scene only needs the distinct faces to reconstruct the last trick.
export function cardFaces(cfg) {
  const map = parsePoints(cfg.points)
  const suits = items(cfg.suits)
  const ranks = items(cfg.ranks)
  const sets = suits
    .map((symbol) => ({ symbol, ranks: cfg.ranks, type: 'normal', copies: cfg.copies }))
    .concat(cfg.extras)
  const faces = []
  sets.forEach(({ symbol, ranks, type, copies }, suit) => {
    items(ranks).forEach((value, rank) => {
      const points = map.get(symbol + value) ?? map.get(value) ?? map.get('*')
      const bound = definitions(cfg).find((a) => a.face === value)
      faces.push({
        copies,
        card: {
          symbol,
          suit,
          value,
          rank,
          type,
          ...points,
          ...(bound ? { actionId: bound.id } : {}),
        },
      })
    })
  })
  for (const [index, a] of definitions(cfg).entries()) {
    if (a.face) continue
    for (const [i, symbol] of (a.neutral ? [''] : suits).entries()) {
      faces.push({
        copies: a.copies,
        card: {
          symbol,
          suit: a.neutral ? sets.length : i,
          value: a.name,
          actionId: a.id,
          type: a.neutral ? 'wild' : 'action',
          rank: ranks.length + index,
          ...map.get('*'),
        },
      })
    }
  }
  return faces
}
export function deck(cfg) {
  const size = deckSize(cfg)
  // Check allocation only when starting a game. Leave room for the transactional
  // copy and for serialization. A compact imported config can describe billions of cards.
  const heap = globalThis.performance?.memory
  const runtime = globalThis.process
  const heapSpace = runtime?.getBuiltinModule?.('node:v8')?.getHeapStatistics().total_available_size
  const available = Math.min(
    runtime?.availableMemory?.() || Infinity,
    heapSpace ?? (heap ? heap.jsHeapSizeLimit - heap.usedJSHeapSize : 2 ** 32),
  )
  check(
    Number.isSafeInteger(size) && size > 0 && size < 2 ** 32 && size * 1024 <= available,
    'Mémoire insuffisante pour distribuer ce paquet. Réduis le nombre d’exemplaires.',
  )
  const cards = []
  for (const { card, copies } of cardFaces(cfg)) {
    for (let i = 0; i < copies; i++) cards.push(card)
  }
  shuffle(cards)
  // Assign IDs after shuffling so an ID never identifies a rank or a suit.
  for (let id = 0; id < cards.length; id++) cards[id] = { ...cards[id], id }
  return cards
}
function sort(p) {
  p.hand.sort((a, b) => a.suit - b.suit || a.rank - b.rank)
}
function exchange(players, count) {
  const order = [...players].sort((a, b) => a.place - b.place)
  for (let i = 0; i < Math.min(count, Math.floor(players.length / 2)); i++) {
    const high = order[i].hand,
      low = order.at(-1 - i).hand
    const n = Math.min(count - i, high.length, low.length)
    high.sort((a, b) => a.rank - b.rank)
    low.sort((a, b) => a.rank - b.rank)
    const weak = high.splice(0, n)
    high.push(...low.splice(-n, n))
    low.push(...weak)
  }
  players.forEach(sort)
}
export function deal(room) {
  return transaction(room, distribute)
}
function distribute(r) {
  const { cfg, players } = r,
    n = players.length
  check(n >= cfg.min && n <= cfg.max, 'Nombre de joueurs incorrect.')
  if (required(cfg)) {
    if (players.every((p) => p.team == null)) distributeTeams(r)
    check(
      n === required(cfg) && spaces(r).every((v) => v === 0),
      'Complète chaque équipe avant de jouer.',
    )
  } else distributeTeams(r)
  const cards = deck(cfg),
    reserve = reserveSize(cfg, n)
  const count = cfg.hand ? cfg.hand * n : cards.length - reserve - Number(cfg.flip)
  check(
    count >= n && count + reserve + Number(cfg.flip) <= cards.length,
    'Paquet trop petit pour cette distribution.',
  )
  const replay = cfg.exchange && r.phase === 'finished' && players.every((p) => p.place)
  Object.assign(r, {
    stock: cards,
    reserve: cards.splice(0, reserve),
    pile: [],
    used: [],
    dog: [],
    setAside: [],
    lastTrick: [],
    pot: 0,
    turn: 0,
    phase: 'playing',
    stage: cfg.auction.length ? 'bid' : 'play',
    bid: -1,
    offers: 0,
    taker: null,
    partner: null,
    call: null,
    discard: 0,
    direction: 1,
    color: null,
    log: ['Distribution terminée.'],
    skips: [],
    passed: [],
    lastPlay: null,
    matchOnly: false,
    debt: null,
    disputeProof: null,
    inspections: [],
    verdict: null,
    notices: [],
    pickState: null,
    reactionId: r.reactionId || 0,
    flow: null,
    lead: null,
    winner: null,
    champs: [],
    account: null,
    gains: null,
    result: '',
    order: [],
    trace: [],
  })
  for (const p of players)
    Object.assign(p, {
      hand: [],
      won: [],
      bonus: 0,
      points: 0,
      tokens: cfg.tokens,
      tricks: 0,
      folded: false,
    })
  for (let i = 0; i < count; i++) players[i % n].hand.push(cards.pop())
  if (replay) {
    exchange(players, cfg.exchange)
    r.log.push('Échanges selon le classement précédent.')
  }
  for (const p of players) {
    sort(p)
    p.place = 0
  }
  if (cfg.flip) {
    const first = cards.findIndex((c) => c.type !== 'wild')
    r.pile.push(cards.splice(Math.max(0, first), 1)[0])
  }
  initBoard(r, shuffle, run)
  if (r.board) {
    if (r.phase === 'playing') run(r, 'deal', players[0], [])
    return
  }
  const flow = run(r, 'deal', players[0], [])
  if (r.phase === 'playing' && players[0].place) advance(r, 0)
  else if (r.stage === 'play' && r.phase === 'playing')
    for (let i = 0; i < flow.skip; i++) advance(r, r.turn)
}
function nextIndex(r, start, direction = r.direction) {
  const n = r.players.length
  for (let d = 1; d <= n; d++) {
    const i = (start + d * direction + n) % n
    if (!r.players[i].place && !r.skips.includes(i) && !r.board?.folded.includes(i)) return i
  }
  return -1
}
function advance(r, start) {
  let next = nextIndex(r, start)
  const allPassed = r.passed.length && r.players.every((p, i) => p.place || r.passed.includes(i))
  const backToLeader = next === r.lead && (r.cfg.pass === 'round' || r.passed.length > 0)
  if (next === -1 || backToLeader || allPassed) {
    const lead = r.lead
    r.lead = null
    r.skips = []
    r.passed = []
    if (next === -1 || allPassed) next = nextIndex(r, lead ?? start)
    if (next === -1) {
      r.phase = 'finished'
      return
    }
    clearTable(r)
    r.log.push(r.players[next].name + ' relance.')
  }
  r.turn = next
}
function closeReply(r) {
  r.lastPlay = null
  r.matchOnly = false
}
function clearTable(r) {
  closeReply(r)
  r.used.push(...r.pile.splice(0))
  r.color = null
}
function draw(r, p, n, received) {
  if (!p) return 0
  let i = 0
  while (i < n) {
    if (!r.stock.length && r.cfg.recycle)
      r.stock = shuffle(r.used.splice(0).map(({ owner, ...card }) => card))
    if (!r.stock.length) break
    p.hand.push(r.stock.pop())
    if (received) received.card = p.hand.at(-1).id
    i++
  }
  sort(p)
  if (i) r.log.push(p.name + ' pioche ' + i + (i === 1 ? ' carte.' : ' cartes.'))
  return i
}
function take(r, index) {
  if (!r.pile.length || !r.players[index]) return
  if (r.cfg.showTrick && !r.board) r.lastTrick = [...r.pile]
  const p = r.players[index],
    last = r.players.every((q) => !q.hand.length)
  for (const c of r.pile) {
    // A protected discard is returned to its owner in exchange for a low card.
    if (!last && c.type === 'free' && c.owner !== index && r.players[c.owner]) {
      const owner = r.players[c.owner]
      owner.won.push(c)
      const unit = parsePoints(r.cfg.points).get('*')?.points || 0
      owner.bonus -= unit
      p.bonus += unit
    } else p.won.push(c)
  }
  p.tricks++
  closeReply(r)
  r.pile = []
  r.color = null
  r.turn = index
  r.log.push(p.name + ' gagne le pli.')
}
function score(r) {
  const { players, cfg } = r
  for (const p of players) p.points += p.bonus + p.won.reduce((s, c) => s + (c.points ?? 0), 0)
  if (r.taker !== null) {
    const team = players.filter((_, i) =>
      required(r.cfg) ? players[i].team === players[r.taker].team : i === r.taker || i === r.partner,
    )
    const keys = team.flatMap((p) => p.won).filter((c) => c.key).length
    const goals = items(cfg.goals).map(Number)
    const goal = goals[Math.min(keys, goals.length - 1)] ?? 0
    const total = team.reduce((s, p) => s + p.points, 0)
    const contract = cfg.auction[r.bid]
    const stake = (cfg.baseScore + Math.abs(total - goal)) * contract.factor
    r.result =
      contract.name +
      ' · ' +
      total +
      ' / ' +
      goal +
      ' pts · ' +
      keys +
      (keys > 1 ? ' cartes clés' : ' carte clé') +
      ' · ' +
      (total >= goal ? '+' : '−') +
      stake
    const made = total >= goal
    r.account = { seats: team.map((p) => players.indexOf(p)), points: total, goal, keys, stake, made }
    crown(r, made ? team : players.filter((p) => !team.includes(p)))
    if (!made) r.winner = 'Défense'
  } else {
    crown(
      r,
      leaders(r, (p) => p.points),
    )
  }
  r.phase = 'finished'
}
function forfeit(r, p) {
  const opponents = r.players.filter((q) => q !== p && (p.team == null || q.team !== p.team))
  check(opponents.length, 'Aucun adversaire.')
  r.phase = 'finished'
  crown(r, opponents)
  r.result = p.name + ' déclare forfait.'
  r.log.push(r.result)
}
function finishRanking(r) {
  const left = r.players.filter((q) => !q.place)
  if (left.length > 1) return
  if (left.length) left[0].place = r.order.length + 1
  const winner = r.players[r.order[0]] ?? left[0]
  r.phase = 'finished'
  crown(r, winners(r, [winner]))
}
// A snapshot prevents subsequent draws from leaking into an already authorised look.
function inspectHand(r, viewer, owner, seconds, hand = r.players[owner]?.hand) {
  if (owner < 0 || viewer === owner || r.board?.blind || !hand?.length) return
  const now = Date.now()
  const start = Math.max(now, r.inspections.at(-1)?.until ?? 0)
  r.inspections.push({
    id: ++r.reactionId,
    viewer,
    owner,
    seconds,
    until: start + seconds * 1000,
    cards: [...hand],
  })
}

// Never send a future snapshot, nor the identities of hidden cards to other seats.
export function inspectionView(r, me) {
  if (r.phase !== 'playing' || r.board?.blind) return null
  const now = Date.now()
  const current = r.inspections?.find((entry) => entry.until > now)
  if (!current) return null
  const { id, viewer, owner, seconds, until, cards } = current
  return {
    id,
    viewer,
    owner,
    seconds,
    remaining: until - now,
    count: cards.length,
    ...(me === viewer ? { cards } : {}),
  }
}

function run(r, on, p, cards, direct, phase = r.board?.step, previous) {
  const i = r.players.indexOf(p),
    flow = {
      again: false,
      skip: 0,
      from: on === 'play' && r.cfg.interrupt === 'origin' ? r.lastPlay?.origin : undefined,
    }
  const rules = direct ? [{ on, when: [], then: [direct] }] : r.cfg.rules
  const eligible = (rule) =>
    !rule.off &&
    rule.on === on &&
    (!rule.phase || rule.phase === phase) &&
    matches(rule, r, p, cards, previous)
  // Universal conditions observe the same event, before any effects mutate the table.
  const globals = rules.filter((rule) => rule.scope === 'global' && eligible(rule))
  const ordered = rules.filter((rule) => rule.scope !== 'global')
  for (const rule of [...globals, ...ordered]) {
    if (rule.scope !== 'global' && !eligible(rule)) continue
    if (!direct) r.trace.push(rule.name)
    for (const step of rule.then) {
      const { op, value } = step
      switch (op) {
        case 'forfeit':
          forfeit(r, p)
          break
        case 'matchNext':
          if (r.pile.length) r.matchOnly = true
          break
        case 'skip':
          flow.skip++
          break
        case 'reverse':
          r.direction *= -1
          break
        case 'again':
          flow.again = true
          r.turn = i
          break
        case 'stackDraw':
          flow.stack = {
            id: ++r.reactionId,
            total: (r.debt?.total || 0) + value,
            replies: step.same ? [cards[0].actionId, ...step.replies] : [...step.replies],
            optional: step.optional,
            keep: step.keep,
            ...(step.dispute ? { dispute: step.dispute, actor: i, value } : {}),
          }
          break
        case 'peek': {
          const owner =
            on === 'dispute'
              ? i === r.debt.actor
                ? r.debt.target
                : r.debt.actor
              : nextIndex(r, i, step.target === 'previous' ? -r.direction : r.direction)
          const proof = on === 'dispute' && i === r.debt.target ? r.disputeProof.hand : undefined
          inspectHand(r, i, owner, value, proof)
          break
        }
        case 'nextDraw':
          draw(r, r.players[nextIndex(r, flow.from ?? i)], value)
          break
        case 'selfDraw':
          draw(r, p, value)
          break
        case 'choose':
          r.stage = 'color'
          r.turn = i
          break
        case 'clear':
          clearTable(r)
          r.lead = null
          r.skips = []
          r.passed = []
          break
        case 'trick':
          if (r.pile.length) {
            take(r, strongest(r.pile).owner ?? i)
            flow.again = true
          }
          break
        case 'take':
          take(r, i)
          flow.again = true
          break
        case 'tokens':
          p.tokens += value
          break
        case 'points':
          p.points += value
          break
        case 'pot':
          p.tokens += r.pot
          r.pot = 0
          break
        case 'win':
          crown(r, winners(r, [p]))
          r.phase = 'finished'
          break
        case 'rank': {
          if (p.place) break
          r.order.push(i)
          p.place = r.order.length
          r.log.push(p.name + ' termine à la place ' + p.place + '.')
          finishRanking(r)
          break
        }
        case 'teams': {
          const totals = sizes(r.cfg).map(() => 0)
          for (const [j, q] of r.players.entries()) {
            q.points += q.won.reduce((n, c) => n + (c.points || 0), 0) + (j === r.turn ? value : 0)
            totals[q.team] += q.points
          }
          const high = Math.max(...totals)
          const taking = r.players[r.taker]?.team
          const won = totals.map(
            (v, i) => v === high && (i !== taking || totals.filter((t) => t === high).length === 1),
          )
          r.result =
            'Équipes · ' +
            totals.join(' – ') +
            (taking == null ? '' : won[taking] ? ' · contrat réussi' : ' · contrat chuté')
          r.account = { totals, taking: taking ?? null, made: taking == null ? null : won[taking] }
          crown(
            r,
            r.players.filter((q) => won[q.team]),
          )
          r.phase = 'finished'
          break
        }
        case 'score':
          score(r)
          break
        case 'redeal':
          return { ...flow, redeal: true }
        case 'end':
          r.phase = 'finished'
          break
        default:
          runSteps(r, p, [{ op, value }], cards, 0, shuffle, () => check(false))
          if (['next', 'nextHand', 'first', 'front', 'previous'].includes(op)) flow.moved = true
      }
      if (r.phase === 'finished') return flow
    }
    if (rule.scope === 'first') break
  }
  return flow
}
function finishTurn(r, i, flow) {
  if (r.phase !== 'playing' || !r.cfg.turns) return
  if (flow.stack) {
    const target = nextIndex(r, flow.from ?? i)
    check(target >= 0, 'Personne ne peut recevoir la pénalité.')
    r.turn = target
    r.debt = { ...flow.stack, target }
    closeReply(r)
    if (!r.debt.replies.length && !r.debt.dispute) payDebt(r, true)
    else r.log.push(r.players[target].name + ' doit répondre ou piocher ' + r.debt.total + ' cartes.')
    return
  }
  if (flow.again && !r.players[i].place) {
    closeReply(r)
    return
  }
  if (!flow.moved) advance(r, flow.from ?? i)
  for (let n = 0; n < flow.skip && r.phase === 'playing'; n++) skipOnce(r)
  if (r.matchOnly && r.phase === 'playing' && !matchingReply(r)) skipOnce(r)
}

// One missed turn breaks a sequence, without putting the player in the pass list.
function skipOnce(r) {
  const seat = r.turn
  r.log.push(r.players[seat].name + ' saute son tour.')
  closeReply(r)
  advance(r, seat)
}
function matchingReply(r) {
  const p = r.players[r.turn],
    top = r.pile.at(-1)
  const group = p.hand.filter((c) => sameFace(c, top))
  // Conditions on the first card (e.g. suit) may exclude only some copies.
  const max = single(r.cfg) ? 1 : group.length
  for (let i = 0; i < group.length; i++) {
    for (let n = 1; n <= max && i + n <= group.length; n++) {
      if (!blocked(r, p, group.slice(i, i + n))) return true
    }
  }
  return false
}
function resolveReserve(r) {
  const p = r.players[r.taker],
    contract = r.cfg.auction[r.bid]
  r.turn = 0
  r.stage = 'play'
  if (!r.reserve.length) return
  if (contract.stock === 'take') {
    r.dog = [...r.reserve]
    r.discard = r.reserve.length
    p.hand.push(...r.reserve.splice(0))
    sort(p)
    r.turn = r.taker
    r.stage = 'discard'
  } else if (contract.stock === 'keep') p.won.push(...r.reserve.splice(0))
}
// Only a taken reserve is revealed. Never derive the discard from the scoring pile.
export function sideCards(r, seat) {
  if (r.phase === 'lobby' || r.board) return {}
  const own = seat >= 0 && seat === r.taker
  const side = {}
  const hidden = (count) => Array(count).fill(null)
  const size = reserveSize(r.cfg, r.players.length)
  if (size) side.dog = r.dog?.length && (own || r.cfg.showDog) ? r.dog : hidden(size)
  if (r.setAside?.length)
    side.discard = own || r.cfg.showDiscard ? r.setAside : hidden(r.setAside.length)
  if (r.cfg.showTrick && r.lastTrick?.length) side.trick = r.lastTrick
  if (r.cfg.showUsed && r.used?.length) side.used = r.used.slice(-12).reverse()
  return side
}
export function callOptions(cfg, hand) {
  const suits = items(cfg.suits),
    ranks = items(cfg.ranks).reverse()
  for (const value of ranks) {
    const options = suits.filter((symbol) => !hand.some((c) => c.symbol === symbol && c.value === value))
    if (options.length) return options.map((symbol) => ({ value, symbol }))
  }
  return []
}
function preparation(r, p, m) {
  const { action, value } = m,
    i = r.players.indexOf(p)
  check(r.turn === i, 'Attends ton tour.')
  if (r.stage === 'bid') {
    check(
      action === 'bid' &&
        Number.isInteger(value) &&
        (value === -1 || (value > r.bid && value < r.cfg.auction.length)),
    )
    if (value !== -1) {
      r.bid = value
      r.taker = i
    }
    r.log.push(p.name + (value === -1 ? ' passe.' : ' annonce ' + r.cfg.auction[value].name + '.'))
    r.offers++
    const trumpChosen = r.cfg.trumpRanks && r.taker !== null
    if (!trumpChosen && r.offers < r.players.length && r.bid !== r.cfg.auction.length - 1) {
      r.turn = (i + 1) % r.players.length
      return
    }
    const flow = run(r, 'auctionEnd', r.taker === null ? p : r.players[r.taker], [])
    if (r.phase !== 'playing') return
    if (flow.redeal) {
      const first = (i + 2) % r.players.length
      distribute(r)
      r.turn = first
      r.log.push('Tous les joueurs ont passé. Nouvelle donne · ' + r.players[first].name + ' commence.')
      return
    }
    if (trumpChosen) {
      const symbol = r.cfg.auction[r.bid].name
      const ranks = items(r.cfg.trumpRanks),
        values = parsePoints(r.cfg.trumpPoints)
      for (const q of r.players)
        for (const card of q.hand)
          if (card.symbol === symbol) {
            card.type = 'trump'
            card.rank = ranks.indexOf(card.value)
            card.points = values.get(card.value)?.points ?? card.points
          }
      r.stage = 'play'
      r.turn = 0
      return
    }
    if (r.taker === null) {
      r.phase = 'finished'
      r.result = 'Tous les joueurs ont passé.'
      return
    }
    if (
      !required(r.cfg) &&
      r.cfg.partnerAt &&
      r.players.length >= r.cfg.partnerAt &&
      callOptions(r.cfg, r.players[r.taker].hand).length
    ) {
      r.turn = r.taker
      r.stage = 'call'
    } else resolveReserve(r)
  } else if (r.stage === 'call') {
    check(action === 'call' && Number.isInteger(value))
    const card = callOptions(r.cfg, p.hand)[value]
    check(card)
    r.call = card
    r.partner = r.players.findIndex((q) =>
      q.hand.some((c) => c.value === card.value && c.symbol === card.symbol),
    )
    r.log.push(p.name + ' appelle ' + card.value + card.symbol + '.')
    resolveReserve(r)
  } else if (r.stage === 'discard') {
    check(action === 'discard' && Array.isArray(m.ids) && m.ids.length === r.discard)
    const cards = p.hand.filter((c) => m.ids.includes(c.id))
    check(cards.length === r.discard)
    const valid = discardOrder(p.hand).slice(0, r.discard)
    check(
      cards.reduce((s, c) => s + weight(c), 0) === valid.reduce((s, c) => s + weight(c), 0),
      'Écarte d’abord les cartes ordinaires, puis les atouts si nécessaire.',
    )
    r.setAside = cards
    p.won.push(...cards)
    p.hand = p.hand.filter((c) => !m.ids.includes(c.id))
    r.turn = 0
    r.discard = 0
    r.stage = 'play'
  } else if (r.stage === 'color') {
    check(action === 'color' && items(r.cfg.suits).includes(value))
    r.color = value
    r.stage = 'play'
    r.log.push((r.cfg.colors ? 'Couleur' : 'Famille') + ' choisie · ' + value)
    finishTurn(r, i, r.flow)
    r.flow = null
  } else check(false)
}
const weight = (c) => (c.protected ? 2 : c.type === 'trump' ? 1 : 0)
const discardOrder = (hand) => [...hand].sort((a, b) => weight(a) - weight(b))

function penalty(r, p, n) {
  const count = draw(r, p, n)
  if (count < n) r.log.push('Pioche épuisée · ' + count + ' sur ' + n + ' cartes distribuées.')
}

// Keep the evidence private. A report can change the hand before the dispute is settled.
function evidence(r, p, played) {
  if (!played.actionId) return null
  const rule = r.cfg.rules.find((rule) => !rule.off && stackId(rule) === played.actionId)
  const dispute = rule?.then.find((s) => s.op === 'stackDraw')?.dispute
  if (!dispute) return null
  const top = r.pile.at(-1),
    suit = r.color || top?.symbol
  const others = p.hand.filter((c) => c !== played)
  const has = (key) => {
    switch (key) {
      case 'suit':
        return !!suit && others.some((c) => c.type !== 'wild' && c.symbol === suit)
      case 'rank':
        return others.some((c) => sameFace(c, top))
      case 'playable':
        return others.some((c) => !blocked(r, p, [c]))
      case 'wild':
        return others.some((c) => c.type === 'wild')
      case 'action':
        return others.some((c) => !!c.actionId)
      case 'ordinary':
        return others.some((c) => c.type === 'normal' && !c.actionId)
      case 'last':
        return p.hand.length === 1
      case 'stacked':
        return !!r.debt
      default:
        return false
    }
  }
  const valid = dispute.any ? criteriaOf(dispute).some(has) : criteriaOf(dispute).every(has)
  const outcome = valid ? dispute.success : dispute.failure
  const showHand = outcome.then?.some((s) => s.op === 'peek' && s.who === 'challenger')
  return { valid, hand: showHand ? others : undefined }
}

function payDebt(r, automatic = false, challenged = false) {
  const { total, target, dispute, actor, value } = r.debt
  let { keep } = r.debt,
    owed = total
  if (challenged) {
    check(dispute && r.disputeProof, 'Cette pioche ne peut pas être contestée.')
    const outcome = r.disputeProof.valid ? dispute.success : dispute.failure
    keep = outcome.keep
    r.verdict = r.disputeProof.valid ? 'Contestation justifiée' : 'Contestation refusée'
    r.log.push(r.verdict + '.')
    // Run the same immediate actions as a rule, before settling the disputed draw.
    for (const step of outcome.then ?? []) {
      const seat = step.who === 'actor' ? actor : target
      run(r, 'dispute', r.players[seat], [], step)
    }
    // Only the most recent increment is in dispute. Earlier draws are still owed.
    if (outcome.effect === 'accept') owed += outcome.extra
    else {
      owed -= value
      if (outcome.effect === 'return') penalty(r, r.players[actor], value + outcome.extra)
    }
  }
  r.debt = null
  r.disputeProof = null
  if (!automatic) closeNotices(r)
  closeReply(r)
  if (owed) penalty(r, r.players[target], owed)
  if (keep && !owed) return
  if (keep && legalPlay(r, r.players[target])) r.pickState = { paid: true }
  else if (keep) {
    r.log.push(r.players[target].name + ' ne peut rien poser après la pénalité. Tour terminé.')
    advance(r, target)
  } else skipOnce(r)
}

// One draw event per card. A forced draw never enters this loop.
function voluntaryDraw(r, p, i) {
  const d = r.cfg.drawPolicy
  check(canDraw(r, p), 'Tu ne peux pas piocher maintenant.')
  closeNotices(r)
  closeReply(r)
  r.trace = []
  const pick = (r.pickState ??= { count: 0 })
  let flow
  // Other draw rules can replenish the stock. Bound one automatic sequence to
  // the cards available at its start, even with unlimited manual draws.
  let remaining = r.stock.length + (r.cfg.recycle ? r.used.length : 0)
  do {
    if (!draw(r, p, 1, pick)) break
    pick.count++
    flow = run(r, 'draw', p, [], null, r.board?.step)
    if (r.phase !== 'playing') return
  } while (d.after === 'until' && --remaining > 0 && canDraw(r, p))
  if (d.after !== 'end' && (legalPlay(r, p) || canDraw(r, p))) return
  r.pickState = null
  finishTurn(r, i, flow)
}

function closeNotices(r) {
  r.notices = r.notices.filter((n) => n.until)
}
function openNotice(r, p, i, before, armed) {
  const a = r.cfg.announcement
  if (!a || r.phase !== 'playing' || before <= a.count || p.hand.length !== a.count || p.place) return
  const now = Date.now()
  r.notices.push({
    id: ++r.reactionId,
    seat: i,
    said: armed === true,
    opened: now,
    until: a.seconds ? now + a.seconds * 1000 : 0,
  })
  if (armed === true) r.log.push(p.name + ' annonce « ' + a.label + ' ».')
}

function react(r, p, i, m) {
  const n = r.notices.find((v) => v.id === m.reaction),
    a = r.cfg.announcement
  check(n && n.id === m.reaction && (!n.until || n.until > Date.now()), 'Cette annonce est terminée.')
  const target = r.players[n.seat]
  check(mayReport(r, i, n), 'Signalement indisponible.')
  if (n.said) {
    check(m.confirmed === true && a.falsePenalty > 0, 'Cette personne a déjà annoncé.')
    n.challenged = true
    r.log.push(p.name + ' a signalé à tort.')
    penalty(r, p, a.falsePenalty)
  } else {
    r.notices = r.notices.filter((v) => v.id !== n.id)
    r.log.push(p.name + ' signale l’oubli de ' + target.name + '.')
    penalty(r, target, a.penalty)
  }
}

// Timers are owned by the host (server or local sandbox), never by a remote client.
export function nextReaction(r, localSeat) {
  if (r.phase !== 'playing') return
  const now = Date.now()
  const deadline = r.inspections?.[0]?.until
  let wake =
    deadline === undefined
      ? undefined
      : {
          displayOnly: true,
          delay: Math.max(0, deadline - now),
          fire() {
            r.inspections = r.inspections.filter((entry) => entry.until > Date.now())
          },
        }
  for (const n of r.notices) {
    const bot = n.said
      ? -1
      : r.players.findIndex(
          (p, i) => (p.bot || (localSeat !== undefined && i !== localSeat)) && mayReport(r, i, n),
        )
    const reportAt = n.opened + 2600
    const report = bot >= 0 && (!n.until || reportAt < n.until)
    if (!report && !n.until) continue
    const delay = Math.max(0, (report ? reportAt : n.until) - now)
    if (wake && wake.delay <= delay) continue
    wake = {
      delay,
      fire() {
        if (!r.notices.includes(n) || r.phase !== 'playing') return
        if (n.until && n.until <= Date.now())
          r.notices = r.notices.filter((v) => !v.until || v.until > Date.now())
        else if (report && !n.said && mayReport(r, bot, n))
          act(r, r.players[bot], { action: 'report', reaction: n.id })
      },
    }
  }
  return wake
}

export function act(r, p, m) {
  const i = r.players.indexOf(p)
  check(i >= 0)
  const execute = (draft) => {
    perform(draft, draft.players[i], m)
    if (draft.phase !== 'playing') {
      draft.notices = []
      draft.inspections = []
      draft.debt = draft.pickState = draft.disputeProof = null
    } else if (draft.cfg.announcement) {
      draft.notices = draft.notices.filter(
        (n) =>
          draft.players[n.seat].hand.length === draft.cfg.announcement.count &&
          !draft.players[n.seat].place &&
          (!n.until || n.until > Date.now()),
      )
    }
  }
  if (
    r.board ||
    r.debt ||
    r.cfg.drawPolicy ||
    r.cfg.announcement ||
    r.cfg.rules.some((v) => v.then.some((t) => t.op === 'stackDraw'))
  )
    return transaction(r, execute)
  execute(r)
}
function perform(r, p, m) {
  check(r.phase === 'playing', 'La manche est terminée.')
  const { action, ids, amount } = m,
    i = r.players.indexOf(p),
    { cfg } = r
  check(i >= 0 && !p.place && !r.board?.folded.includes(i))
  check(action !== 'announce', 'L’annonce doit être préparée avant la pose.')
  if (action === 'report') return react(r, p, i, m)
  if (r.stage !== 'play') return preparation(r, p, m)
  r.verdict = null
  if (r.debt) {
    check(i === r.debt.target && m.reaction === r.debt.id, 'Cette pénalité n’est plus disponible.')
    if (action === 'dispute') return payDebt(r, false, true)
    if (action === 'pay') {
      check(canPay(r, p), 'Tu dois répondre à la pénalité.')
      return payDebt(r)
    }
    check(action === 'play', 'Réponds au cumul ou pioche.')
  }
  if (action === 'finish') {
    check(i === r.turn && (r.pickState || stranded(r, p)), 'Fin de tour impossible.')
    if (
      !r.pickState &&
      r.players.every(
        (player, index) =>
          player.place || r.skips.includes(index) || stranded({ ...r, turn: index }, player),
      )
    ) {
      r.phase = 'finished'
      r.result = 'Pioche épuisée · aucune pose possible.'
      return
    }
    r.pickState = null
    closeNotices(r)
    closeReply(r)
    advance(r, i)
    return
  }
  if (r.pickState) check(i === r.turn && ['play', 'draw'].includes(action), 'Joue ou termine ton tour.')
  if (r.board && (m.action === 'move' || !normal(r))) return moveBoard(r, p, m, shuffle, run)
  if (action === 'bet' || action === 'collect') {
    check(cfg.tokens)
    if (action === 'bet') {
      check(Number.isInteger(amount) && amount > 0 && amount <= p.tokens, 'Mise invalide.')
      p.tokens -= amount
      r.pot += amount
      r.log.push(p.name + ' mise ' + amount + '.')
      r.trace = []
      run(r, 'bet', p, [])
    } else {
      check(r.pot)
      p.tokens += r.pot
      r.pot = 0
      r.log.push(p.name + ' encaisse le pot.')
    }
    return
  }
  if (action === 'trick') {
    check(cfg.collect && r.pile.length)
    take(r, i)
    r.trace = []
    run(r, 'collect', p, [])
    return
  }
  const cutting = cfg.turns && r.turn !== i
  check(!cutting || action === 'play', 'Attends ton tour.')
  const before = p.hand.length
  const top = r.pile.at(-1),
    priorSuit = r.color || top?.symbol
  let cards = [],
    previous
  if (action === 'play') {
    check(Array.isArray(ids) && ids.length)
    cards = p.hand.filter((c) => ids.includes(c.id))
    check(cards.length === ids.length, 'Sélection invalide.')
    check(!cutting || (cards.length === 1 && canInterrupt(r, i, cards[0])), 'Attends ton tour.')
    const reason = blocked(r, p, cards)
    check(!reason, reason)
    r.disputeProof = evidence(r, p, cards[0])
    r.pickState = null
    closeNotices(r)
    p.hand = p.hand.filter((c) => !ids.includes(c.id))
    const origin = cutting ? r.lastPlay.origin : i
    if (cutting) r.turn = i
    if (r.lastPlay) previous = r.pile.at(-1)
    if (cfg.replace) clearTable(r)
    r.passed = []
    r.lastPlay = { origin, actor: i, count: cards.length }
    r.pile.push(...cards.map((c) => ({ ...c, owner: i })))
    if (cfg.pass === 'round' || (cfg.pass === 'turn' && cfg.replace)) r.lead = i
    r.log.push(
      p.name +
        (cutting ? ' coupe avec ' : ' joue ') +
        cards.map((c) => c.value + (cfg.colors && c.symbol ? ' ' : '') + c.symbol).join(' ') +
        '.',
    )
  } else if (action === 'pass') {
    check(canPass(r), 'Impossible de passer.')
    closeNotices(r)
    closeReply(r)
    if (cfg.pass === 'forfeit') return forfeit(r, p)
    if (cfg.pass === 'hand') {
      p.place = r.players.filter((q) => !q.folded).length
      p.folded = true
      r.log.push(p.name + ' se couche pour la manche.')
      finishRanking(r)
      if (r.phase === 'finished') return
    } else {
      if (cfg.pass === 'round') r.skips.push(i)
      if (cfg.pass === 'turn' && cfg.replace && r.pile.length && !r.passed.includes(i)) r.passed.push(i)
      r.log.push(p.name + ' passe.')
    }
  } else if (action === 'draw') {
    if (cfg.drawPolicy) return voluntaryDraw(r, p, i)
    check(cfg.draw && !r.matchOnly)
    closeNotices(r)
    if (!draw(r, p, 1)) {
      check(cfg.recycle, 'Pioche vide.')
      r.phase = 'finished'
      r.result = 'Pioche épuisée.'
      return
    }
    closeReply(r)
  } else check(false)
  r.trace = []
  const flow = run(r, action, p, cards, null, r.board?.step, previous)
  if (action === 'play') {
    check(!r.debt || flow.stack || r.phase === 'finished', 'Cette réponse ne déclenche pas le cumul.')
    r.debt = null
    if (!flow.stack?.dispute) r.disputeProof = null
    else {
      const keys = criteriaOf(flow.stack.dispute)
      if (keys.includes('suit')) flow.stack.reference = priorSuit
      if (keys.includes('rank')) {
        flow.stack.rankReference = top?.value
        if (!keys.includes('suit')) flow.stack.reference = top?.value
      }
    }
    openNotice(r, p, i, before, m.armed)
  }
  if (r.stage === 'color') r.flow = flow
  else finishTurn(r, i, flow)
}

export function botMove(r) {
  const p = r.players[r.turn],
    play = (m) => act(r, p, { ...m, armed: true, reaction: r.debt?.id })
  if (r.stage === 'bid') return play({ action: 'bid', value: r.bid === -1 ? 0 : -1 })
  if (r.stage === 'call') return play({ action: 'call', value: 0 })
  if (r.stage === 'discard')
    return play({
      action: 'discard',
      ids: discardOrder(p.hand)
        .slice(0, r.discard)
        .map((c) => c.id),
    })
  if (r.stage === 'color') return play({ action: 'color', value: items(r.cfg.suits)[0] })
  if (!normal(r)) return boardBot(r, play, randomInt)
  if (r.debt || r.cfg.drawPolicy || r.pickState) {
    const cards = legalPlay(r, p)
    if (cards) return play({ action: 'play', ids: cards.map((c) => c.id) })
    if (r.debt) return play({ action: 'pay' })
    if (canDraw(r, p)) return play({ action: 'draw' })
    if (r.pickState || stranded(r, p)) return play({ action: 'finish' })
  }
  for (const c of p.hand) {
    const group = single(r.cfg) ? [c] : p.hand.filter((q) => q.value === c.value)
    if (group[0] !== c && blocked(r, p, [c]) === undefined) return play({ action: 'play', ids: [c.id] })
    if (group[0] !== c) continue
    for (let n = 1; n <= group.length; n++) {
      const cards = group.slice(0, n)
      if (!blocked(r, p, cards)) return play({ action: 'play', ids: cards.map((x) => x.id) })
    }
  }
  if (canDraw(r, p)) return play({ action: 'draw' })
  if (canPass(r)) return play({ action: 'pass' })
  if (stranded(r, p)) return play({ action: 'finish' })
  r.phase = 'finished'
  r.result = 'Aucun coup trouvé par le robot. Vérifie les conditions.'
}
