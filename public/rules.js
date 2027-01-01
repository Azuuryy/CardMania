import {
  definitions,
  addedSize,
  validCopies,
  validateCards,
  checkUniversals,
  validateReactions,
} from './policy.js'
import { emblems } from './desk.js'
export const items = (text) => text.trim().split(/\s+/).filter(Boolean)
import { registerEffects, validatePlan, library } from './library.js'
export const events = {
  guard: 'Avant de jouer',
  play: 'Après une pose',
  draw: 'Après une pioche',
  pass: 'Après une passe',
  deal: 'Après la distribution',
  auctionEnd: 'Fin des enchères',
  collect: 'Après un ramassage',
  bet: 'Après une mise',
  manual: 'Après une commande personnalisée',
}
export const tests = {
  card: ['Carte action', 'card'],
  value: ['Valeur de la carte', 'rank'],
  suit: ['Famille de la carte', 'suit'],
  wild: ['Carte joker'],
  same: ['Toutes de même valeur'],
  repeatRank: ['Même valeur que la pose précédente, sans interruption'],
  count: ['Nombre de cartes jouées', 'n'],
  matchSuit: ['Même famille que la défausse'],
  matchRank: ['Même valeur que la défausse'],
  size: ['Même taille que le groupe précédent'],
  higher: ['Valeur supérieure'],
  atLeast: ['Valeur égale ou supérieure'],
  follow: ['Fournir si possible'],
  cut: ['Couper si nécessaire'],
  teamCut: ['Couper si l’autre équipe mène'],
  teamOver: ['Monter à l’atout en équipe'],
  over: ['Surcouper si possible'],
  clear: ['Table vide'],
  full: ['Une carte par joueur sur la table'],
  pile: ['Cartes sur la table', 'n'],
  left: ['Cartes en main', 'n'],
  few: ['Au plus ce nombre en main', 'n'],
  empty: ['Toutes les mains sont vides'],
  players: ['Nombre de joueurs', 'n'],
  tricks: ['Plis gagnés au minimum', 'n'],
  points: ['Score au minimum', 'n'],
  tokens: ['Jetons au minimum', 'n'],
  pot: ['Pot au minimum', 'n'],
  lead: ['Je suis le preneur'],
  noTaker: ['Aucun preneur'],
  clockwise: ['Sens horaire'],
  stock: ['Pioche vide'],
}
export const actions = {
  nextDraw: ['Faire piocher au suivant', 'amount'],
  stackDraw: ['Cumuler une pénalité de pioche', 'amount'],
  selfDraw: ['Piocher pour soi', 'amount'],
  peek: ['Voir la main d’un joueur', 'amount'],
  skip: ['Sauter un tour'],
  matchNext: ['Imposer la même valeur au suivant, sinon sauter son tour'],
  forfeit: ['Déclarer forfait et terminer la manche'],
  reverse: ['Inverser le sens'],
  again: ['Rejouer'],
  choose: ['Choisir une famille'],
  clear: ['Vider la table'],
  trick: ['Attribuer le pli le plus fort'],
  take: ['Ramasser le pli'],
  points: ['Ajouter des points', 'amount'],
  tokens: ['Recevoir des jetons', 'amount'],
  pot: ['Encaisser le pot'],
  win: ['Gagner la manche'],
  rank: ['Classer le joueur'],
  score: ['Décompter les scores'],
  teams: ['Compter par équipes · bonus dernier pli', 'amount'],
  end: ['Terminer la manche'],
  redeal: ['Redistribuer les cartes'],
}
registerEffects(actions)
for (const [op, meta] of Object.entries(library)) {
  if (meta.section !== 'rules' && !meta.input)
    actions[op] = [meta.label, meta.arg === 'number' ? 'amount' : meta.arg]
}
const requiresCard = new Set([
  'card',
  'value',
  'suit',
  'wild',
  'same',
  'count',
  'size',
  'higher',
  'atLeast',
  'matchSuit',
  'matchRank',
  'follow',
  'over',
  'cut',
  'teamCut',
  'teamOver',
])
export const testAllowed = (on, test) =>
  test === 'noTaker' ? on === 'auctionEnd' : test === 'repeatRank' ? on === 'play' : !requiresCard.has(test) || ['guard', 'play'].includes(on)
