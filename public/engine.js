import { required, sizes, spaces, distributeTeams, winners, leaders } from './teams.js'
function randomInt(limit) {
  const sample = new Uint32Array(1)
  const cutoff = 2 ** 32 - (2 ** 32 % limit)
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= cutoff)
  return sample[0] % limit
}

import { definitions } from './policy.js'
import { normal } from './library.js'
import { transaction, runSteps, initBoard, moveBoard, boardBot } from './formats.js'
import { items, matches, blocked, parsePoints, reserveSize, strongest, single } from './rules.js'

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
export function deck(cfg) {
  const map = parsePoints(cfg.points)
  const sets = items(cfg.suits)
    .map((symbol) => ({ symbol, ranks: cfg.ranks, type: 'normal', copies: cfg.copies }))
    .concat(cfg.extras)
  const cards = []
  sets.forEach(({ symbol, ranks, type, copies }, suit) => {
    for (let i = 0; i < copies; i++)
      items(ranks).forEach((value, rank) => {
        const points = map.get(symbol + value) ?? map.get(value) ?? map.get('*')
        const bound = definitions(cfg).find((a) => a.face === value)
        cards.push({
          symbol,
          suit,
          value,
          rank,
          type,
          ...points,
          ...(bound ? { actionId: bound.id } : {}),
        })
      })
  })
  const suits = items(cfg.suits)
  for (const [index, a] of definitions(cfg).entries()) {
    if (a.face) continue
    for (const [i, symbol] of (a.neutral ? [''] : suits).entries()) {
      for (let j = 0; j < a.copies; j++)
        cards.push({
          symbol,
          suit: a.neutral ? sets.length : i,
          value: a.name,
          actionId: a.id,
          type: a.neutral ? 'wild' : 'action',
          rank: items(cfg.ranks).length + index,
          ...map.get('*'),
        })
    }
  }
  return shuffle(cards).map((card, id) => ({ ...card, id }))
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
    lead: null,
    winner: null,
    result: '',
    order: [],
    trace: [],
  })
  for (const p of players)
    Object.assign(p, { hand: [], won: [], bonus: 0, points: 0, tokens: cfg.tokens, tricks: 0 })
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
function nextIndex(r, start) {
  const n = r.players.length
  for (let d = 1; d <= n; d++) {
    const i = (start + d * r.direction + n) % n
    if (!r.players[i].place && !r.skips.includes(i)) return i
  }
  return -1
}
function advance(r, start) {
  let next = nextIndex(r, start)
  if (next === -1 || next === r.lead) {
    r.lead = null
    r.skips = []
    if (next === -1) next = nextIndex(r, start)
    if (next === -1) {
      r.phase = 'finished'
      return
    }
    clearTable(r)
    r.log.push(r.players[next].name + ' relance.')
  }
  r.turn = next
}
function clearTable(r) {
  r.used.push(...r.pile.splice(0))
  r.color = null
}
function draw(r, p, n) {
  if (!p) return 0
  let i = 0
  while (i < n) {
    if (!r.stock.length && r.cfg.recycle)
      r.stock = shuffle(r.used.splice(0).map(({ owner, ...card }) => card))
    if (!r.stock.length) break
    p.hand.push(r.stock.pop())
    i++
  }
  sort(p)
  if (i) r.log.push(p.name + ' pioche ' + i + (i === 1 ? ' carte.' : ' cartes.'))
  return i
}
function take(r, index) {
  if (!r.pile.length || !r.players[index]) return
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
    r.winner = total >= goal ? team.map((p) => p.name).join(' et ') : 'Défense'
  } else {
    r.winner = leaders(r, (p) => p.points)
      .map((p) => p.name)
      .join(' et ')
  }
  r.phase = 'finished'
}
function run(r, on, p, cards, direct, phase = r.board?.step) {
  const i = r.players.indexOf(p),
    flow = { again: false, skip: 0 }
  const rules = direct ? [{ on, when: [], then: [direct] }] : r.cfg.rules
  const eligible = (rule) =>
    !rule.off && rule.on === on && (!rule.phase || rule.phase === phase) && matches(rule, r, p, cards)
  // Universal conditions observe the same event, before any effects mutate the table.
  const globals = rules.filter((rule) => rule.scope === 'global' && eligible(rule))
  const ordered = rules.filter((rule) => rule.scope !== 'global')
  for (const rule of [...globals, ...ordered]) {
    if (rule.scope !== 'global' && !eligible(rule)) continue
    if (!direct) r.trace.push(rule.name)
    for (const { op, value } of rule.then) {
      switch (op) {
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
        case 'nextDraw':
          draw(r, r.players[nextIndex(r, i)], value)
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
          r.winner = winners(r, [p])
            .map((q) => q.name)
            .join(' et ')
          r.phase = 'finished'
          break
        case 'rank': {
          if (p.place) break
          r.order.push(i)
          p.place = r.order.length
          r.log.push(p.name + ' termine à la place ' + p.place + '.')
          const left = r.players.filter((q) => !q.place)
          if (left.length <= 1) {
            if (left.length) left[0].place = r.players.length
            r.phase = 'finished'
            r.winner = winners(r, [r.players[r.order[0]]])
              .map((q) => q.name)
              .join(' et ')
          } else if (r.lead === i) {
            // A departing leader can still be beaten until everyone has passed.
            r.lead = null
          }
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
          r.winner = r.players
            .filter((q) => won[q.team])
            .map((q) => q.name)
            .join(' et ')
          r.phase = 'finished'
          break
        }
        case 'score':
          score(r)
          break
        case 'end':
          r.phase = 'finished'
          break
        default:
          runSteps(r, p, [{ op, value }], cards, 0, shuffle, () => check(false))
          if (['next', 'nextHand', 'first', 'front', 'previous'].includes(op)) flow.again = true
      }
      if (r.phase === 'finished') return flow
    }
    if (rule.scope === 'first') break
  }
  return flow
}
function finishTurn(r, i, flow) {
  if (r.phase !== 'playing' || !r.cfg.turns || (flow.again && !r.players[i].place)) return
  advance(r, i)
  for (let n = 0; n < flow.skip; n++) advance(r, r.turn)
}
function resolveReserve(r) {
  const p = r.players[r.taker],
    contract = r.cfg.auction[r.bid]
  r.turn = 0
  r.stage = 'play'
  if (!r.reserve.length) return
  if (contract.stock === 'take') {
    r.discard = r.reserve.length
    p.hand.push(...r.reserve.splice(0))
    sort(p)
    r.turn = r.taker
    r.stage = 'discard'
  } else if (contract.stock === 'keep') p.won.push(...r.reserve.splice(0))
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
    if (r.cfg.trumpRanks && r.taker !== null) {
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
    if (r.offers < r.players.length && r.bid !== r.cfg.auction.length - 1) {
      r.turn = (i + 1) % r.players.length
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

export function act(r, p, m) {
  if (!r.board) return perform(r, p, m)
  const i = r.players.indexOf(p)
  check(i >= 0)
  return transaction(r, (draft) => perform(draft, draft.players[i], m))
}
function perform(r, p, m) {
  check(r.phase === 'playing', 'La manche est terminée.')
  const { action, ids, amount } = m,
    i = r.players.indexOf(p),
    { cfg } = r
  check(i >= 0 && !p.place)
  if (r.stage !== 'play') return preparation(r, p, m)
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
  check(!cfg.turns || r.turn === i, 'Attends ton tour.')
  let cards = []
  if (action === 'play') {
    check(Array.isArray(ids) && ids.length)
    cards = p.hand.filter((c) => ids.includes(c.id))
    check(cards.length === ids.length, 'Sélection invalide.')
    const reason = blocked(r, p, cards)
    check(!reason, reason)
    p.hand = p.hand.filter((c) => !ids.includes(c.id))
    if (cfg.replace) clearTable(r)
    r.pile.push(...cards.map((c) => ({ ...c, owner: i })))
    if (cfg.pass === 'round') r.lead = i
    r.log.push(
      p.name +
        ' joue ' +
        cards.map((c) => c.value + (cfg.colors && c.symbol ? ' ' : '') + c.symbol).join(' ') +
        '.',
    )
  } else if (action === 'pass') {
    check(cfg.turns && (cfg.pass === 'turn' || (cfg.pass === 'round' && r.pile.length)))
    if (cfg.pass === 'round') r.skips.push(i)
    r.log.push(p.name + ' passe.')
  } else if (action === 'draw') {
    check(cfg.draw)
    if (!draw(r, p, 1)) {
      check(cfg.recycle, 'Pioche vide.')
      r.phase = 'finished'
      r.result = 'Pioche épuisée.'
      return
    }
  } else check(false)
  r.trace = []
  const flow = run(r, action, p, cards)
  if (r.stage === 'color') r.flow = flow
  else finishTurn(r, i, flow)
}

export function botMove(r) {
  const p = r.players[r.turn],
    play = (m) => act(r, p, m)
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
  for (const c of p.hand) {
    const group = single(r.cfg) ? [c] : p.hand.filter((q) => q.value === c.value)
    if (group[0] !== c && blocked(r, p, [c]) === undefined) return play({ action: 'play', ids: [c.id] })
    if (group[0] !== c) continue
    for (let n = 1; n <= group.length; n++) {
      const cards = group.slice(0, n)
      if (!blocked(r, p, cards)) return play({ action: 'play', ids: cards.map((x) => x.id) })
    }
  }
  if (r.cfg.draw && (r.stock.length || r.cfg.recycle)) return play({ action: 'draw' })
  if (r.cfg.pass === 'turn' || (r.cfg.pass === 'round' && r.pile.length)) return play({ action: 'pass' })
  r.phase = 'finished'
  r.result = 'Aucun coup trouvé par le robot. Vérifie les conditions.'
}
