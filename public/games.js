import { items } from './rules.js'
export { items }

const base = {
  version: 2,
  opening: [],
  phases: [],
  limit: 0,
  trumpRanks: '',
  trumpPoints: '',
  min: 2,
  max: 8,
  hand: 0,
  tokens: 0,
  turns: true,
  replace: true,
  draw: false,
  recycle: false,
  flip: false,
  pass: 'none',
  collect: false,
  colors: false,
  copies: 1,
  extras: [],
  reserve: 0,
  reduceAt: 0,
  auction: [],
  partnerAt: 0,
  points: '',
  goals: '',
  baseScore: 0,
  winAt: 0,
  exchange: 0,
  ranks: '3 4 5 6 7 8 9 10 V D R A 2',
  suits: '♠ ♥ ♣ ♦',
  rules: [],
  notes: '',
}
const rule = (name, on, when, then = [], any = false) => ({
  name,
  on,
  any,
  off: false,
  when: when.map(([test, value]) => ({ test, value })),
  then: then.map(([op, value]) => ({ op, value })),
})
const guard = (name, when, any = false) => rule(name, 'guard', when, [], any)
const after = (name, when, then) => rule(name, 'play', when, then)

export const blank = {
  ...base,
  title: 'Nouveau jeu',
  replace: false,
  hand: 5,
  draw: true,
  collect: false,
  pass: 'turn',
}
const standard = '2 3 4 5 6 7 8 9 10 V D R A'
// Preset notation expands to plain editor data. No preset identifier is needed to play.
function sequence(opening, ...phases) {
  return { opening: expand(opening), phases }
}
function expand(text) {
  if (!text) return []
  return text.split(' ').map((token) => {
    const [body, condition = 'always'] = token.split('?')
    const [op, v] = body.split(':')
    return { op, if: condition, ...(v ? { value: /^\d+$/.test(v) ? Number(v) : v } : {}) }
  })
}
const phase = (id, name, ...moves) => ({ id, name, normal: false, moves })
const move = (id, name, steps, event = 'manual', when = 'always') => ({
  id,
  name,
  event,
  when,
  steps: expand(steps),
})
function betting(id, name, last) {
  const finish =
    ' compareFive?alone splitPot?alone results?alone ' +
    (last ? 'compareFive?done splitPot?done results?done' : 'advance?done close?done queue?done') +
    ' front'
  return phase(
    id,
    name,
    move('check', 'Parole', 'shift' + finish, 'pass', 'closed'),
    move('open', 'Miser', 'pay:limit open front', 'bet', 'closed'),
    move('call', 'Suivre', 'pay:limit shift' + finish, 'bet', 'open'),
    move('fold', 'Se coucher', 'fold shift' + finish, 'pass'),
  )
}
function groups(sets) {
  const finish = (sets ? 'requireGroup ' : '') + 'win?empty'
  return sequence(
    '',
    phase(
      'pick',
      'Pioche',
      move('stock', 'Piocher', 'pick:1 go:lay', 'draw', 'stock'),
      move('take', 'Défausse', 'pileDraw go:lay', 'draw', 'pile'),
    ),
    phase(
      'lay',
      'Pose et défausse',
      move('meld', 'Poser', (sets ? 'set' : 'meld') + ':3 ' + finish, 'play'),
      move(
        'discard',
        'Défausser',
        'discard ' + finish + ' ' + (sets ? 'groups' : 'shortest') + '?dry next go:pick',
        'play',
      ),
    ),
  )
}
const programs = {
  duel: sequence(
    'blind',
    phase(
      'duel',
      'Confrontation',
      move('flip', 'Retourner', 'compare:1 award round longest?last longest?rounds nextHand', 'collect'),
    ),
  ),
  pairs: sequence(
    'pairs places ranked?last nextHand?empty',
    phase(
      'pairs',
      'Paires',
      move('steal', 'Tirer une carte', 'steal pairs places ranked?last nextHand', 'draw'),
    ),
  ),
  runs: groups(false),
  sets: groups(true),
  showdown: sequence(
    'ante:limit queue',
    betting('stake', 'Première mise', false),
    phase(
      'exchange',
      'Échange',
      move(
        'swap',
        'Échanger ou garder',
        'swap:3 shift advance?done close?done queue?done front',
        'draw',
      ),
    ),
    betting('final', 'Dernière mise', true),
  ),
  ceiling: sequence(
    'reveal:1 bury:1 charge:10 queue',
    phase(
      'total',
      'Face à la banque',
      ...['hit', 'stand'].map((id, j) =>
        move(
          id,
          j ? 'Rester' : 'Tirer',
          (j ? 'shift' : 'pick:1 shift?above') +
            ' front?queued unbury?done bankDraw:17?done compareTotal?done payout:10?done payoutBonus:5?done results?done',
          j ? 'pass' : 'draw',
          j ? 'always' : 'canHit',
        ),
      ),
    ),
  ),
  claims: sequence(
    'family',
    phase(
      'claims',
      'Annonce',
      move('claim', 'Annoncer', 'conceal next', 'play', 'ongoing'),
      move('accept', 'Accepter', 'winLast', 'pass', 'pending'),
      move(
        'accuse',
        'Menteur !',
        'inspect giveBack?falsehood penalty?truth winLast?previousOut previous?truth family',
        'collect',
        'concealed',
      ),
    ),
  ),
  market: sequence(
    'reveal:4',
    phase(
      'exchange',
      'Échanges',
      move('trade', 'Échanger', 'trade resetVotes', 'play'),
      move('signal', 'Kems !', 'allies?allySet enemies?noAlly'),
      move('counter', 'Contre', 'allies?enemySet enemies?noEnemy'),
      move('vote', 'Renouveler', 'vote redraw?fullVote resetVotes?fullVote', 'manual', 'fresh'),
    ),
  ),
  race: sequence(
    'reveal:2 split',
    phase(
      'race',
      'Course',
      move('place', 'Poser', 'replaceSlot refill win?empty', 'play'),
      move('refresh', 'Bloqués ?', 'refresh shortest?noMatch'),
    ),
  ),
  risk: sequence(
    'emptyHands',
    phase(
      'risk',
      'Série',
      move('risk', 'Retourner', 'reveal:1 bank?safeLast clear?stop best?dry next?repeat', 'draw'),
      move('bank', 'Garder', 'bank clear best?goal next', 'collect', 'pile'),
    ),
  ),
}

