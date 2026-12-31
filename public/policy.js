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
    check(
      Number.isInteger(a.copies) && a.copies >= 1 && a.copies <= 6,
      'Choisis de 1 à 6 exemplaires par action.',
    )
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
          ['win', 'end', 'rank', 'teams', 'score'].includes(x.op),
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
