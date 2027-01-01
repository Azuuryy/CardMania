import { items, blocked } from './rules.js'
import { amount, current, library, inputOf, uses } from './library.js'
// Only board is public. Reserve piles, concealed plays and the dealer's hole card
// stay on the authoritative table. All moves are rechecked against that table.
const requireMove = (ok, msg = 'Action indisponible.') => {
  if (!ok) throw Error(msg)
}
const label = (c) => c.value + c.symbol
const names = (players) => players.map((p) => p.name).join(' et ')
import { winners, crown, leaders as best, totals } from './teams.js'
function end(r, players, result) {
  crown(r, winners(r, players))
  r.result = result
  r.phase = 'finished'
  r.log.push(result)
}
function next(r, active = () => true) {
  for (let d = 1; d <= r.players.length; d++) {
    const i = (r.turn + d * r.direction + r.players.length) % r.players.length
    if (active(r.players[i], i)) {
      r.turn = i
      return
    }
  }
}
function pairs(r, p) {
  const keep = []
  for (const c of p.hand) {
    const match = keep.findIndex((x) => x.value === c.value)
    if (match < 0) keep.push(c)
    else {
      p.won.push(keep.splice(match, 1)[0], c)
      p.points++
    }
  }
  p.hand = keep
}
function places(r, p) {
  if (!p.hand.length && !p.place) {
    p.place = r.order.push(r.players.indexOf(p))
    r.log.push(p.name + ' a vidé sa main.')
  }
}
function pay(r, p, n) {
  requireMove(p.tokens >= n, 'Jetons insuffisants.')
  p.tokens -= n
  r.pot += n
}
function compare(r, burn) {
  const { players } = r
  let indices = players.map((_, i) => i).filter((i) => players[i].hand.length)
  requireMove(indices.length)
  const pool = []
  let ties = 0
  while (indices.length) {
    const faces = []
    for (const i of indices) {
      const hand = players[i].hand
      if (ties) pool.push(...hand.splice(0, Math.min(hand.length - 1, burn)))
      const c = hand.shift()
      faces.push({ ...c, owner: i })
      pool.push(c)
    }
    r.pile = faces
    const high = Math.max(...faces.map((c) => c.rank))
    const top = faces.filter((c) => c.rank === high).map((c) => c.owner)
    indices = top.filter((i) => players[i].hand.length)
    if (top.length === 1 || indices.length < 2) {
      r.contest = { pool, winners: indices.length ? indices : top, ties }
      return
    }
    ties++
  }
}
export function total(hand, limit) {
  let sum = hand.reduce((n, c) => n + (c.points || 0), 0)
  for (const c of hand) if (c.key && sum > limit) sum -= c.points - 1
  return sum
}
const hands = [
  'Hauteur',
  'Paire',
  'Double paire',
  'Brelan',
  'Suite',
  'Couleur',
  'Full',
  'Carré',
  'Quinte flush',
]
export function evaluateFive(cards) {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a)
  const counts = new Map()
  for (const n of ranks) counts.set(n, (counts.get(n) || 0) + 1)
  const order = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || b - a)
  const flush = cards.every((c) => c.symbol === cards[0].symbol)
  const wheel = ranks.join(',') === '12,3,2,1,0'
  const run = order.length === 5 && (wheel || ranks[0] - ranks[4] === 4)
  const n = counts.get(order[0]),
    m = counts.get(order[1])
  const type =
    run && flush
      ? 8
      : n === 4
        ? 7
        : n === 3 && m === 2
          ? 6
          : flush
            ? 5
            : run
              ? 4
              : n === 3
                ? 3
                : n === 2 && m === 2
                  ? 2
                  : n === 2
                    ? 1
                    : 0
  const digits = run ? [wheel ? 3 : ranks[0]] : order
  let score = type
  for (let i = 0; i < 5; i++) score = score * 40 + (digits[i] ?? 0)
  return { score, name: hands[type] }
}
function canGroup(group, sets, minimum = 3) {
  if (group.length < minimum) return false
  if (group.every((c) => c.value === group[0].value)) return true
  if (sets) return false
  const ordered = group.slice().sort((a, b) => a.rank - b.rank)
  return ordered.every((c, i) => c.symbol === ordered[0].symbol && c.rank === ordered[0].rank + i)
}
function groupTarget(b, sets, cards, i, minimum = 3) {
  return b.groups.find(
    (g) => (!sets || g.owner === i) && canGroup([...g.cards, ...cards], sets, minimum),
  )
}
function adjacent(a, c, cfg) {
  const diff = Math.abs(a.rank - c.rank)
  return diff === 1 || diff === items(cfg.ranks).length - 1
}