export function actionAllowed(on, op) {
  if (on === 'auctionEnd') return ['redeal', 'end', 'points', 'tokens', 'selfDraw', 'nextDraw'].includes(op)
  if (op === 'redeal') return false
  if (op === 'forfeit') return on !== 'deal'
  if (op === 'choose' || op === 'matchNext' || op === 'stackDraw') return on === 'play'
  if (['skip', 'again', 'rank'].includes(op)) return ['play', 'pass', 'draw'].includes(on)
  return true
}
export const types = { normal: 'Ordinaire', trump: 'Atout', free: 'Excuse', wild: 'Joker' }
export const roles = {
  take: 'Prendre et écarter',
  keep: 'Donner à l’attaque',
  give: 'Donner à la défense',
}
export const allRanks = (cfg) => [
  ...new Set([cfg.ranks, ...cfg.extras.map((g) => g.ranks)].flatMap(items)),
]
export const allSuits = (cfg) => [...items(cfg.suits), ...cfg.extras.map((g) => g.symbol)]
export const deckSize = (cfg) =>
  items(cfg.ranks).length * items(cfg.suits).length * cfg.copies +
  addedSize(cfg, items(cfg.suits).length) +
  cfg.extras.reduce((n, g) => n + items(g.ranks).length * g.copies, 0)
export const reserveSize = (cfg, n) =>
  cfg.reduceAt && n >= cfg.reduceAt ? Math.floor(cfg.reserve / 2) : cfg.reserve
export const canBot = (cfg) => cfg.turns && !cfg.collect
export const leadCard = (pile) => pile.find((c) => c.type !== 'free')
export function strongest(pile) {
  const first = leadCard(pile)
  if (!first) return pile[0]
  return pile.reduce(
    (best, c) =>
      c.type !== 'free' &&
      ((c.type === 'trump' && best.type !== 'trump') || (c.symbol === best.symbol && c.rank > best.rank))
        ? c
        : best,
    first,
  )
}
export const passes = {
  none: 'Interdit',
  turn: 'Passer un tour',
  round: 'Passer jusqu’à la relance',
  hand: 'Se coucher pour la manche',
  forfeit: 'Déclarer forfait et terminer la manche',
}
export const interrupts = {
  off: 'Désactivée',
  cutter: 'Reprendre après la personne qui coupe',
  origin: 'Reprendre après la première pose',
}
export const cutMatches = { face: 'Carte identique', rank: 'Même valeur ou même action' }
export const sameFace = (a, b) =>
  !!a && !!b && (a.actionId || b.actionId ? a.actionId === b.actionId : a.value === b.value)

export function canPass(r) {
  const { cfg, pile } = r
  return (
    cfg.turns &&
    !r.debt &&
    !r.pickState &&
    !r.matchOnly &&
    cfg.pass !== 'none' &&
    (cfg.pass !== 'round' || pile.length > 0)
  )
}

