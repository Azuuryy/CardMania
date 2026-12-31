// Standalone action cards are printed once per colour (or once in the neutral deck).
// A face binds an action to an existing rank without changing the composition of a traditional deck.
export const palette = [
  '#ff6c5e',
  '#58aaff',
  '#ffda47',
  '#54d9a8',
  '#b38bff',
  '#ff9fc6',
  '#ff9754',
  '#a6ec7d',
]
export const paintAt = (cfg, i) => cfg.palette?.[i] || palette[i % palette.length]
export function ink(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b < 140 ? '#ffffff' : '#171421'
}
export function definitions(cfg) {
  return cfg.actionCards || []
}
export const validCopies = (n) => Number.isSafeInteger(n) && n > 0
export function addedSize(cfg, n) {
  return definitions(cfg).reduce((s, c) => s + (c.face ? 0 : c.copies * (c.neutral ? 1 : n)), 0)
}
export function validateCards(cfg, ranks, check, emblems) {
  if (cfg.palette !== undefined)
    check(
      Array.isArray(cfg.palette) &&
        cfg.palette.length <= 8 &&
        cfg.palette.every((h) => typeof h === 'string' && /^#[a-f0-9]{6}$/i.test(h)),
      'Palette invalide.',
    )
  if (cfg.actionCards === undefined) return
  const cards = cfg.actionCards
  check(Array.isArray(cards) && cards.length <= 32, 'Maximum 32 cartes action différentes.')
  const ids = new Set(),
    names = new Set(),
    faces = new Set()
  for (const a of cards) {
    check(
      a && typeof a.id === 'string' && /^[a-z][a-z0-9_-]{0,40}$/.test(a.id) && !ids.has(a.id),
      'Identifiant de carte action invalide ou dupliqué.',
    )
    check(
      typeof a.name === 'string' &&
        a.name.trim() === a.name &&
        a.name.length &&
        a.name.length <= 24 &&
        !names.has(a.name.toLowerCase()),
      'Choisis un nom distinct par action (24 caractères maximum).',
    )
    check(
      typeof a.icon === 'string' && (!a.icon || Object.hasOwn(emblems, a.icon)),
      'Icône de carte inconnue.',
    )
    check(validCopies(a.copies), 'Choisis un nombre entier positif d’exemplaires par action.')
    check(a.neutral === undefined || typeof a.neutral === 'boolean', 'Type de carte invalide.')
    if (a.face !== undefined) {
      check(
        !a.neutral &&
          typeof a.face === 'string' &&
          a.face.length > 0 &&
          a.face.length <= 16 &&
          !faces.has(a.face),
        'Valeur liée invalide ou déjà utilisée.',
      )
      faces.add(a.face)
    } else check(!ranks.includes(a.name), 'Ce nom existe déjà dans les valeurs ordinaires.')
    ids.add(a.id)
    names.add(a.name.toLowerCase())
  }
}
export const universal = (r) => r.on === 'guard' || r.scope === 'global'
const required = (r) => (!r.any || r.when.length === 1 ? r.when : [])
function exclusive(a, b) {
  if (a.phase && b.phase && a.phase !== b.phase) return true
  return required(a).some((x) =>
    required(b).some(
      (y) =>
        x.test === y.test &&
        (x.value === y.value
          ? !!x.not !== !!y.not
          : !x.not &&
            !y.not &&
            ['card', 'value', 'suit', 'count', 'left', 'players', 'pile'].includes(x.test)),
    ),
  )
}
// Conservative allow-list. Only disjoint, commuting effects may share an unordered event.
function independent(x, y) {
  if (x === y) return ['tokens', 'points'].includes(x)
  const simple = [
    'tokens',
    'points',
    'again',
    'skip',
    'reverse',
    'choose',
    'nextDraw',
    'selfDraw',
    'clear',
  ]
  if (!simple.includes(x) || !simple.includes(y)) return false
  return ![
    ['again', 'skip'],
    ['nextDraw', 'reverse'],
    ['selfDraw', 'nextDraw'],
    ['clear', 'nextDraw', 'selfDraw'],
  ].some((group) => group.includes(x) && group.includes(y))
}
// A stackable action must be unambiguous when another rule names it as a reply.
export function stackId(rule) {
  const c = rule.when[0]
  return rule.on === 'play' &&
    rule.when.length === 1 &&
    c.test === 'card' &&
    !c.not &&
    rule.then.some((a) => a.op === 'stackDraw')
    ? c.value
    : null
}
export function canStack(step) {
  return step.op === 'stackDraw' && !step.noStack
}
// The first criterion keeps the original file format. Additional criteria concern
// the same hand, but may be satisfied by different cards.
export const disputeConditions = (cfg) => ({
  suit: cfg.colors ? 'La couleur demandée' : 'La famille demandée',
  rank: 'La même valeur ou action',
  playable: 'Une autre carte jouable',
  wild: 'Un autre joker',
  action: 'Une autre carte action',
  ordinary: 'Une carte ordinaire',
  last: 'Une seule carte en main',
  stacked: 'Un cumul à régler',
})
export const criteriaOf = (d) => [d.condition, ...(d.more ?? [])]
// Only immediate effects make sense here. The debt already owns the turn and the reply.
export const outcomeOps = ['peek', 'selfDraw', 'nextDraw', 'points', 'tokens', 'pot', 'reverse', 'clear']
export const targetedEffect = (op) => !['reverse', 'clear'].includes(op)
export function validateReactions(cfg, check, actions) {
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
  const live = cfg.rules.filter((r) => !r.off)
  const { drawPolicy: d, announcement: a } = cfg
  const active = live.filter((r) => r.then.some((s) => s.op === 'stackDraw'))
  if (d !== undefined || a !== undefined || active.length)
    check(
      cfg.turns && !cfg.phases?.length,
      'Les réactions et la pioche personnalisée demandent le tour par tour sans phases.',
    )
  if (d !== undefined) {
    check(
      cfg.draw &&
        d &&
        ['always', 'blocked'].includes(d.when) &&
        ['end', 'last', 'any', 'until'].includes(d.after) &&
        int(d.limit, 0, 300) &&
        (d.after !== 'end' || d.limit === 1) &&
        (d.after !== 'until' || d.when === 'blocked'),
      'Vérifie les options de pioche dans Partie.',
    )
    check(
      !live.some(
        (r) =>
          r.on === 'draw' &&
          r.then.some((s) =>
            ['again', 'skip', 'next', 'nextHand', 'first', 'previous', 'front'].includes(s.op),
          ),
      ),
      'Après une pioche, choisis qui joue dans Partie ou dans une règle, pas les deux.',
    )
  }
  if (a !== undefined)
    check(
      a &&
        typeof a.label === 'string' &&
        a.label.trim() &&
        a.label.length <= 32 &&
        ['opponents', 'others'].includes(a.audience) &&
        int(a.count, 1, 50) &&
        int(a.seconds, 0, 120) &&
        int(a.penalty, 1, 99) &&
        int(a.falsePenalty, 0, 99),
      'Vérifie le texte, le délai et les quantités de l’annonce.',
    )
  const subAction = (s) =>
    s &&
    outcomeOps.includes(s.op) &&
    (s.who === undefined || ['actor', 'challenger'].includes(s.who)) &&
    s.dispute === undefined &&
    s.then === undefined &&
    (!actions[s.op][1] || int(s.value, 1, 99))
  const outcome = (o) =>
    o &&
    ['return', 'cancel', 'accept'].includes(o.effect) &&
    int(o.extra, 0, 99) &&
    (o.effect !== 'cancel' || !o.extra) &&
    typeof o.keep === 'boolean' &&
    (o.then === undefined || (Array.isArray(o.then) && o.then.length <= 8 && o.then.every(subAction)))
  const ids = active.map(stackId)
  const replies = new Set(active.filter((r) => r.then.some(canStack)).map(stackId))
  check(new Set(ids).size === ids.length, 'Une seule règle de cumul active par carte.')
  for (const r of cfg.rules)
    for (const s of r.then)
      if (s.op !== 'stackDraw') {
        check(
          s.dispute === undefined && s.noStack === undefined,
          'Seule une pioche avec réaction peut être contestée.',
        )
      } else {
        const d = s.dispute
        if (d !== undefined)
          check(
            d &&
              (d.more === undefined || (Array.isArray(d.more) && d.more.length <= 7)) &&
              (d.any === undefined || typeof d.any === 'boolean') &&
              criteriaOf(d).every(
                (key) => typeof key === 'string' && Object.hasOwn(disputeConditions(cfg), key),
              ) &&
              new Set(criteriaOf(d)).size === criteriaOf(d).length &&
              outcome(d.success) &&
              outcome(d.failure),
            'Vérifie la condition et les deux conséquences de la contestation.',
          )
        check(
          typeof s.same === 'boolean' &&
            typeof s.keep === 'boolean' &&
            typeof s.optional === 'boolean' &&
            Array.isArray(s.replies) &&
            (s.noStack === undefined || (s.noStack === true && d && !s.same && !s.replies.length)) &&
            s.replies.length <= 32 &&
            new Set(s.replies).size === s.replies.length &&
            s.replies.every((id) => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,40}$/.test(id)),
          'Options de cumul invalides.',
        )
        if (r.off) continue
        check(
          cfg.min >= 2 && cfg.replace && stackId(r),
          'Pour cumuler ou contester, choisis une seule condition « Carte action », au moins deux joueurs et une défausse remplacée.',
        )
        check(
          s.replies.every((id) => replies.has(id) && id !== stackId(r)),
          'Une réponse au cumul est absente ou désactivée. Retire-la ou réactive son effet.',
        )
        for (const other of live) {
          if (other.on !== 'play' || exclusive(r, other)) continue
          check(
            universal(r) || other.scope !== 'first' || live.indexOf(other) >= live.indexOf(r),
            'La règle prioritaire « ' +
              other.name +
              ' » risque de bloquer le cumul. Place le cumul avant elle.',
          )
          check(
            !other.then.some(
              (t) =>
                t !== s &&
                [
                  'nextDraw',
                  'stackDraw',
                  'skip',
                  'again',
                  'matchNext',
                  'next',
                  'first',
                  'nextHand',
                  'previous',
                  'front',
                  'clear',
                  'take',
                  'trick',
                ].includes(t.op),
            ),
            'Cumul incompatible avec « ' +
              other.name +
              ' ». Retire la seconde pioche ou le déplacement du tour.',
          )
        }
      }
}