const count = (p) => p?.hand?.length ?? p?.count ?? 0
const active = (r) => r.players.map((_, i) => i).filter((i) => !r.board.folded.includes(i))
function condition(t, r, p, hand, cards) {
  const { board: b, cfg, players, pile } = r,
    stock = r.stock?.length ?? r.stock
  const i = r.me ?? players.indexOf(p)
  const uniform = (q) => q.hand?.length && q.hand.every((c) => c.value === q.hand[0].value)
  const team = (ally) =>
    players.some((q, j) => i !== j && (players[i].team === players[j].team) === ally && uniform(q))
  switch (t) {
    case 'always':
      return true
    case 'pile':
      return !!pile.length
    case 'stock':
      return stock > 0
    case 'dry':
      return !stock
    case 'empty':
      return !hand.length
    case 'hasCards':
      return !!hand.length
    case 'last':
      return players.filter((q) => count(q) > 0).length <= 1
    case 'alone':
      return active(r).length === 1
    case 'goal':
      return p.points >= cfg.limit
    case 'rounds':
      return b.round >= cfg.limit
    case 'above':
      return total(hand, cfg.limit) >= cfg.limit
    case 'below':
      return total(hand, cfg.limit) < cfg.limit
    case 'canHit':
      return stock > 0 && total(hand, cfg.limit) < cfg.limit
    case 'done':
      return !b.queue.length
    case 'queued':
      return !!b.queue.length
    case 'open':
      return b.open
    case 'closed':
      return !b.open
    case 'fullVote':
      return b.votes.length === players.length
    case 'fresh':
      return !b.votes.includes(i)
    case 'repeat':
      return b.repeat
    case 'safeLast':
      return !b.repeat && !stock
    case 'stop':
      return b.repeat || !stock
    case 'concealed':
      return !!b.count
    case 'ongoing':
      return !b.count || !!count(players[b.last])
    case 'pending':
      return b.count > 0 && !count(players[b.last])
    case 'truth':
      return b.truth === true
    case 'falsehood':
      return b.truth === false
    case 'previousOut':
      return players[b.last] && !count(players[b.last])
    case 'allySet':
      return team(true)
    case 'enemySet':
      return team(false)
    case 'noAlly':
      return !team(true)
    case 'noEnemy':
      return !team(false)
    case 'noChoices':
      return !players.some((q) => q.hand?.some((c) => pile.some((x) => adjacent(c, x, cfg))))
    case 'noReserve':
      return !b.left?.some(Boolean)
    case 'noMatch':
      return b.stuck
    case 'active':
      return !p.place
    case 'picked':
      return cards.length > 0
    case 'single':
      return cards.length === 1
    case 'matching':
      return cards.length > 0 && cards.every((c) => c.value === cards[0].value)
    case 'hasTokens':
      return p.tokens >= cfg.limit
  }
  return false
}