export const presets = {
  president: {
    ...base,
    title: 'Président',
    pass: 'round',
    exchange: 2,
    notes:
      'Pose autant de cartes, de valeur égale ou supérieure. Après deux poses de même valeur, le suivant doit jouer cette valeur ou son tour saute automatiquement. Le 2 ferme le pli et donne la relance. Vide ta main pour te classer.',
    rules: [
      guard('Former un groupe de même valeur', [['same']]),
      guard('Respecter la taille du groupe', [['size']]),
      guard('Égaler ou dépasser la valeur posée', [['atLeast']]),
      after('Même valeur ou tour sauté', [['repeatRank']], [['matchNext']]),
      after('Le 2 ferme le pli', [['value', '2']], [['clear'], ['again']]),
      after('Classer les mains vides', [['left', 0]], [['rank']]),
    ],
  },
  tarot: {
    ...base,
    title: 'Tarot',
    showDog: false,
    showTrick: true,
    min: 3,
    max: 5,
    ranks: '1 2 3 4 5 6 7 8 9 10 V C D R',
    replace: false,
    reserve: 6,
    reduceAt: 5,
    partnerAt: 5,
    extras: [
      {
        symbol: '★',
        ranks: Array.from({ length: 21 }, (_, i) => i + 1).join(' '),
        type: 'trump',
        copies: 1,
      },
      { symbol: '☾', ranks: 'Exc', type: 'free', copies: 1 },
    ],
    auction: [
      { name: 'Petite', factor: 1, stock: 'take' },
      { name: 'Garde', factor: 2, stock: 'take' },
      { name: 'Garde sans', factor: 4, stock: 'keep' },
      { name: 'Garde contre', factor: 6, stock: 'give' },
    ],
    points: '*=0.5 V=1.5 C=2.5 D=3.5 R=4.5! ★1=4.5* ★21=4.5* ☾Exc=4.5*',
    goals: '56 51 41 36',
    baseScore: 25,
    notes:
      'Enchéris ou passe. Si tout le monde passe, on redistribue. À cinq, appelle un partenaire. Selon le contrat, prends le chien puis écarte autant de cartes. Fournis la couleur, sinon coupe et surcoupe si possible. Les plis et le contrat sont décomptés sans primes.',
    rules: [
      guard('Une seule carte par tour', [['count', 1]]),
      guard('Fournir la couleur demandée', [['follow']]),
      guard('Couper à défaut de couleur', [['cut']]),
      guard('Monter à l’atout si possible', [['over']]),
      after('Attribuer le pli le plus fort', [['full']], [['trick']]),
      after('Compter le contrat', [['empty']], [['score']]),
      rule('Redistribuer si tout le monde passe', 'auctionEnd', [['noTaker']], [['redeal']]),
    ],
  },
  prisme: {
    ...base,
    title: 'Tilt !',
    hand: 7,
    ranks: '1 2 3 4 5 6 7 8 9 10 11',
    suits: 'Rouge Bleu Jaune Vert',
    actionCards: [
      { id: 'echo', name: 'Écho', copies: 1, icon: 'rotate-ccw' },
      { id: 'pause', name: 'Pause', copies: 1, icon: 'ban' },
      { id: 'reverse', name: 'Inversion', copies: 1, icon: 'repeat-2' },
      { id: 'draw', name: 'Pioche double', copies: 1, icon: '' },
      { id: 'free', name: 'Libre', copies: 3, neutral: true, icon: 'palette' },
    ],
    draw: true,
    recycle: true,
    flip: true,
    colors: true,
    extras: [],
    notes:
      'Vide ta main en posant une carte de même couleur, de même numéro ou de même action. Le joker Libre te permet de choisir la prochaine couleur. Si tu pioches, ton tour se termine. Retrouve les effets des cartes dans les règles.',
    rules: [
      guard('Une carte à la fois', [['count', 1]]),
      guard('Même couleur, numéro ou action', [['matchSuit'], ['matchRank'], ['wild']], true),
      after('Remporter la manche', [['left', 0]], [['win']]),
      after('Sauter un tour', [['card', 'pause']], [['skip']]),
      after('Inverser le sens', [['card', 'reverse']], [['reverse']]),
      after('Faire piocher deux cartes', [['card', 'draw']], [['nextDraw', 2]]),
      after('Choisir la couleur', [['card', 'free']], [['choose']]),
      after('Écho · rejouer', [['card', 'echo']], [['again']]),
    ],
  },
  libre: {
    ...blank,
    title: 'Table libre',
    min: 1,
    turns: false,
    collect: true,
    pass: 'none',
    tokens: 100,
    ranks: '2 3 4 5 6 7 8 9 10 V D R A',
    notes:
      'Piochez, posez des cartes et ramassez les plis. Misez des jetons et récupérez le pot. L’hôte peut mettre fin à la manche.',
  },
  belote: {
    ...base,
    title: 'Belote',
    winAt: 1000,
    teamFormat: '2v2',
    min: 4,
    max: 4,
    hand: 8,
    ranks: '7 8 9 V D R 10 A',
    replace: false,
    points: 'V=2 D=3 R=4 10=10 A=11',
    trumpRanks: '7 8 D R 10 A 9 V',
    trumpPoints: 'V=20 9=14',
    auction: items(base.suits).map((name) => ({ name, factor: 1, stock: 'keep' })),
    notes:
      'Par équipes de deux. Chacun peut passer ou choisir l’atout. La première prise clôt les enchères. Fournis la couleur, coupe si les adversaires sont maîtres et monte à l’atout si possible. Dix points au dernier pli. L’équipe preneuse doit dépasser la défense. Une donne sans annonces ni primes.',
    rules: [
      guard('Une carte par tour', [['count', 1]]),
      guard('Fournir la couleur demandée', [['follow']]),
      guard('Couper si le partenaire ne mène pas', [['teamCut']]),
      guard('Monter à l’atout si nécessaire', [['teamOver']]),
      after('Attribuer le pli', [['full']], [['trick']]),
      after('Compter les équipes et le dernier pli', [['empty']], [['teams', 10]]),
    ],
  },
  bataille: {
    ...base,
    title: 'Bataille',
    max: 6,
    ranks: standard,
    ...programs.duel,
    notes:
      'Retourne la première carte de chaque paquet. La plus forte remporte le pli. En cas d’égalité, les ex æquo posent une carte cachée puis rejouent. Les cartes gagnées retournent sous le paquet. Le plus grand paquet gagne après 100 plis ou dès qu’il reste seul.',
    limit: 100,
  },
  pouilleux: {
    ...base,
    title: 'Pouilleux',
    ranks: '2 3 4 5 6 7 8 9 10 D R A',
    extras: [{ symbol: '★', ranks: 'V', type: 'normal', copies: 1 }],
    ...programs.pairs,
    notes:
      'Les paires de même valeur disparaissent automatiquement. Tire une carte au hasard chez le prochain joueur encore en lice. Vide ta main avant les autres. Le dernier joueur garde le valet solitaire.',
  },
  huit: {
    ...base,
    title: '8 américain',
    actionCards: [
      { id: 'change', name: 'Huit', face: '8', icon: 'palette', copies: 1 },
      { id: 'double', name: 'As', face: 'A', icon: 'layers-plus', copies: 1 },
      { id: 'pause', name: 'Valet', face: 'V', icon: 'ban', copies: 1 },
    ],
    max: 6,
    ranks: standard,
    hand: 7,
    draw: true,
    recycle: true,
    flip: true,
    notes:
      'Joue sur la même famille ou la même valeur. Un huit change la famille, un as fait piocher deux cartes et un valet saute un tour. Piocher termine le tour. Vide ta main en premier.',
    rules: [
      guard('Une carte par tour', [['count', 1]]),
      guard('Même famille, même valeur ou huit', [['matchSuit'], ['matchRank'], ['value', '8']], true),
      after('Finir sa main', [['left', 0]], [['win']]),
      after('Changer de famille', [['card', 'change']], [['choose']]),
      after('Faire piocher deux cartes', [['card', 'double']], [['nextDraw', 2]]),
      after('Sauter un tour', [['card', 'pause']], [['skip']]),
    ],
  },
  rami: {
    ...base,
    title: 'Rami',
    max: 5,
    hand: 7,
    ranks: standard,
    ...programs.runs,
    flip: true,
    notes:
      'Pioche ou prends la défausse. Pose au moins trois cartes de même valeur ou une suite de la même famille (as haut). Complète aussi les groupes déjà posés. Défausse une carte pour passer la main. Le premier à vider sa main gagne. Si la pioche est vide, la plus petite main gagne.',
  },
  canasta: {
    ...base,
    title: 'Canasta',
    max: 4,
    hand: 11,
    ranks: standard,
    copies: 2,
    ...programs.sets,
    flip: true,
    limit: 7,
    notes:
      'Variante individuelle sans jokers. Pioche ou prends la dernière défausse. Pose au moins trois cartes de même valeur ou complète tes groupes. Défausse une carte pour finir ton tour. Il faut un groupe de sept pour sortir. À pioche vide, le plus de groupes de sept puis la plus petite main gagne.',
  },
  poker: {
    ...base,
    title: 'Poker fermé',
    max: 5,
    hand: 5,
    ranks: standard,
    tokens: 100,
    ...programs.showdown,
    limit: 5,
    notes:
      'Cinq cartes privées. Chacun verse une mise initiale. Deux tours de mises avec une seule ouverture possible par tour. Entre les deux, échange jusqu’à trois cartes. À la fin, la meilleure combinaison remporte le pot. Jetons fictifs remis à zéro à chaque donne.',
  },
  blackjack: {
    ...base,
    title: 'Blackjack',
    max: 6,
    min: 1,
    hand: 2,
    ranks: standard,
    ...programs.ceiling,
    limit: 21,
    tokens: 100,
    points: '2=2 3=3 4=4 5=5 6=6 7=7 8=8 9=9 10=10 V=10 D=10 R=10 A=11*',
    notes:
      'Chacun joue contre la banque pour dix jetons fictifs. Tire ou reste sans dépasser 21. Les as valent 1 ou 11. La banque tire sous 17. Un 21 initial prime et paie 3 pour 2. Sans double, séparation ni assurance.',
  },
  menteur: {
    ...base,
    title: 'Menteur',
    max: 6,
    ranks: standard,
    ...programs.claims,
    notes:
      'Pose une carte face cachée en annonçant la famille indiquée, même si tu bluffes. Le joueur suivant peut accepter ou contester. Le menteur ou l’accusateur à tort ramasse toute la pile. Après un défi, la famille change. La dernière pose doit être acceptée ou défendue.',
  },
  kems: {
    ...base,
    title: 'Kems',
    teamFormat: '2v2',
    min: 4,
    max: 4,
    hand: 4,
    ranks: standard,
    turns: false,
    ...programs.market,
    notes:
      'Repère ton partenaire grâce à la lettre de ton équipe. Convenez en privé d’un signe. Sélectionne une carte de ta main puis touche une carte du centre pour échanger. Quand ton partenaire signale un carré, annonce Kems. Contre si un adversaire a un carré. Une erreur donne la victoire à l’autre équipe. Quatre votes renouvellent le centre.',
  },
  speed: {
    ...base,
    title: 'Speed',
    max: 2,
    hand: 5,
    ranks: standard,
    turns: false,
    ...programs.race,
    notes:
      'Jouez simultanément. Sélectionne une carte puis une pile voisine en valeur (as et deux se touchent). Ta réserve complète ta main. Si personne ne peut jouer, retourne les piles. Vide ta main et ta réserve en premier.',
  },
  risque: {
    ...base,
    title: 'Poule mouillée',
    ranks: standard,
    ...programs.risk,
    hand: 1,
    limit: 10,
    notes:
      'Variante stop ou encore. Retourne une carte à la fois ou sécurise les points de la série. Une famille en double fait perdre la série. Chaque carte vaut un point. Atteins dix points avant les autres.',
  },
}