export function checkUniversals(rules, check) {
  const live = rules.filter((r) => !r.off)
  for (let i = 0; i < live.length; i++) {
    const a = live[i]
    if (universal(a)) {
      const ops = a.then.map((t) => t.op)
      check(
        !(ops.includes('skip') && ops.includes('again')),
        'Conflit dans « ' + a.name + ' » entre passer et rejouer.',
      )
      if (a.on === 'guard') check(!exclusive(a, a), 'Conditions incompatibles dans « ' + a.name + ' ».')
    }
    for (const b of live.slice(i + 1)) {
      if (a.on !== b.on || (!universal(a) && !universal(b))) continue
      if (a.phase && b.phase && a.phase !== b.phase) continue
      // A final result in the sequential pass does not compete with earlier bonus effects.
      const ordered = universal(a) ? b : a
      if (
        !universal(ordered) &&
        ordered.then.every((x) => ['win', 'end'].includes(x.op)) &&
        !(ordered === a ? b : a).then.some((x) =>
          ['win', 'end', 'rank', 'teams', 'score', 'forfeit'].includes(x.op),
        )
      )
        continue
      const conflict =
        a.on === 'guard'
          ? exclusive(a, b)
          : !exclusive(a, b) && a.then.some((x) => b.then.some((y) => !independent(x.op, y.op)))
      check(
        !conflict,
        'Conflit entre « ' +
          a.name +
          ' » et « ' +
          b.name +
          ' ». ' +
          (a.on === 'guard'
            ? 'Ces conditions sont incompatibles.'
            : 'Précise les conditions ou passe en mode ordonné.'),
      )
    }
  }
}