export function commands(r, i, hand, cards) {
  const phase = current(r)
  if (
    !phase ||
    r.stage !== 'play' ||
    r.phase !== 'playing' ||
    r.players[i].place ||
    r.board?.folded.includes(i) ||
    (r.cfg.turns && r.turn !== i)
  )
    return []
  const out = []
  for (const move of phase.moves) {
    const input = inputOf(move)
    const shown = condition(move.when, r, r.players[i], hand, cards)
    if (!shown && !['picked', 'single', 'matching', 'canHit'].includes(move.when)) continue
    const slots = ['slot', 'adjacent'].includes(input)
    const max =
      input === 'optional'
        ? amount(
            r.cfg,
            move.steps.find((s) => s.op === 'swap'),
          )
        : 0
    for (let slot = 0; slot < (slots ? r.pile.length : 1); slot++) {
      const valid =
        !input ||
        (input === 'many'
          ? !!cards.length
          : input === 'optional'
            ? cards.length <= max
            : cards.length === 1)
      const allowed = shown && valid && (input !== 'adjacent' || adjacent(cards[0], r.pile[slot], r.cfg))
      const money = move.steps.find((s) => s.op === 'pay')
      const hint = slots
        ? label(r.pile[slot])
        : money
          ? amount(r.cfg, money)
          : move.steps.some((s) => s.op === 'conceal')
            ? r.board.suit
            : move.steps.some((s) => s.op === 'vote')
              ? r.board.votes.length + '/' + r.players.length
              : ''
      out.push({ id: move.id, text: move.name + (hint ? ' · ' + hint : ''), allowed, slot, slots, move })
    }
  }
  return out
}
function drawSlot(r, n) {
  requireMove(r.stock.length >= n, 'Pioche insuffisante.')
  return r.stock.splice(-n).reverse()
}
export function runSteps(r, p, steps, cards, slot, shuffle, effect) {
  const { cfg, board: b, players } = r,
    i = players.indexOf(p)
  const takeCards = () => {
    requireMove(cards.length && cards.every((c) => p.hand.includes(c)))
    p.hand = p.hand.filter((c) => !cards.includes(c))
  }
  const eligible = () => active(r).map((j) => players[j])
  const suits = items(cfg.suits)
  for (const s of steps) {
    if (r.phase !== 'playing') return
    if (!condition(s.if ?? 'always', r, p, p.hand, cards)) continue
    const n = amount(cfg, s)
    switch (s.op) {
      case 'go':
        b.step = n
        break
      case 'advance':
        requireMove(current(r), 'Ajoute une phase de destination.')
        b.step = cfg.phases[(cfg.phases.indexOf(current(r)) + 1) % cfg.phases.length].id
        break
      case 'queue':
        b.queue = active(r)
        break
      case 'shift':
        requireMove(b.queue[0] === i, 'File de tours incohérente.')
        b.queue.shift()
        break
      case 'front':
        requireMove(b.queue.length, 'File de tours vide.')
        r.turn = b.queue[0]
        break
      case 'next':
        next(r, (q, j) => !q.place && !b.folded.includes(j))
        break
      case 'first':
        r.turn = 0
        break
      case 'nextHand':
        next(r, (q) => q.hand.length)
        break
      case 'fold':
        requireMove(!b.folded.includes(i) && active(r).length > 1)
        b.folded.push(i)
        break
      case 'reveal':
        for (const c of drawSlot(r, n)) {
          b.repeat = r.pile.some((x) => x.symbol === c.symbol)
          r.pile.push(c)
          if (b.repeat) b.message = label(c) + ' en double'
        }
        break
      case 'bury':
        r.hidden.push(...drawSlot(r, n))
        break
      case 'unbury':
        r.pile.push(...r.hidden.splice(0))
        break
      case 'emptyHands':
        for (const q of players) r.stock.push(...q.hand.splice(0))
        shuffle(r.stock)
        break
      case 'blind':
        for (const q of players) shuffle(q.hand)
        b.blind = true
        break
      case 'compare':
        compare(r, n)
        break
      case 'award': {
        requireMove(r.contest)
        const { pool, winners, ties } = r.contest
        pool.forEach((c, j) => players[winners[j % winners.length]].hand.push(c))
        for (const j of winners) players[j].tricks++
        b.message =
          (ties ? 'Égalité départagée · ' : '') +
          names(winners.map((j) => players[j])) +
          ' · ' +
          pool.length +
          ' cartes'
        r.log.push(b.message)
        r.contest = null
        break
      }
      case 'round':
        b.round++
        break
      case 'pick':
        p.hand.push(...drawSlot(r, n))
        break
      case 'pileDraw':
        requireMove(r.pile.length)
        p.hand.push(r.pile.pop())
        break
      case 'steal': {
        const q = players
          .slice(i + 1)
          .concat(players.slice(0, i))
          .find((q) => q.hand.length)
        requireMove(q, 'Aucun voisin avec des cartes.')
        p.hand.push(shuffle(q.hand).pop())
        break
      }
      case 'pairs':
        players.forEach((q) => pairs(r, q))
        break
      case 'places':
        players.forEach((q) => places(r, q))
        break
      case 'trade': {
        const c = r.pile[slot]
        requireMove(c)
        takeCards()
        p.hand.push(c)
        r.pile[slot] = cards[0]
        break
      }
      case 'vote':
        requireMove(!b.votes.includes(i))
        b.votes.push(i)
        break
      case 'resetVotes':
        b.votes = []
        break
      case 'redraw': {
        const size = r.pile.length
        r.used.push(...r.pile.splice(0))
        if (r.stock.length < size) r.stock.push(...shuffle(r.used.splice(0)))
        r.pile = r.stock.splice(0, size)
        break
      }
      case 'split':
        r.reserves = players.map(() => [])
        r.stock.splice(0).forEach((c, j) => r.reserves[j % players.length].push(c))
        b.left = r.reserves.map((a) => a.length)
        break
      case 'replaceSlot':
        requireMove(r.pile[slot] && adjacent(cards[0], r.pile[slot], cfg))
        takeCards()
        r.used.push(r.pile.splice(slot, 1, cards[0])[0])
        break
      case 'refill':
        if (r.reserves[i]?.length) p.hand.push(r.reserves[i].pop())
        b.left = r.reserves.map((a) => a.length)
        break
      case 'refresh': {
        const possible = (x) => players.some((q) => q.hand.some((c) => adjacent(c, x, cfg)))
        requireMove(!r.pile.some(possible), 'Une carte peut encore être jouée.')
        if (r.reserves.some((a) => a.length)) {
          for (const [j, a] of r.reserves.entries())
            if (a.length && r.pile[j]) r.used.push(r.pile.splice(j, 1, a.pop())[0])
          b.left = r.reserves.map((a) => a.length)
        } else {
          const size = r.pile.length
          r.used.push(...r.pile)
          shuffle(r.used)
          r.pile = r.used.splice(0, size)
          if (!r.pile.some(possible)) {
            const k = r.used.findIndex(possible)
            if (k >= 0 && size) r.used.push(r.pile.splice(0, 1, r.used.splice(k, 1)[0])[0])
            else b.stuck = true
          }
        }
        break
      }
      case 'family':
        b.suit = suits[(suits.indexOf(b.suit) + 1) % suits.length]
        break
      case 'conceal':
        takeCards()
        r.hidden.push(cards[0])
        b.count = r.hidden.length
        b.last = i
        delete b.truth
        break
      case 'inspect':
        requireMove(r.hidden.length && b.suit)
        b.truth = r.hidden.at(-1).symbol === b.suit
        break
      case 'penalty':
      case 'giveBack': {
        const q = s.op === 'penalty' ? p : players[b.last]
        requireMove(q && r.hidden.length)
        r.log.push(
          label(r.hidden.at(-1)) + ' · ' + q.name + ' ramasse ' + r.hidden.length + ' carte(s).',
        )
        q.hand.push(...r.hidden.splice(0))
        b.count = 0
        break
      }
      case 'previous':
        requireMove(players[b.last])
        r.turn = b.last
        break
      case 'winLast':
        requireMove(players[b.last])
        end(r, [players[b.last]], 'Annonce validée.')
        break
      case 'allies':
      case 'enemies':
        end(
          r,
          players.filter((_, j) => (players[j].team === players[i].team) === (s.op === 'allies')),
          'Annonce de ' + p.name,
        )
        break
      case 'set':
      case 'meld': {
        const sets = s.op === 'set'
        const target = groupTarget(b, sets, cards, i, n)
        requireMove(
          target || canGroup(cards, sets, n),
          'Choisis un groupe valide ou complète un groupe posé.',
        )
        takeCards()
        if (target) target.cards.push(...cards)
        else b.groups.push({ owner: i, cards })
        break
      }
      case 'requireGroup':
        if (!p.hand.length || (p.hand.length === 1 && steps.some((s) => ['set', 'meld'].includes(s.op))))
          requireMove(
            b.groups.some((g) => g.owner === i && g.cards.length >= cfg.limit),
            'Complète un groupe de ' + cfg.limit + ' cartes pour sortir.',
          )
        break
      case 'discard':
      case 'lay':
        takeCards()
        r.pile.push(...cards.map((c) => ({ ...c, owner: i })))
        break
      case 'swap':
        requireMove(cards.length <= n)
        if (cards.length) {
          takeCards()
          r.used.push(...cards)
          p.hand.push(...drawSlot(r, cards.length))
        }
        break
      case 'ante':
        for (const q of players) pay(r, q, n)
        break
      case 'charge':
        for (const q of players) {
          requireMove(q.tokens >= n, 'Jetons insuffisants.')
          q.tokens -= n
        }
        break
      case 'pay':
        pay(r, p, n)
        break
      case 'open':
        b.open = true
        b.queue = []
        for (let d = 1; d < players.length; d++) {
          const j = (i + d) % players.length
          if (!b.folded.includes(j)) b.queue.push(j)
        }
        break
      case 'close':
        b.open = false
        break
      case 'bankDraw':
        while (total(r.pile, cfg.limit) < n && r.stock.length) r.pile.push(r.stock.pop())
        break
      case 'compareTotal': {
        const bank = total(r.pile, cfg.limit),
          natural = bank === cfg.limit && r.pile.length === 2
        const winners = [],
          ties = [],
          bonus = []
        for (const [j, q] of players.entries()) {
          const score = (q.points = total(q.hand, cfg.limit)),
            perfect = score === cfg.limit && q.hand.length === 2
          if (score > cfg.limit) continue
          if (!natural && (perfect || bank > cfg.limit || score > bank)) {
            winners.push(j)
            if (perfect) bonus.push(j)
          } else if (score === bank && natural === perfect) ties.push(j)
        }
        r.comparison = { winners, ties, bonus, bank }
        break
      }
      case 'payout':
      case 'payoutBonus': {
        const result = r.comparison
        requireMove(result?.ties)
        if (s.op === 'payoutBonus') result.bonus.forEach((j) => (players[j].tokens += n))
        else {
          result.winners.forEach((j) => (players[j].tokens += n * 2))
          result.ties.forEach((j) => (players[j].tokens += n))
        }
        break
      }
      case 'compareFive': {
        const indices = active(r)
        requireMove(
          indices.length && eligible().every((q) => q.hand.length === 5),
          'Il faut cinq cartes en main.',
        )
        const values = indices.map((j) => evaluateFive(players[j].hand))
        const high = Math.max(...values.map((v) => v.score))
        const winners = indices.filter((_, k) => values[k].score === high)
        r.comparison = {
          winners,
          title: indices.length === 1 ? 'Abandon' : values.find((v) => v.score === high).name,
          pot: r.pot,
        }
        b.reveal =
          indices.length > 1
            ? indices.map((j, k) => ({
                name: players[j].name,
                cards: players[j].hand.slice(),
                kind: values[k].name,
              }))
            : []
        break
      }
      case 'splitPot': {
        const winners = r.comparison?.winners
        requireMove(winners?.length)
        winners.forEach(
          (j, k) =>
            (players[j].tokens +=
              Math.floor(r.pot / winners.length) + Number(k < r.pot % winners.length)),
        )
        r.pot = 0
        break
      }
      case 'results': {
        const result = r.comparison
        requireMove(result)
        end(
          r,
          result.winners.map((j) => players[j]),
          result.title
            ? result.title + ' · ' + result.pot + ' jetons'
            : 'Banque · ' +
                result.bank +
                ' · ' +
                players
                  .map((q) => q.name + ' ' + q.points + ' (' + (q.tokens - cfg.tokens) + ')')
                  .join(' · '),
        )
        break
      }
      case 'bank':
        p.points += r.pile.length
        b.message = p.name + ' garde ' + r.pile.length + ' pt(s)'
        break
      case 'best':
        end(
          r,
          best(r, (q) => q.points),
          'Meilleur score · ' + Math.max(...totals(r, (q) => q.points).values()),
        )
        break
      case 'longest':
        end(
          r,
          best(r, (q) => q.hand.length),
          b.round + ' plis joués.',
        )
        break
      case 'shortest':
        end(
          r,
          best(r, (q) => -q.hand.length),
          'Main la plus courte.',
        )
        break
      case 'groups':
        end(
          r,
          best(
            r,
            (q) =>
              b.groups.filter((g) => players[g.owner] === q && g.cards.length >= cfg.limit).length *
                301 -
              q.hand.length,
          ),
          'Décompte des groupes.',
        )
        break
      case 'ranked':
        requireMove(players[r.order[0]])
        end(r, [players[r.order[0]]], 'Classement terminé.')
        break
      default:
        requireMove(library[s.op]?.section === 'rules')
        effect(s.op, n)
    }
  }
}