// Both the server and the scene check the same public window. Normal guards still apply.
export function canInterrupt(r, i, card) {
  const last = r.lastPlay,
    top = r.pile.at(-1)
  return !!(
    !r.debt &&
    !r.pickState &&
    r.cfg.interrupt &&
    r.cfg.interrupt !== 'off' &&
    r.cfg.turns &&
    r.stage === 'play' &&
    r.phase === 'playing' &&
    last?.count === 1 &&
    (last.actor !== i || r.cfg.selfCut === true) &&
    r.turn !== i &&
    !r.players[i].place &&
    !r.skips?.includes(i) &&
    !r.board?.folded.includes(i) &&
    sameFace(card, top) &&
    (r.cfg.cutMatch === 'rank' || (card.symbol === top.symbol && card.type === top.type))
  )
}
export function matches(rule, state, p, cards = [], previous) {
  const { pile, players } = state,
    c = cards[0],
    top = pile.at(-1),
    first = leadCard(pile)
  const test = ({ test: t, value: v, not }) => {
    const check = () => {
      switch (t) {
        case 'card':
          return c?.actionId === v
        case 'value':
          return c?.value === v
        case 'suit':
          return c?.symbol === v
        case 'wild':
          return c?.type === 'wild'
        case 'repeatRank':
          return sameFace(c, previous) && cards.every((x) => sameFace(x, c))
        case 'same':
          return cards.every((x) => x.value === c.value)
        case 'count':
          return cards.length === v
        case 'size':
          return !top || cards.length === pile.length
        case 'higher':
          return !top || c?.rank > top.rank
        case 'atLeast':
          return !top || c?.rank >= top.rank
        case 'matchSuit':
          if (state.debt && rule.on === 'guard' && !not) return true
          return !top || c?.symbol === (state.color || top.symbol)
        case 'matchRank':
          if (state.debt && rule.on === 'guard' && !not) return true
          return !top || sameFace(c, top)
        case 'follow':
          return (
            !first ||
            c?.type === 'free' ||
            c?.symbol === first.symbol ||
            !p.hand.some((x) => x.symbol === first.symbol)
          )
        case 'teamCut':
        case 'teamOver': {
          if (!first) return true
          const master = strongest(pile)
          const partner = players[master.owner]?.team != null && players[master.owner].team === p.team
          if (first.type !== 'trump' && (partner || p.hand.some((x) => x.symbol === first.symbol)))
            return true
          if (t === 'teamCut') return c.type === 'trump' || !p.hand.some((x) => x.type === 'trump')
          return (
            master.type !== 'trump' ||
            c.rank > master.rank ||
            !p.hand.some((x) => x.type === 'trump' && x.rank > master.rank)
          )
        }
        case 'cut':
          return (
            !first ||
            c?.type === 'free' ||
            c?.type === 'trump' ||
            p.hand.some((x) => x.symbol === first.symbol) ||
            !p.hand.some((x) => x.type === 'trump')
          )
        case 'over': {
          if (c?.type !== 'trump' || !first) return true
          const best = strongest(pile)
          return (
            best.type !== 'trump' ||
            c.rank > best.rank ||
            !p.hand.some((x) => x.type === 'trump' && x.rank > best.rank)
          )
        }
        case 'clear':
          return !pile.length
        case 'full':
          return pile.length === players.length
        case 'pile':
          return pile.length === v
        case 'left':
          return p.hand.length === v
        case 'few':
          return p.hand.length <= v
        case 'empty':
          return players.every((q) => (q.hand?.length ?? q.count) === 0)
        case 'players':
          return players.length === v
        case 'tricks':
          return p.tricks >= v
        case 'points':
          return p.points >= v
        case 'tokens':
          return p.tokens >= v
        case 'pot':
          return state.pot >= v
        case 'noTaker':
          return state.taker === null
        case 'lead':
          return state.taker === (state.me ?? players.indexOf(p))
        case 'clockwise':
          return state.direction === 1
        case 'stock':
          return (state.stock?.length ?? state.stock) === 0
        default:
          return false
      }
    }
    return Boolean(check()) !== Boolean(not)
  }
  return !rule.when.length || (rule.any ? rule.when.some(test) : rule.when.every(test))
}
export function blocked(state, p, cards) {
  if (state.debt && (cards.length !== 1 || !state.debt.replies.includes(cards[0].actionId)))
    return 'Réponds au cumul ou pioche la pénalité.'
  if (
    state.pickState &&
    state.cfg.drawPolicy?.after === 'last' &&
    !state.pickState.paid &&
    (cards.length !== 1 || cards[0].id !== state.pickState.card)
  )
    return 'Joue uniquement la carte que tu viens de piocher.'
  if (
    cards.length !== 1 &&
    cards.some(
      (c) =>
        c.actionId &&
        state.cfg.rules.some(
          (r) => !r.off && r.when[0]?.value === c.actionId && r.then.some((s) => s.op === 'stackDraw'),
        ),
    )
  )
    return 'Pose une seule carte pour cumuler.'
  if (state.matchOnly && !cards.every((c) => sameFace(c, state.pile.at(-1))))
    return 'Même valeur obligatoire · ' + state.pile.at(-1).value
  return state.cfg.rules.find(
    (r) =>
      !r.off &&
      (!r.phase || r.phase === state.board?.step) &&
      r.on === 'guard' &&
      !matches(r, state, p, cards),
  )?.name
}
export const single = (cfg) =>
  cfg.rules.some(
    (r) =>
      !r.off &&
      r.on === 'guard' &&
      !r.any &&
      r.when.some((c) => !c.not && c.test === 'count' && c.value === 1),
  )