// Convert saved variants once, without changing the original local storage entry.
export function upgrade(key, old) {
  if (old.version === 2) {
    const { format, ...saved } = structuredClone(old)
    // Migrate only the former built-in deck. Leave unrelated custom numbers alone.
    if (
      key === 'prisme' &&
      !saved.actionCards &&
      saved.ranks === '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15' &&
      saved.suits === '● ▲ ◆ ✦' &&
      !saved.points &&
      saved.extras?.length === 1 &&
      saved.extras[0].ranks === 'Libre' &&
      saved.extras[0].type === 'wild' &&
      !saved.rules.some((r) =>
        r.when.some((t) => t.test === 'suit' && t.value === saved.extras[0].symbol),
      )
    ) {
      const model = presets.prisme
      const symbols = items(saved.suits)
      saved.ranks = model.ranks
      saved.suits = model.suits
      saved.actionCards = structuredClone(model.actionCards)
      for (const a of saved.actionCards) a.copies = a.neutral ? saved.extras[0].copies : saved.copies
      saved.extras = []
      const mapping = { 12: 'echo', 13: 'pause', 14: 'reverse', 15: 'draw', Libre: 'free' }
      for (const r of saved.rules)
        for (const t of r.when) {
          if (t.test === 'value' && Object.hasOwn(mapping, t.value)) {
            t.test = 'card'
            t.value = mapping[t.value]
          } else if (t.test === 'suit') t.value = items(saved.suits)[symbols.indexOf(t.value)]
        }
    }
    const code = format === 'meld' ? (old.limit ? 'sets' : 'runs') : format
    return {
      opening: [],
      phases: [],
      ...(Object.hasOwn(programs, code) ? structuredClone(programs[code]) : {}),
      ...saved,
    }
  }
  const cfg = structuredClone(presets[key])
  for (const k of ['title', 'hand', 'tokens', 'turns', 'ranks', 'suits', 'notes'])
    if (old[k] !== undefined) cfg[k] = old[k]
  if (old.mode === 'free' && old.turns) cfg.pass = 'turn'
  if (old.mode === 'climb') {
    // Older climbing variants did not force a reply or close the pile on a two.
    cfg.rules = cfg.rules.filter((r) => r.on === 'guard' || r.then.some((a) => a.op === 'rank'))
    if (!old.equal) cfg.rules[2] = guard('Dépasser la valeur posée', [['higher']])
    if (old.groups === false) cfg.rules.unshift(guard('Une carte à la fois', [['count', 1]]))
  }
  if (old.mode === 'match') {
    cfg.actionCards = []
    if (!old.ranks) cfg.ranks += ' 12 13 14 15'
    cfg.rules = cfg.rules.slice(0, 6)
    cfg.extras = []
    cfg.rules[1].when = cfg.rules[1].when.filter((c) =>
      c.test === 'matchSuit' ? old.match !== 'rank' : c.test === 'matchRank' && old.match !== 'suit',
    )
    for (const [i, k] of ['skip', 'reverse', 'draw'].entries()) {
      const r = cfg.rules[i + 3]
      r.when[0].test = 'value'
      if (items(cfg.ranks).includes(old[k])) r.when[0].value = old[k]
      else r.off = true
    }
    cfg.rules = cfg.rules.filter((r) => !r.off)
  }
  return cfg
}