export function initBoard(r, shuffle, run) {
  r.board = null
  r.hidden = []
  r.reserves = []
  r.comparison = null
  r.contest = null
  if (
    !r.cfg.phases?.length &&
    !r.cfg.rules.some((rule) => rule.then.some((s) => library[s.op]?.section !== 'rules'))
  )
    return
  r.board = {
    step: r.cfg.phases?.[0]?.id,
    round: 0,
    queue: [],
    groups: [],
    votes: [],
    folded: [],
    open: false,
    count: 0,
  }
  runSteps(r, r.players[0], r.cfg.opening || [], [], 0, shuffle, (op, value) =>
    run(r, 'deal', r.players[0], [], { op, value }),
  )
}

// Execute a button on an isolated game state. Rejecting a late step leaves
// every hand, score, public pile and live connection unchanged.
const stateKeys = [
  'bid',
  'taker',
  'partner',
  'offers',
  'call',
  'discard',
  'stock',
  'reserve',
  'pile',
  'used',
  'dog',
  'setAside',
  'lastTrick',
  'pot',
  'turn',
  'phase',
  'stage',
  'direction',
  'color',
  'log',
  'skips',
  'passed',
  'lastPlay',
  'matchOnly',
  'pickState',
  'notices',
  'debt',
  'disputeProof',
  'inspections',
  'verdict',
  'reactionId',
  'lead',
  'winner',
  'champs',
  'account',
  'gains',
  'result',
  'order',
  'trace',
  'board',
  'hidden',
  'reserves',
  'comparison',
  'contest',
  'flow',
]
const fields = ['team', 'hand', 'won', 'bonus', 'points', 'tokens', 'tricks', 'place', 'folded']
const select = (source, keys) => Object.fromEntries(keys.map((k) => [k, source[k]]))
export function transaction(room, execute) {
  const draft = structuredClone({
    ...select(room, stateKeys),
    players: room.players.map((q) => select(q, fields)),
  })
  const r = { ...room, ...draft }
  r.players.forEach((p, j) => (p.name = room.players[j].name))
  execute(r)
  Object.assign(room, select(r, stateKeys))
  room.players.forEach((q, j) => Object.assign(q, select(r.players[j], fields)))
}
export function moveBoard(r, p, m, shuffle, run) {
  const i = r.players.indexOf(p),
    ids = m.ids ?? []
  const source = r.board.step
  requireMove(m.action === 'move' && Array.isArray(ids) && ids.length <= p.hand.length)
  const cards = p.hand.filter((c) => ids.includes(c.id))
  requireMove(cards.length === ids.length)
  const choice = commands(r, i, p.hand, cards).find(
    (o) => o.id === m.command && o.slot === (m.slot ?? 0) && o.allowed,
  )
  requireMove(choice)
  const { move } = choice
  if (move.event === 'play') {
    const reason = blocked(r, p, cards)
    requireMove(!reason, reason)
  }
  r.trace = []
  r.board.message = ''
  r.log.push(p.name + ' · ' + choice.text)
  let skip = 0
  const apply = (flow) => {
    skip += flow.skip
  }
  runSteps(r, p, move.steps, cards, choice.slot, shuffle, (op, value) =>
    apply(run(r, move.event, p, cards, { op, value })),
  )
  if (r.phase === 'playing') apply(run(r, move.event, p, cards, null, source))
  if (r.stage === 'color') r.flow = { skip, again: false }
  else if (r.phase === 'playing' && skip) {
    // A standalone skip and a skip following "next" both bypass the next eligible seat.
    const eligible = (q, j) => !q.place && !r.board.folded.includes(j)
    const queue = r.board.queue
    if (r.turn === i && !queue.length) next(r, eligible)
    if (queue[0] === i && r.turn === i) {
      requireMove(queue.length > 1, 'La file se termine avec ce joueur.')
      queue.shift()
    }
    for (let j = 0; j < skip; j++) {
      if (queue.length) {
        requireMove(
          queue.length > 1,
          'Prévois une fin de phase avant de sauter le dernier joueur de la file.',
        )
        r.log.push(r.players[queue.shift()].name + ' saute son tour.')
        r.turn = queue[0]
      } else {
        r.log.push(r.players[r.turn].name + ' saute son tour.')
        next(r, eligible)
      }
    }
  }
}

