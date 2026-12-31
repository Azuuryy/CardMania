// Shared vocabulary. Only these declarative operations can be executed.
export const predicates = {
  always: 'Toujours',
  pile: 'Pile non vide',
  stock: 'Pioche disponible',
  dry: 'Pioche vide',
  empty: 'Main vide',
  last: 'Une main en lice',
  alone: 'Un joueur en lice',
  goal: 'Objectif atteint',
  rounds: 'Limite de plis atteinte',
  above: 'Total ≥ seuil',
  below: 'Total < seuil',
  done: 'File terminée',
  queued: 'File non terminée',
  open: 'Mise ouverte',
  closed: 'Aucune mise ouverte',
  fullVote: 'Tous ont voté',
  fresh: 'Pas encore voté',
  repeat: 'Famille en double',
  safeLast: 'Dernière carte sans doublon',
  stop: 'Doublon ou pioche vide',
  concealed: 'Cartes cachées présentes',
  pending: 'Dernière annonce à confirmer',
  ongoing: 'Aucune sortie à confirmer',
  truth: 'Dernière annonce exacte',
  falsehood: 'Dernière annonce fausse',
  previousOut: 'Main de l’annonceur vide',
  allySet: 'Partenaire avec une main uniforme',
  enemySet: 'Adversaire avec une main uniforme',
  noAlly: 'Partenaire sans main uniforme',
  noEnemy: 'Aucune main adverse uniforme',
  noChoices: 'Aucune pile voisine possible',
  noReserve: 'Réserves épuisées',
  noMatch: 'Aucun coup ni relance possible',
  hasCards: 'Joueur avec des cartes',
  active: 'Joueur sans classement',
  picked: 'Sélection non vide',
  single: 'Une carte sélectionnée',
  matching: 'Sélection de même valeur',
  hasTokens: 'Assez pour la mise',
  canHit: 'Sous le seuil et pioche disponible',
}
export const sections = {
  table: 'Table et pioche',
  hand: 'Mains et groupes',
  hidden: 'Bluff et équipes',
  turn: 'Tours et phases',
  money: 'Jetons et mises',
  points: 'Scores et victoire',
  rules: 'Effets de règles',
}
export const library = {}
function group(section, entries) {
  for (const [op, [label, arg, input]] of Object.entries(entries))
    library[op] = { section, label, arg, input }
}
group('table', {
  reveal: ['Retourner des cartes au centre', 'number'],
  bury: ['Réserver des cartes face cachée', 'number'],
  unbury: ['Dévoiler la réserve au centre'],
  split: ['Répartir la pioche en réserves privées'],
  refill: ['Compléter sa main depuis sa réserve'],
  refresh: ['Relancer les piles avec les réserves'],
  emptyHands: ['Remettre toutes les mains dans la pioche'],
  blind: ['Mélanger et masquer les mains'],
  compare: ['Comparer les sommets et départager les égalités', 'number'],
  award: ['Distribuer les cartes comparées aux vainqueurs'],
  round: ['Compter un pli de plus'],
  replaceSlot: ['Remplacer la pile voisine en valeur', null, 'adjacent'],
  trade: ['Échanger avec une carte du centre', null, 'slot'],
  redraw: ['Renouveler les cartes du centre'],
  vote: ['Ajouter son vote'],
  resetVotes: ['Effacer les votes'],
  discard: ['Défausser une carte', null, 'one'],
  lay: ['Poser la sélection au centre', null, 'many'],
  pileDraw: ['Prendre le sommet de la défausse'],
  pick: ['Prendre dans la pioche', 'number'],
})
group('hand', {
  steal: ['Tirer chez le prochain joueur ayant des cartes'],
  pairs: ['Retirer les paires de toutes les mains'],
  places: ['Classer les mains vides'],
  meld: ['Former ou compléter un groupe ou une suite', 'number', 'many'],
  set: ['Compléter ses groupes de même valeur', 'number', 'many'],
  requireGroup: ['Exiger un groupe du seuil avant la sortie'],
  swap: ['Remplacer jusqu’à N cartes', 'number', 'optional'],
})
group('hidden', {
  family: ['Annoncer la famille suivante'],
  conceal: ['Poser face cachée et mémoriser l’auteur', null, 'one'],
  inspect: ['Vérifier la dernière famille annoncée'],
  giveBack: ['Rendre la pile cachée à son auteur'],
  penalty: ['Ramasser la pile cachée'],
  previous: ['Redonner la main à l’annonceur'],
  winLast: ['Faire gagner le dernier annonceur'],
  allies: ['Faire gagner son équipe'],
  enemies: ['Faire gagner l’équipe adverse'],
})
group('turn', {
  next: ['Passer au joueur suivant'],
  nextHand: ['Prochaine main non vide'],
  first: ['Revenir au premier joueur'],
  queue: ['Créer une file des joueurs actifs'],
  shift: ['Retirer la tête de file'],
  front: ['Donner la main au premier de la file'],
  go: ['Aller à la phase', 'phase'],
  advance: ['Passer à la phase suivante'],
  fold: ['Se retirer de la manche'],
})
group('money', {
  ante: ['Prélever la mise de chacun vers le pot', 'number'],
  pay: ['Verser une mise au pot', 'number'],
  open: ['Ouvrir la mise et rappeler les autres joueurs'],
  close: ['Fermer la mise'],
  charge: ['Prélever une mise pour la banque', 'number'],
  bankDraw: ['Compléter la banque jusqu’à', 'number'],
  compareTotal: ['Comparer les mains à la banque avec le plafond'],
  payout: ['Payer les gains et rendre les égalités', 'number'],
  payoutBonus: ['Prime du plafond en deux cartes', 'number'],
  compareFive: ['Comparer les combinaisons de cinq cartes'],
  splitPot: ['Partager le pot entre les gagnants'],
  results: ['Publier le résultat de la comparaison'],
})
group('points', {
  bank: ['Ajouter la taille de la pile au score'],
  best: ['Meilleur score gagnant'],
  longest: ['Plus grande main gagnante'],
  shortest: ['Plus petite main gagnante'],
  groups: ['Départager par groupes puis petite main'],
  ranked: ['Faire gagner le premier classé'],
})
export const stepsOf = (cfg) => [
  ...cfg.rules.filter((rule) => !rule.off).flatMap((rule) => rule.then),
  ...(cfg.opening || []),
  ...(cfg.phases || []).flatMap((p) => p.moves.flatMap((m) => m.steps)),
]
export const uses = (cfg, op) => stepsOf(cfg).some((s) => s.op === op)
export const inputOf = (m) => m.steps.map((s) => library[s.op]?.input).find(Boolean)
export const current = (r) => r.cfg.phases?.find((p) => p.id === r.board?.step)
export const normal = (r) => !current(r) || current(r).normal
export const amount = (cfg, s) => (s.value === 'limit' ? cfg.limit : s.value)
export const actionEvents = {
  play: 'Pose',
  draw: 'Pioche',
  pass: 'Passe',
  collect: 'Ramassage',
  bet: 'Mise',
  manual: 'Autre action',
}
export function registerEffects(actions) {
  group(
    'rules',
    Object.fromEntries(
      Object.entries(actions).map(([id, [label, arg]]) => [id, [label, arg ? 'number' : undefined]]),
    ),
  )
}
export function validatePlan(cfg, check, deckSize) {
  const phases = cfg.phases ?? [],
    opening = cfg.opening ?? []
  const word = (v, n) => typeof v === 'string' && v.trim().length > 0 && v.length <= n
  const id = (v) => word(v, 32) && /^[A-Za-z][A-Za-z0-9_]*$/.test(v)
  const valid = (dict, k) => typeof k === 'string' && Object.hasOwn(dict, k)
  const list = (a, n) => Array.isArray(a) && a.length <= n
  check(
    Number.isInteger(cfg.limit ?? 0) && (cfg.limit ?? 0) >= 0 && (cfg.limit ?? 0) <= 999,
    'Le seuil doit être compris entre 0 et 999.',
  )
  check(
    list(phases, 12) && list(opening, 32) && (!opening.length || phases.length),
    'Ajoute une phase pour la préparation. Maximum 12 phases et 32 actions de départ.',
  )
  const ids = new Set()
  for (const p of phases) {
    check(
      id(p?.id) &&
        !ids.has(p.id) &&
        word(p.name, 40) &&
        typeof p.normal === 'boolean' &&
        list(p.moves, 12) &&
        (p.normal || p.moves.length),
      'Chaque phase doit avoir un nom et au moins un bouton ou les commandes de base.',
    )
    ids.add(p.id)
  }
  function steps(arr, setup = false) {
    check(list(arr, 32) && (setup || arr.length), 'Ajoute au moins une action par bouton (32 maximum).')
    let inputs = 0
    for (const s of arr) {
      check(
        valid(library, s?.op) && valid(predicates, s.if ?? 'always'),
        'Action ou condition de phase inconnue.',
      )
      const meta = library[s.op]
      if (meta.input) inputs++
      if (meta.arg === 'phase') check(ids.has(s.value), 'Choisis une phase de destination valide.')
      if (meta.arg === 'number')
        check(
          (s.value === 'limit' || Number.isInteger(s.value)) &&
            amount(cfg, s) >= 1 &&
            amount(cfg, s) <= 999,
          'Indique une quantité positive ou un seuil non nul pour « ' + meta.label + ' ».',
        )
      if (setup)
        check(
          !meta.input && !['choose', 'skip', 'again', 'rank'].includes(s.op),
          'Cette action exige un tour de jeu.',
        )
    }
    check(inputs <= 1, 'Un seul déplacement de la sélection par bouton.')
  }
  steps(opening, true)
  for (const p of phases) {
    const keys = new Set()
    let slots = 0
    for (const m of p.moves) {
      check(
        id(m?.id) &&
          !keys.has(m.id) &&
          word(m.name, 35) &&
          valid(predicates, m.when) &&
          valid(actionEvents, m.event),
        'Vérifie le nom, la condition et l’événement des boutons.',
      )
      keys.add(m.id)
      steps(m.steps)
      if (['adjacent', 'slot'].includes(inputOf(m))) slots++
    }
    check(slots <= 1, 'Une seule interaction directe avec le centre par phase.')
  }
  if (
    !phases.length &&
    !cfg.rules?.some((r) => r.then?.some?.((s) => library[s.op]?.section !== 'rules'))
  )
    return
  const size = deckSize(cfg)
  const need = opening
    .filter((s) => ['reveal', 'bury'].includes(s.op))
    .reduce((n, s) => n + amount(cfg, s), 0)
  const swap = Math.max(
    0,
    ...stepsOf(cfg)
      .filter((s) => s.op === 'swap')
      .map((s) => amount(cfg, s)),
  )
  check(
    (cfg.hand ? cfg.max * cfg.hand : size - cfg.reserve - Number(cfg.flip)) +
      cfg.reserve +
      Number(cfg.flip) +
      need +
      swap * cfg.max <=
      size,
    'Paquet insuffisant pour la préparation et les échanges.',
  )
  if (uses(cfg, 'compareFive'))
    check(cfg.hand === 5, 'La comparaison de cinq cartes exige cinq cartes en main.')
  if (uses(cfg, 'compareTotal'))
    check(cfg.limit > 0 && cfg.points, 'Indique un plafond et un barème de points.')
  if (uses(cfg, 'steal')) check(cfg.min >= 2, 'Un tirage chez le voisin nécessite deux joueurs.')
  if (uses(cfg, 'allies') || uses(cfg, 'enemies'))
    check(
      cfg.min === cfg.max && cfg.min >= 4 && cfg.min % 2 === 0,
      'Les équipes alternées nécessitent un nombre fixe et pair de joueurs, au moins quatre.',
    )
  if (uses(cfg, 'split')) check(need >= cfg.max, 'Prévois une pile au centre par réserve privée.')
}