// Guard tests inspect the first card, the count and whether all values coincide.
// Test one representative of each group shape, without enumerating every subset.
export function legalPlay(r, p, first, exactSize) {
  const hand = p.hand
  const one =
    single(r.cfg) || r.debt || (r.pickState && !r.pickState.paid && r.cfg.drawPolicy?.after === 'last')
  const candidates = first ? [first] : hand
  if (exactSize == null || exactSize === 1)
    for (const c of candidates) if (!blocked(r, p, [c])) return [c]
  if (one || hand.length < 2 || exactSize === 1) return
  // Only count and pile size distinguish groups of the same shape. Include one
  // unmentioned count as well, for negated and alternative guards.
  const sizes = new Set([r.pile.length])
  const stackIds = new Set()
  for (const rule of r.cfg.rules) {
    if (rule.off) continue
    if (rule.on === 'guard')
      for (const test of rule.when) if (test.test === 'count') sizes.add(test.value)
    if (rule.then.some((s) => s.op === 'stackDraw')) stackIds.add(rule.when[0].value)
  }
  let other = 2
  while (sizes.has(other)) other++
  sizes.add(other)
  const counts = exactSize == null ? sizes : [exactSize]
  const pool = hand.filter((c) => !stackIds.has(c.actionId))
  for (const c of candidates) {
    if (stackIds.has(c.actionId)) continue
    const others = pool.filter((x) => x !== c)
    const same = others.filter((x) => x.value === c.value)
    const diff = others.find((x) => x.value !== c.value)
    const mixed = diff && [diff, ...others.filter((x) => x !== diff)]
    for (const group of [same, mixed]) {
      if (!group) continue
      for (const size of counts) {
        if (size < 2 || size > group.length + 1) continue
        const cards = [c, ...group.slice(0, size - 1)]
        if (!blocked(r, p, cards)) return cards
      }
    }
  }
}
export function canDraw(r, p) {
  const stock = r.stock?.length ?? r.stock
  if (!r.cfg.draw || r.debt || r.matchOnly || r.pickState?.paid) return false
  const d = r.cfg.drawPolicy
  if (!d) return !!(stock || r.cfg.recycle)
  if (!stock && !(r.cfg.recycle && (r.used?.length ?? r.recyclable))) return false
  if (d.limit && (r.pickState?.count || 0) >= d.limit) return false
  return d.when !== 'blocked' || !legalPlay(r, p)
}
// A depleted deck must never strand a player with no pass button.
export function stranded(r, p) {
  return (
    !r.debt &&
    !r.pickState &&
    !r.matchOnly &&
    !canPass(r) &&
    (r.cfg.drawPolicy || r.cfg.rules.some((v) => !v.off && v.then.some((t) => t.op === 'stackDraw'))) &&
    !canDraw(r, p) &&
    !legalPlay(r, p)
  )
}
export const canPay = (r, p) => !!r.debt && (r.debt.optional || !legalPlay(r, p))
export function mayReport(r, i, a = r.notices?.at(-1)) {
  if (!a || a.seat === i || r.players[i]?.place || (a.until && a.until <= Date.now())) return false
  const team = r.players[a.seat].team
  return (
    (r.cfg.announcement.audience === 'others' || team == null || team !== r.players[i].team) &&
    (!a.said || (r.cfg.announcement.falsePenalty && !a.challenged))
  )
}
export function parsePoints(text) {
  const table = new Map()
  for (const entry of items(text)) {
    const m = /^([^=]+)=(\d{1,3}(?:\.5)?)([!*]?)$/.exec(entry)
    if (!m || table.has(m[1])) throw Error('Barème invalide. Exemple · *=0.5 R=4.5! ★1=4.5*')
    table.set(m[1], { points: Number(m[2]), key: m[3] === '*', protected: !!m[3] })
  }
  return table
}
import { formats, format, required, needsTeams } from './teams.js'
export function validate(cfg) {
  const check = (v, msg = 'Paramètres invalides.') => {
    if (!v) throw Error(msg)
  }
  const str = (s, max, optional = false) =>
    typeof s === 'string' && s.length <= max && (optional || s.trim().length > 0)
  const int = (n, l, h) => Number.isInteger(n) && n >= l && n <= h
  const values = (s, n, width = 5) =>
    str(s, 250) &&
    items(s).length <= n &&
    items(s).every((v) => [...v].length <= width) &&
    new Set(items(s)).size === items(s).length
  const arr = (x, max) => Array.isArray(x) && x.length <= max
  check(
    cfg?.version === 2 && str(cfg.title, 40) && str(cfg.notes, 900, true),
    'Donne un nom au jeu (40 caractères au plus).',
  )
  check(
    int(cfg.min, 1, 8) && int(cfg.max, cfg.min, 8),
    'Choisis entre 1 et 8 joueurs, avec un maximum supérieur ou égal au minimum.',
  )
  for (const k of ['turns', 'replace', 'draw', 'recycle', 'flip', 'collect', 'colors'])
    check(typeof cfg[k] === 'boolean')
  check(
    cfg.winAt === undefined || int(cfg.winAt, 0, 100000),
    'Choisis un score à atteindre entre 0 et 100 000.',
  )
  for (const k of ['showDog', 'showDiscard', 'showTrick', 'showUsed'])
    check(cfg[k] === undefined || typeof cfg[k] === 'boolean', 'Visibilité des cartes invalide.')
  check(typeof cfg.pass === 'string' && Object.hasOwn(passes, cfg.pass), 'Choix de passe invalide.')
  check(
    cfg.interrupt === undefined ||
      (typeof cfg.interrupt === 'string' && Object.hasOwn(interrupts, cfg.interrupt)),
    'Reprise après coupe invalide.',
  )
  check(
    cfg.cutMatch === undefined ||
      (typeof cfg.cutMatch === 'string' && Object.hasOwn(cutMatches, cfg.cutMatch)),
    'Condition de coupe invalide.',
  )
  check(
    cfg.selfCut === undefined || typeof cfg.selfCut === 'boolean',
    'Option de coupe sur sa propre carte invalide.',
  )
  if ((cfg.interrupt && cfg.interrupt !== 'off') || ['hand', 'forfeit'].includes(cfg.pass))
    check(
      cfg.turns && cfg.replace && !cfg.phases?.length && cfg.min >= 2,
      'Les coupes et retraits exigent au moins deux joueurs, le tour par tour et une pile remplacée à chaque pose, sans phases.',
    )
  check(
    int(cfg.hand, 0, 50) &&
      int(cfg.tokens, 0, 9999) &&
      int(cfg.reserve, 0, 30) &&
      int(cfg.reduceAt, 0, 8) &&
      int(cfg.partnerAt, 0, 8) &&
      int(cfg.exchange, 0, 5) &&
      int(cfg.baseScore, 0, 500),
    'Vérifie les quantités de la partie.',
  )
  check(validCopies(cfg.copies), 'Choisis un nombre entier positif d’exemplaires par carte.')
  check(
    values(cfg.ranks, 32) && values(cfg.suits, 8, cfg.colors ? 16 : 5),
    'Paquet · 32 valeurs et 8 familles maximum. Utilise des valeurs distinctes de 1 à 5 caractères et jusqu’à 16 pour les couleurs.',
  )
  check(arr(cfg.extras, 8))
  for (const g of cfg.extras)
    check(
      values(g.ranks, 32) &&
        values(g.symbol, 1) &&
        validCopies(g.copies) &&
        typeof g.type === 'string' &&
        Object.hasOwn(types, g.type),
      'Famille supplémentaire invalide.',
    )
  check(
    new Set(allSuits(cfg)).size === allSuits(cfg).length,
    'Chaque famille doit avoir un symbole unique.',
  )
  validateCards(cfg, allRanks(cfg), check, emblems)
  check(
    Number.isSafeInteger(deckSize(cfg)),
    'Le nombre total de cartes dépasse la précision numérique disponible.',
  )
  check(arr(cfg.auction, 8))
  for (const a of cfg.auction)
    check(
      str(a.name, 24) &&
        int(a.factor, 1, 50) &&
        typeof a.stock === 'string' &&
        Object.hasOwn(roles, a.stock),
      'Contrat invalide.',
    )
  check(!cfg.auction.length || cfg.turns, 'Les enchères nécessitent le tour par tour.')
  check(
    str(cfg.points, 500, true) &&
      str(cfg.goals, 120, true) &&
      items(cfg.goals).every((v) => /^\d{1,4}$/.test(v)),
    'Vérifie les seuils de points.',
  )
  parsePoints(cfg.points)

  if (cfg.trumpRanks) {
    check(
      values(cfg.trumpRanks, 32) &&
        items(cfg.trumpRanks).length === items(cfg.ranks).length &&
        items(cfg.ranks).every((v) => items(cfg.trumpRanks).includes(v)) &&
        str(cfg.trumpPoints, 500, true) &&
        cfg.auction.length > 0 &&
        cfg.auction.every((a) => items(cfg.suits).includes(a.name)) &&
        cfg.min === 4 &&
        cfg.max === 4,
      'Atout par contrat · quatre joueurs, une enchère par famille et les mêmes valeurs dans les deux ordres.',
    )
    parsePoints(cfg.trumpPoints)
  }
  check(arr(cfg.rules, 32), 'Maximum 32 règles.')
  for (const [i, r] of cfg.rules.entries()) {
    if (r.phase)
      check(
        Array.isArray(cfg.phases) && cfg.phases.some((p) => p.id === r.phase),
        'La phase de la règle ' + (i + 1) + ' a été retirée.',
      )
    const msg = 'Règle ' + (i + 1) + ' · '
    check(
      r.scope === undefined || ['global', 'ordered', 'first'].includes(r.scope),
      msg + 'priorité inconnue.',
    )
    check(
      r.icon === undefined ||
        r.icon === '' ||
        (typeof r.icon === 'string' && Object.hasOwn(emblems, r.icon)),
      msg + 'pictogramme inconnu.',
    )
    check(
      str(r.name, 56) && typeof r.on === 'string' && Object.hasOwn(events, r.on),
      msg + 'renseigne le nom et le déclencheur.',
    )
    check(
      arr(r.when, 8) && arr(r.then, 8) && typeof r.any === 'boolean' && typeof r.off === 'boolean',
      msg + 'vérifie les conditions et les actions.',
    )
    check(
      r.on === 'guard' ? r.when.length && !r.then.length : r.then.length,
      msg + 'ajoute ' + (r.on === 'guard' ? 'une condition.' : 'une action.'),
    )
    for (const [group, dict, field] of [
      [r.when, tests, 'test'],
      [r.then, actions, 'op'],
    ]) {
      for (const part of group) {
        check(
          typeof part[field] === 'string' && Object.hasOwn(dict, part[field]),
          msg + 'opération inconnue.',
        )
        const kind = dict[part[field]][1],
          v = part.value
        if (kind === 'phase')
          check(
            cfg.phases?.some((p) => p.id === v),
            msg + 'phase de destination inconnue.',
          )
        if (kind === 'card')
          check(
            typeof v === 'string' &&
              (definitions(cfg).some((a) => a.id === v && (!a.face || allRanks(cfg).includes(a.face))) ||
                (r.off && v.length <= 41)),
            msg + 'carte action absente du paquet.',
          )
        if (kind === 'rank' || kind === 'suit')
          check(
            (kind === 'rank' ? allRanks(cfg) : allSuits(cfg)).includes(v) ||
              (r.off && typeof v === 'string' && v.length <= 32),
            msg + 'valeur ou famille absente du paquet.',
          )
        if (kind === 'amount' || kind === 'n')
          check(
            int(v, kind === 'amount' ? 1 : 0, kind === 'amount' ? 99 : 9999),
            msg + 'quantité invalide.',
          )
        if (part.test === 'repeatRank' && !r.off)
          check(!cfg.phases?.length, msg + 'la répétition de valeur exige des poses sans phases.')
        if (field === 'test')
          check(testAllowed(r.on, part.test), msg + 'cette condition exige une pose.')
        else {
          if (part.op === 'peek')
            check(
              part.target === undefined || ['next', 'previous'].includes(part.target),
              msg + 'cible de consultation inconnue.',
            )
          if (part.op === 'matchNext' && !r.off)
            check(
              cfg.turns && cfg.replace && !cfg.phases?.length,
              msg + 'la valeur imposée exige une défausse remplacée à chaque tour, sans phases.',
            )
          if (part.op === 'redeal' && !r.off)
            check(
              r.when.some((c) => c.test === 'noTaker' && !c.not) && (!r.any || r.when.length === 1),
              msg + 'la redistribution exige la condition « Aucun preneur ».',
            )
          check(actionAllowed(r.on, part.op), msg + 'action incompatible avec cet événement.')
        }
      }
    }
  }
  validateReactions(cfg, check, actions)
  checkUniversals(cfg.rules, check)
  validatePlan(cfg, check, deckSize)
  const mode = format(cfg),
    n = required(cfg)
  check(mode === 'solo' || formats.includes(mode), 'Format d’équipes inconnu.')
  const chosen = cfg.teamFormats
  if (chosen !== undefined) {
    check(
      Array.isArray(chosen) &&
        chosen.length > 0 &&
        new Set(chosen).size === chosen.length &&
        chosen.every((v) => v === 'solo' || formats.includes(v)),
      'Autorise au moins un format de jeu.',
    )
    check(chosen.includes(mode), 'Le format choisi ne fait pas partie des formats autorisés.')
  }
  check(!needsTeams(cfg) || n, 'Ces règles nécessitent des équipes.')
  check(cfg.shareHands === undefined || typeof cfg.shareHands === 'boolean', 'Partage de main invalide.')
  check(
    !cfg.shareHands || n || chosen?.some((v) => v !== 'solo'),
    'Choisis des équipes avant de partager les mains.',
  )
  if (n) {
    check(
      n >= cfg.min && n <= cfg.max,
      'Le format choisi exige ' + n + ' joueurs. Ajuste les limites de la partie.',
    )
    check(
      deckSize(cfg) >= reserveSize(cfg, n) + Number(cfg.flip) + n * (cfg.hand || 1),
      'Paquet insuffisant pour les équipes.',
    )
  }
  check(new TextEncoder().encode(JSON.stringify(cfg)).length <= 44000, 'Configuration trop volumineuse.')
  return cfg
}