function meldChoice(r, p, step) {
  const { cfg, board: b, turn } = r
  const sets = step.op === 'set',
    n = amount(cfg, step),
    hand = p.hand
  const target = (cards) => groupTarget(b, sets, cards, turn, n)
  const canExit = (cards) =>
    cards.length + 1 < hand.length ||
    !uses(cfg, 'requireGroup') ||
    b.groups.some((g) => g.owner === turn && g.cards.length >= cfg.limit) ||
    cards.length + (target(cards)?.cards.length || 0) >= cfg.limit
  for (const c of hand) {
    if (target([c]) && canExit([c])) return [c]
    const set = hand.filter((d) => c.value === d.value)
    if (set.length >= n && canExit(set)) return set
    if (!sets && hand.length >= n) {
      const run = Array.from({ length: n }, (_, k) =>
        hand.find((d) => d.symbol === c.symbol && d.rank === c.rank + k),
      )
      if (run.every(Boolean) && canExit(run)) return run
    }
  }
}
// Bot preferences follow operations. IDs and labels are entirely user-defined.
export function boardBot(r, play, randomInt) {
  const { players, turn, cfg, board: b } = r,
    p = players[turn]
  const candidates = []
  for (const move of current(r).moves) {
    const has = (op) => move.steps.find((s) => s.op === op)
    const input = inputOf(move)
    let cards = [],
      score = 5
    if (input === 'one' || input === 'slot' || input === 'adjacent') {
      const c = has('conceal') ? p.hand.find((c) => c.symbol === b.suit) : null
      cards = [c || p.hand.at(-1)].filter(Boolean)
    } else if (input === 'optional') {
      cards = p.hand
        .filter((c) => p.hand.filter((d) => d.rank === c.rank).length === 1)
        .slice(0, amount(cfg, has('swap')))
    } else if (input === 'many') {
      const group = has('set') || has('meld')
      cards = group ? meldChoice(r, p, group) || [] : p.hand.slice(0, 1)
      if (group) score = 15
    }
    if (has('bank') && !has('reveal')) score = r.pile.length >= 2 ? 15 : 0
    if (has('pick') && has('bankDraw')) score = total(p.hand, cfg.limit) < cfg.limit - 5 ? 15 : 0
    if (has('open')) score = p.hand.length === 5 && evaluateFive(p.hand).score >= 40 ** 5 ? 15 : 0
    if (has('fold')) score = -5
    if (has('inspect'))
      score =
        (b.count >= 2 && randomInt(12) === 0) || (!count(players[b.last]) && randomInt(3) === 0) ? 15 : 0
    if (has('pileDraw')) score = 1
    const choice = commands(r, turn, p.hand, cards).find((o) => o.move === move && o.allowed)
    if (choice)
      candidates.push({
        score,
        message: { action: 'move', command: move.id, slot: choice.slot, ids: cards.map((c) => c.id) },
      })
  }
  for (const { message } of candidates.sort((a, b) => b.score - a.score)) {
    try {
      play(message)
      return
    } catch {
      /* Try the next legal command on the unchanged table. */
    }
  }
  throw Error('Aucun bouton utilisable par le robot.')
}
