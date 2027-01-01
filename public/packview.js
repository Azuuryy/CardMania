import { icon } from './art.js'
import { esc } from './html.js'
import { glyph, emblems } from './desk.js'
import { palette, paintAt, validCopies } from './policy.js'
import { items, types, passes, actions, actionAllowed, deckSize } from './rules.js'
import { front, back } from './scene/faces.js'
import { zone } from './mapview.js'
import { syncLinks } from './arrange.js'
import { toolbar } from './toolbar.js'
import { tokens } from './tokens.js'
import * as pack from './pack.js'

const { symbols } = pack
const stocks = {
  take: 'Le preneur la prend et écarte',
  keep: 'Elle compte pour le preneur',
  give: 'Elle compte pour la défense',
}
const kinds = { ...types, normal: 'Cartes en plus' }
const kindHelp = {
  trump: 'Bat toutes les familles ordinaires.',
  free: 'Dispense de fournir la famille demandée.',
  wild: 'Peut déclencher la règle de ton choix.',
  normal: 'Des cartes en plus, sans pouvoir particulier.',
}
const cardRoles = { '': 'Ordinaire', '!': 'Protégée', '*': 'Clé' }
const roleHelp = {
  '': 'Carte sans rôle particulier.',
  '!': 'Protégée : interdite à l’écart.',
  '*': 'Clé : interdite à l’écart, et elle change l’objectif du contrat.',
}
const effects = [
  'nextDraw',
  'selfDraw',
  'peek',
  'skip',
  'reverse',
  'again',
  'choose',
  'points',
  'tokens',
  'clear',
]
const count = (n, one, many = one + 's') => n + ' ' + (n > 1 ? many : one)
const number = (n) => String(n).replace('.', ',')
const points = (n) => number(n) + (n >= 2 ? ' points' : ' point')
const picture = (svg) => `<span class="pack-card">${svg}</span>`
const live = (html, cls = '') => `<div data-live class="${cls}">${html}</div>`

/* The pages Cartes, Partie and Contrats: the game as it lies on the table, and what the drawer shows for
   each element. `ui` is what the workshop offers: field, button, open, render, undoable, toast, turns. */
export function packview(cfg, ui) {
  const { field, button } = ui
  const suits = () => items(cfg.suits),
    ranks = () => items(cfg.ranks)
  const family = (s) => (cfg.colors ? s : symbols[s] || s)
  const word = () => (cfg.colors ? 'couleur' : 'famille')

  /* Cards */
  const plain = (value, i = 0) => ({
    suit: i,
    symbol: suits()[i] || '',
    value,
    type: 'normal',
    actionId: cfg.actionCards.find((a) => a.face === value)?.id,
  })
  const special = (g, value) => ({
    suit: suits().length + cfg.extras.indexOf(g),
    symbol: g.symbol,
    value,
    type: g.type,
  })
  const action = (a, i = 0) =>
    a.face
      ? plain(a.face)
      : {
          suit: a.neutral ? 99 : i % Math.max(1, suits().length),
          symbol: '',
          value: a.name || '?',
          actionId: a.id,
          type: a.neutral ? 'wild' : 'action',
        }
  const show = (c) => picture(front(c, cfg))
  function cardOf(key) {
    for (const g of cfg.extras)
      if (key.startsWith(g.symbol) && items(g.ranks).includes(key.slice(g.symbol.length)))
        return special(g, key.slice(g.symbol.length))
    if (!ranks().includes(key))
      for (const [i, s] of suits().entries())
        if (key.startsWith(s) && ranks().includes(key.slice(s.length)))
          return plain(key.slice(s.length), i)
    const g = !ranks().includes(key) && cfg.extras.find((g) => items(g.ranks).includes(key))
    return g ? special(g, key) : plain(key)
  }
  const nameOf = (key) => {
    const c = cardOf(key)
    return key === c.value ? key : c.value + ' ' + family(c.symbol)
  }

  /* Controls */
  let current = null
  // Workshop selection and draft quantities never enter the saved game.
  const picked = new Set()
  let draftCopies
  function unpick(a) {
    picked.delete(a)
    if (!picked.size) draftCopies = null
  }
  const virtual = {
    batchCopies: {
      get: () => {
        if (draftCopies != null) return draftCopies
        const sizes = new Set([...picked].map((a) => a.copies))
        return sizes.size === 1 ? [...sizes][0] : ''
      },
      put: (v) => (draftCopies = v),
    },
    'price.points': {
      get: () => pack.priceOf(cfg, 'points', current.k).points,
      put: (v) => pack.setPrice(cfg, 'points', current.k, { points: v }),
    },
    'price.role': {
      get: () => pack.priceOf(cfg, 'points', current.k).role,
      put: (v) => pack.setPrice(cfg, 'points', current.k, { role: v }),
    },
    'trump.points': {
      get: () => trumpPoints(current.k),
      put: (v) => pack.setPrice(cfg, 'trumpPoints', current.k, { points: v, role: '' }),
    },
  }
  const trumpPoints = (key) => {
    const own = pack.priceOf(cfg, 'trumpPoints', key)
    return own.own ? own.points : pack.priceOf(cfg, 'points', key).points
  }
  const goal = (path) => (path.startsWith('goal.') ? +path.slice(5) : -1)
  function get(path) {
    if (virtual[path]) return virtual[path].get()
    if (goal(path) >= 0) return +items(cfg.goals)[goal(path)] || 0
    return path.split('.').reduce((o, k) => o?.[k], cfg) ?? 0
  }
  function put(path, value) {
    if (virtual[path]) return virtual[path].put(value)
    if (goal(path) >= 0) {
      const list = items(cfg.goals)
      list[goal(path)] = value
      return (cfg.goals = list.join(' '))
    }
    const keys = path.split('.'),
      key = keys.pop()
    keys.reduce((o, k) => o[k], cfg)[key] = value
  }
  const within = (el, v) => {
    const by = +el.step,
      whole = by < 1 ? Math.round(v / by) * by : Math.round(v)
    return Math.min(el.max === '' ? Infinity : +el.max, Math.max(+el.min, whole))
  }
  const stepper = (path, label, min, max, { by = 1, step = 1 } = {}) => {
    const v = get(path)
    const key = (way, sign, name, off) =>
      `<button type="button" class="key" data-cmd="step:${path}:${way * by}" aria-label="${name} : ${esc(label)}" ${off ? 'disabled' : ''}>${sign}</button>`
    return `<div class="stepper">${key(-1, '−', 'Moins', v <= min)}<input type="number" inputmode="decimal" name="${path}" data-field="${path}" data-step min="${min}"${max == null ? '' : ` max="${max}"`} step="${step}" value="${v}" aria-label="${esc(label)}">${key(1, '+', 'Plus', max != null && v >= max)}</div>`
  }
  const line = (label, path, min, max, options) =>
    `<div class="pack-field"><span>${label}</span>${stepper(path, label, min, max, options)}</div>`
  const keys = (...all) => `<div class="keys">${all.join('')}</div>`
  const key = (cmd, label, off = false) =>
    `<button type="button" class="key" data-cmd="${cmd}" ${off ? 'disabled' : ''}>${label}</button>`
  const plus = (cmd, label) => key(cmd, icon('plus') + label)
  const choice = (cmd, label, on, body, off = false, style = '') =>
    `<button type="button" data-cmd="${esc(cmd)}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${on}" ${style} ${off ? 'disabled' : ''}>${body}</button>`
  const pressed = (sel, type, k) =>
    `aria-pressed="${sel?.type === type && (k === undefined || sel.i === k || sel.k === k)}"`

  /* Cartes */
  const ruleOf = (a) =>
    cfg.rules.find(
      (r) => r.on === 'play' && r.when.some((t) => t.test === 'card' && t.value === a.id && !t.not),
    )
  const wording = (text) => (cfg.colors ? text.replace('famille', 'couleur') : text)
  const effectText = (a) => {
    const r = ruleOf(a)
    if (a.face && !ranks().includes(a.face)) return 'Valeur absente du paquet'
    if (!r?.then.length) return 'Aucun effet'
    return (
      r.then
        .map(
          (s) =>
            wording(actions[s.op === 'stackDraw' ? 'nextDraw' : s.op][0]) +
            (typeof s.value === 'number' ? ' : ' + s.value : ''),
        )
        .join(', puis ') + (r.off ? ' (désactivé)' : '')
    )
  }
  const spread = (cards) =>
    `<div class="pack-spread" aria-hidden="true">${cards.map(show).join('')}</div>`
  const row = (cmd, sel, sign, name, cards) =>
    `<div class="pack-line"><button type="button" class="pack-family" data-cmd="${cmd}" ${pressed(sel, cmd.split(':')[0], +cmd.split(':')[1])}>${sign}<span>${esc(name)}</span></button>${spread(cards)}</div>`
  const independent = () => cfg.actionCards.filter((a) => !a.face)
  function batchPlan() {
    const cards = [...picked]
    const batchCopies = get('batchCopies')
    const after = deckSize({
      ...cfg,
      actionCards: cfg.actionCards.map((a) => (picked.has(a) ? { ...a, copies: batchCopies } : a)),
    })
    const valid = validCopies(batchCopies) && Number.isSafeInteger(after)
    return {
      cards,
      batchCopies,
      after,
      valid,
      changed: valid && cards.some((a) => a.copies !== batchCopies),
    }
  }
  function quantities() {
    const available = independent()
    const note =
      available.length < cfg.actionCards.length
        ? '<p>Les actions liées à une valeur suivent le nombre d’exemplaires du paquet.</p>'
        : ''
    if (!available.length) return note
    const { cards, batchCopies, after, valid, changed } = batchPlan()
    const all = cards.length === available.length
    const label = cards.length
      ? count(cards.length, 'action sélectionnée', 'actions sélectionnées')
      : 'Quantités'
    const hint = !cards.length
      ? 'Coche les actions à modifier.'
      : batchCopies === ''
        ? 'Indique une quantité commune.'
        : !valid
          ? 'Choisis un entier positif compatible avec la taille du paquet.'
          : `Paquet : ${deckSize(cfg)}${changed ? ' → ' + after : ''} cartes`
    const per = cards.some((a) => !a.neutral)
    const single = cards.some((a) => a.neutral)
    const unit = per ? 'Par ' + word() + (single ? ' ou par action sans ' + word() : '') : 'Par action'
    return `<div class="pack-batch">
      <div class="batch-summary"><h4>${label}</h4><span role="status" data-live>${hint}</span></div>
      ${key('batch-all', all ? 'Tout désélectionner' : 'Tout sélectionner')}
      ${
        cards.length
          ? `<div class="pack-count"><span>${unit}</span>${stepper('batchCopies', 'Exemplaires de la sélection', 1)}</div>
      ${live(key('batch-apply', 'Appliquer', !changed), 'batch-submit')}`
          : ''
      }
    </div>${note}`
  }
  function deck(sel) {
    const label = cfg.colors ? 'Numéros' : 'Valeurs'
    const lines = [
      ...suits().map((s, i) =>
        row(
          'suit:' + i,
          sel,
          cfg.colors
            ? `<i style="--tint:${esc(paintAt(cfg, i))}"></i>`
            : `<em ${'♥♦'.includes(s) ? 'class="red"' : ''} aria-hidden="true">${esc(symbols[s] ? s : '')}</em>`,
          family(s),
          ranks().map((v) => plain(v, i)),
        ),
      ),
      ...cfg.extras.map((g, i) =>
        row(
          'extra:' + i,
          sel,
          `<em aria-hidden="true">${esc(g.symbol)}</em>`,
          kinds[g.type],
          items(g.ranks).map((v) => special(g, v)),
        ),
      ),
    ]
    const own = cfg.actionCards.map((a, i) => {
      const n = (a.face ? cfg.copies : a.copies) * (a.neutral ? 1 : suits().length)
      const name = esc(a.name || 'Sans nom')
      const tile = `<button type="button" class="pack-tile" data-cmd="card:${i}" ${pressed(sel, 'card', i)}>${show(action(a, i))}<b>${name} <span class="tile-quantity">× ${n}</span></b><span>${esc(effectText(a))}</span></button>`
      if (a.face) return tile
      return `<div class="pack-action">${tile}
        <label class="batch-pick" title="Sélectionner ${name}"><input type="checkbox" name="batch-${i}" data-batch="${i}" aria-label="Sélectionner ${name}" ${picked.has(a) ? 'checked' : ''}></label>
      </div>`
    })
    return (
      zone(
        'Le paquet',
        `<b class="pack-total" data-live>${count(deckSize(cfg), 'carte')}</b>`,
        `<h4>${label}, du plus faible au plus fort</h4>
        ${tokens('ranks', ranks(), label, { hint: cfg.colors ? 'Ex. 12' : 'Ex. As' })}
        <p>Tape une valeur puis Entrée. Glisse une case pour changer sa force.</p>
        ${live(lines.join(''), 'pack-lines')}
        <div class="pack-foot">${key('suit-add', icon('plus') + (cfg.colors ? 'Couleur' : 'Famille'), suits().length > 7)}${key('extra-add', icon('plus') + 'Atout, excuse ou joker', cfg.extras.length > 7)}
        <div class="pack-count"><span>Exemplaires de chaque carte</span>${stepper('copies', 'Exemplaires de chaque carte', 1)}</div>
        <div class="pack-count pack-kind"><span>Familles</span><div class="pack-seg">${choice('colours:0', 'Familles à symbole', !cfg.colors, 'Symboles')}${choice('colours:1', 'Familles de couleur', cfg.colors, 'Couleurs')}</div></div></div>`,
      ) +
      zone(
        'Cartes action',
        '',
        live(
          own.join('') +
            `<button type="button" class="pack-tile pack-new" data-cmd="card-add">${icon('plus')}<b>Carte action</b></button>`,
          'pack-tiles',
        ) + quantities(),
      )
    )
  }

  /* Partie */
  const fan = (list, height = 1) =>
    `<span class="pack-fan" aria-hidden="true">${list
      .map((svg, i) => {
        const t = i - (list.length - 1) / 2,
          turn = t * Math.min(5, 34 / list.length),
          low = t * t * Math.min(1.6, 60 / list.length / list.length) * height
        return `<span class="pack-card" style="--turn:${turn.toFixed(1)}deg;--low:${low.toFixed(1)}px">${svg}</span>`
      })
      .join('')}</span>`
  function sampleHand() {
    const all = [
      ...suits().flatMap((_, i) => ranks().map((v) => plain(v, i))),
      ...cfg.extras.flatMap((g) => items(g.ranks).map((v) => special(g, v))),
    ]
    const dealt = cfg.hand || Math.floor((deckSize(cfg) - cfg.reserve) / Math.max(cfg.min, 4)) || 1
    const n = Math.min(all.length, dealt, 16)
    return Array.from({ length: n }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / n)])
  }
  const cutting = () => cfg.interrupt && cfg.interrupt !== 'off'
  function passText() {
    if (cfg.phases.length && !cfg.phases.some((p) => p.normal) && !cutting()) return 'Selon les coups'
    if (!cfg.turns) return 'Tout le monde joue en même temps'
    return passes[cfg.pass] + (cutting() ? ' · Coupe hors tour' : '')
  }
  const fact = (sel, id, title, text) =>
    `<button type="button" class="rule" data-cmd="set:${id}" ${pressed(sel, 'set', id)}><b>${title}</b><span class="text">${esc(text)}</span></button>`
  function setup(sel) {
    const hand = sampleHand(),
      phases = cfg.phases.length
    const middle = front(plain(ranks()[Math.floor(ranks().length / 2)] || '?', 1 % suits().length), cfg)
    const pile = (first) => picture(first) + picture(first)
    const spot = (id, title, text, art, empty) =>
      `<button type="button" class="pack-spot ${empty ? 'pack-empty' : ''}" data-cmd="set:${id}" ${pressed(sel, 'set', id)}><span class="pack-art" aria-hidden="true">${empty ? '' : art}</span><b>${title}</b><span>${esc(text)}</span></button>`
    const coins = [48, 31, 14].map((y) => `<i class="pack-coin" style="top:${y}px"></i>`).join('')
    const table = `<div class="pack-rivals" aria-hidden="true">${[0, 1, 2]
      .map(() =>
        fan(
          hand.slice(0, 7).map(() => back),
          0.3,
        ),
      )
      .join('')}</div>
      <div class="pack-spots">
      ${spot('reserve', 'Réserve', cfg.reserve ? count(cfg.reserve, 'carte') + ' de côté' : 'Aucune', pile(back), !cfg.reserve)}
      ${spot('stock', 'Pioche', cfg.draw ? (cfg.recycle ? 'On pioche, la défausse revient' : 'On pioche') : phases ? 'Selon les coups' : 'On ne pioche pas', pile(back), !cfg.draw && !phases)}
      ${spot('pile', 'Défausse', (cfg.flip ? 'Une carte retournée' : 'Vide au départ') + (cfg.replace ? '' : ', les cartes s’accumulent'), cfg.replace ? picture(middle) : pile(middle), !cfg.flip)}
      ${spot('tokens', 'Jetons', cfg.tokens ? count(cfg.tokens, 'jeton') + ' chacun' : 'Aucun', coins, !cfg.tokens)}</div>
      <button type="button" class="pack-spot pack-hand" data-cmd="set:hand" ${pressed(sel, 'set', 'hand')}>${fan(hand.map((c) => front(c, cfg)))}<b>Main de chaque joueur</b><span>${cfg.hand ? count(cfg.hand, 'carte') : 'Tout le paquet est distribué'}</span></button>`
    const notes = [...cfg.notes]
    return (
      zone('Au début de la manche', '', live(table, 'pack-table')) +
      zone(
        'Pendant la manche',
        '',
        live(
          fact(sel, 'pass', 'Passer son tour', passText()) +
            fact(
              sel,
              'collect',
              'Ramasser les cartes jouées',
              cfg.collect ? 'Les joueurs le font eux-mêmes' : 'Les règles s’en chargent',
            ) +
            fact(sel, 'limit', 'Seuil commun', cfg.limit ? String(cfg.limit) : 'Aucun') +
            fact(
              sel,
              'exchange',
              'Échange entre deux manches',
              cfg.exchange ? count(cfg.exchange, 'carte') + ' selon le classement' : 'Aucun',
            ) +
            fact(
              sel,
              'reduce',
              'Grandes tables',
              cfg.reduceAt
                ? 'Moitié moins de cartes dès ' + count(cfg.reduceAt, 'joueur')
                : 'Même donne pour tous',
            ) +
            fact(
              sel,
              'notes',
              'Consignes aux joueurs',
              notes.length ? notes.slice(0, 52).join('') + (notes.length > 52 ? '…' : '') : 'Aucune',
            ),
          'pack-facts',
        ),
      )
    )
  }

  /* Contrats */
  const byFamily = () => cfg.auction.length > 0 && cfg.auction.every((a) => suits().includes(a.name))
  function contracts(sel) {
    const priced = pack.pricedKeys(cfg, 'points'),
      counted = priced.length || cfg.trumpRanks,
      bids = cfg.auction.length,
      other = pack.priceOf(cfg, 'points', '*')
    const counts =
      cfg.phases.length ||
      cfg.rules.some((r) => !r.off && r.then.some((a) => ['score', 'teams'].includes(a.op)))
    const tile = (type, k, p, own, role = '') =>
      `<button type="button" class="pack-tile ${own ? '' : 'pack-dim'}" data-cmd="${esc(type + ':' + k)}" ${pressed(sel, type, k)}>${show(cardOf(k))}<b>${points(p)}</b>${role ? `<span class="chip">${cardRoles[role]}</span>` : ''}</button>`
    const start = (cmd, title, text) =>
      `<button type="button" class="rule" data-cmd="${cmd}"><b>${title}</b><span class="text">${text}</span></button>`
    const allowed = pack.priceKeys(cfg)
    const exact = priced.filter((k) => k !== '*' && !ranks().includes(k) && allowed.includes(k))
    const out = []
    if (!counted || !bids)
      out.push(
        zone(
          counted || bids ? 'Ajouter' : 'Ce jeu se joue sans points ni enchères',
          '',
          `<div class="pack-facts">${counted ? '' : start('points-on', 'Compter des points', 'Chaque carte ramassée vaut des points.')}${bids ? '' : start('bid-add', 'Ajouter des enchères', 'Les joueurs annoncent un contrat avant de jouer.')}</div>`,
        ),
      )
    if (counted)
      out.push(
        zone(
          'Points par carte',
          button('price-add', icon('plus'), 'ghost', 'Donner des points à une carte précise'),
          `${counts ? '' : `<div class="pack-warn"><span>Aucune règle ne compte encore ces points.</span>${key('count-add', 'Compter en fin de manche')}</div>`}
          ${live(
            [...ranks(), ...exact]
              .map((k) => {
                const p = pack.priceOf(cfg, 'points', k)
                return tile('price', k, p.points, p.own, p.role)
              })
              .join(''),
            'pack-tiles',
          )}
          <div class="pack-foot"><button type="button" class="key" data-cmd="price:*" ${pressed(sel, 'price', '*')}><span data-live>Toutes les autres : ${points(other.points)}</span></button></div>`,
        ),
      )
    if (cfg.trumpRanks)
      out.push(
        zone(
          'Quand la famille est atout',
          button('trump-off', icon('close'), 'ghost', 'Retirer l’ordre à l’atout'),
          `<h4>Ordre, du plus faible au plus fort</h4>${tokens('trumpRanks', items(cfg.trumpRanks), 'Ordre à l’atout', { fixed: true })}
          <p>Glisse une case pour changer sa force.</p>${live(
            items(cfg.trumpRanks)
              .map((k) => tile('trump', k, trumpPoints(k), pack.priceOf(cfg, 'trumpPoints', k).own))
              .join(''),
            'pack-tiles',
          )}`,
        ),
      )
    if (bids) {
      out.push(
        zone(
          'Enchères',
          button('bid-add', icon('plus'), 'ghost', 'Ajouter un contrat'),
          `<p>Du plus faible au plus fort.</p>${live(
            cfg.auction
              .map(
                (a, i) =>
                  `<button type="button" class="pack-step" style="--rise:${i};--fall:${bids - 1 - i}" data-cmd="bid:${i}" ${pressed(sel, 'bid', i)}><b>${esc(symbols[a.name] ? a.name + ' ' + symbols[a.name] : a.name || 'Sans nom')}</b>${cfg.reserve ? `<span>Réserve : ${stocks[a.stock].toLowerCase()}</span>` : ''}<strong>× ${a.factor}</strong></button>`,
              )
              .join(''),
            'pack-ladder',
          )}`,
        ),
      )
      if (!cfg.trumpRanks) {
        const goals = items(cfg.goals)
        out.push(
          zone(
            'Réussir son contrat',
            goals.length
              ? button(
                  'goal-add',
                  icon('plus'),
                  'ghost',
                  'Ajouter un objectif avec une carte clé de plus',
                )
              : '',
            live(
              (goals.length
                ? goals
                    .map(
                      (g, i) =>
                        `<button type="button" class="rule" data-cmd="goal:${i}" ${pressed(sel, 'goal', i)}><b>${goalName(i)}</b><span class="text">${esc(g)} points à atteindre</span></button>`,
                    )
                    .join('')
                : start('goal-add', 'Fixer un objectif', 'Points à atteindre par le preneur')) +
                fact(sel, 'base', 'Prime de contrat', cfg.baseScore ? points(cfg.baseScore) : 'Aucune') +
                fact(
                  sel,
                  'partner',
                  'Appeler un partenaire',
                  cfg.partnerAt ? 'Dès ' + count(cfg.partnerAt, 'joueur') : 'Non',
                ) +
                fact(sel, 'trumps', 'Choisir l’atout aux enchères', 'Non'),
              'pack-facts',
            ),
          ),
        )
      }
    }
    return out.join('')
  }
  const goalName = (i) => (i ? 'Avec ' + count(i, 'carte clé', 'cartes clés') : 'Sans carte clé')

  /* The drawer */
  const signs = (taken, own) =>
    `<div class="pack-icons pack-signs">${Object.entries({
      ...symbols,
      '✦': 'Éclat',
      '✚': 'Croix',
      '☀': 'Soleil',
      '●': 'Rond',
      '▲': 'Triangle',
      '◆': 'Losange',
    })
      .map(([s, name]) => choice('sign:' + s, name, s === own, s, s !== own && taken.includes(s)))
      .join('')}</div>`
  const used = () => [...suits(), ...cfg.extras.map((g) => g.symbol)]
  function drawFields() {
    if (!cfg.draw) return '<small>Seuls les effets des règles peuvent faire piocher.</small>'
    if ((cfg.phases.length || !cfg.turns) && !cfg.drawPolicy)
      return '<small>Personnalise la pioche dans un jeu au tour par tour sans phases.</small>'
    const d = cfg.drawPolicy || { when: 'always', after: 'end', limit: 1 }
    const select = (
      key,
      label,
      choices,
    ) => `<label>${label}<select name="drawPolicy.${key}" data-draw-setting="${key}">
      ${Object.entries(choices)
        .map(([v, name]) => `<option value="${v}" ${d[key] === v ? 'selected' : ''}>${name}</option>`)
        .join('')}</select></label>`
    return `<section class="block">
      ${d.after === 'until' ? '<small>Seulement si aucune pose n’est possible.</small>' : select('when', 'Quand piocher ?', { always: 'Toujours à son tour', blocked: 'Si aucune pose n’est possible' })}
      ${select('after', 'Après la pioche', { end: 'Terminer le tour', last: 'Jouer la carte piochée uniquement', any: 'Jouer toute carte valide', until: 'Piocher jusqu’à pouvoir jouer' })}
      ${d.after === 'end' ? '' : `<label>Limite par tour<input type="number" min="0" max="300" name="drawPolicy.limit" data-draw-setting="limit" value="${esc(d.limit)}"></label><small>0 pour piocher sans limite. Les pénalités ne comptent pas.</small>`}
    </section>`
  }
  const settings = {
    hand: () => [
      'Main de chaque joueur',
      line('Cartes distribuées', 'hand', 0, 50) +
        '<p>À 0, tout le paquet est distribué, une fois la réserve mise de côté.</p>',
    ],
    stock: () => [
      'Pioche',
      field('draw', 'On peut piocher', 'toggle') +
        drawFields() +
        field('recycle', 'La défausse redevient la pioche quand elle est vide', 'toggle'),
    ],
    pile: () => [
      'Défausse',
      field('flip', 'Retourner une première carte', 'toggle') +
        field('replace', 'Une carte posée remplace la précédente', 'toggle') +
        field('showTrick', 'Montrer le dernier pli à tous', 'toggle') +
        field('showUsed', 'Montrer les 12 dernières cartes défaussées à tous', 'toggle'),
    ],
    reserve: () => [
      'Réserve',
      line('Cartes mises de côté', 'reserve', 0, 30) +
        '<p>Après une prise, le preneur peut revoir le chien et son écart. Sans prise, le chien reste caché.</p>' +
        field('showDog', 'Montrer le chien à tous après la prise', 'toggle') +
        field('showDiscard', 'Montrer aussi l’écart à tous', 'toggle'),
    ],
    tokens: () => [
      'Jetons',
      line('Jetons par joueur', 'tokens', 0, 9999, { by: 10 }) +
        '<p>Pour miser. Ils restent fictifs.</p>',
    ],
    pass: () => ['Passer son tour', ui.turns()],
    collect: () => [
      'Ramasser les cartes jouées',
      field('collect', 'Les joueurs ramassent eux-mêmes', 'toggle') +
        '<p>Pour jouer librement, sans règle qui désigne le gagnant.</p>',
    ],
    limit: () => [
      'Seuil commun',
      line('Valeur du seuil', 'limit', 0, 999) +
        '<p>Un nombre que les règles et les phases peuvent utiliser, comme 21 au Blackjack.</p>',
    ],
    exchange: () => [
      'Échange entre deux manches',
      line('Cartes échangées', 'exchange', 0, 5) +
        '<p>Avec 2, le premier et le dernier échangent deux cartes, puis le deuxième et l’avant-dernier une seule. À 0, pas d’échange.</p>',
    ],
    reduce: () => [
      'Grandes tables',
      line('Diviser la donne et la réserve par deux dès (joueurs)', 'reduceAt', 0, 8) +
        '<p>À 0, la donne ne change jamais.</p>',
    ],
    notes: () => [
      'Consignes aux joueurs',
      field('notes', 'Consignes', 'area', 900) +
        '<p>Ce texte s’affiche pendant la partie. Le jeu ne le vérifie pas.</p>',
    ],
    base: () => [
      'Prime de contrat',
      line('Points', 'baseScore', 0, 500, { by: 5 }) +
        '<p>Ajoutés à l’écart, avant le multiplicateur.</p>',
    ],
    partner: () => [
      'Appeler un partenaire',
      line('Dès (joueurs)', 'partnerAt', 0, 8) + '<p>À 0, le preneur joue toujours seul.</p>',
    ],
    trumps: () => [
      'Choisir l’atout aux enchères',
      `<p>Chaque contrat porte le nom d’une ${word()}. Celle du preneur devient l’atout, avec son ordre et ses points, comme à la Belote.</p><p>Ce mode se joue à quatre${byFamily() ? '' : ` et remplace les contrats actuels par un contrat par ${word()}`}.</p>${keys(key('trump-on', 'Activer'))}`,
    ],
  }
  const panels = {
    suit({ i }) {
      const s = suits()[i],
        n = suits().length
      const look = cfg.colors
        ? `<label>Nom<input name="suit-name" data-rename="suit" maxlength="16" value="${esc(s)}"></label>
          <div class="pack-field"><span>Teinte</span><div class="pack-tints">${palette.map((c, k) => choice('tint:' + c, 'Teinte ' + (k + 1), paintAt(cfg, i) === c, '', false, `style="--tint:${c}"`)).join('')}<label title="Autre teinte"><input type="color" name="palette.${i}" data-field="palette.${i}" value="${esc(paintAt(cfg, i))}" aria-label="Autre teinte"></label></div></div>`
        : `<div class="pack-field"><span>Symbole</span>${signs(used(), s)}</div><label>Autre symbole<input name="suit-name" data-rename="suit" maxlength="5" value="${esc(s)}"></label>`
      return [
        (cfg.colors ? 'Couleur ' : 'Famille ') + family(s),
        look,
        toolbar({
          order: {
            at: i + 1,
            total: n,
            less: 'suit-up',
            more: 'suit-down',
            names: ['Monter', 'Descendre'],
          },
          drop: { cmd: 'suit-drop', name: 'Retirer', off: n < 2 },
        }),
      ]
    },
    extra({ i }) {
      const g = cfg.extras[i],
        p = 'extras.' + i + '.'
      return [
        kinds[g.type],
        `${field(p + 'type', 'Rôle', kinds)}<p>${kindHelp[g.type]}</p>
        <div class="pack-field"><span>Valeurs, de la plus faible à la plus forte</span>${tokens(p + 'ranks', items(g.ranks), 'Valeurs')}</div>
        ${line('Exemplaires', p + 'copies', 1)}
        <div class="pack-field"><span>Symbole</span>${signs(used(), g.symbol)}</div>
        <label>Autre symbole<input name="extra-sign" data-rename="extra" maxlength="4" value="${esc(g.symbol)}"></label>`,
        toolbar({ drop: { cmd: 'extra-drop', name: 'Retirer' } }),
      ]
    },
    card({ i }) {
      const a = cfg.actionCards[i],
        p = 'actionCards.' + i + '.',
        r = ruleOf(a),
        k = cfg.rules.indexOf(r),
        first = r?.then[0]
      const free = ranks().filter((v) => v === a.face || !cfg.actionCards.some((b) => b.face === v))
      const support = (v, name) =>
        `<option value="${esc(v)}" ${v === (a.face || '') ? 'selected' : ''}>${esc(name)}</option>`
      const supports =
        support('', 'Nouvelle carte') +
        (a.face && !free.includes(a.face) ? support(a.face, a.face + ' (absente du paquet)') : '') +
        free.map((v) => support(v, `Tous les ${v} du paquet`)).join('')
      const effect = () => {
        const offer = Object.fromEntries(
          [
            ...new Set([
              ...effects.filter((op) => actionAllowed('play', op)),
              first.op === 'stackDraw' ? 'nextDraw' : first.op,
            ]),
          ].map((op) => [op, wording(actions[op][0])]),
        )
        const at = 'rules.' + k + '.then.0.'
        const fields =
          field(at + 'op', 'Quand on la pose', offer) +
          (first.op !== 'peek' && typeof first.value === 'number'
            ? line('Quantité', at + 'value', 1, 99)
            : '')
        return `${ui.effectRow(first, at, fields)}${r.then.length > 1 ? `<p>Et ${count(r.then.length - 1, 'autre effet', 'autres effets')}, à modifier dans Règles.</p>` : ''}${cfg.phases.length ? '<p>Avec des phases, un coup doit faire poser la carte.</p>' : ''}${keys(key('linked:' + k, 'Voir la règle'))}`
      }
      return [
        a.name || 'Carte action',
        `${live(show(action(a, i)) + `<span>${esc(effectText(a))}</span>`, 'pack-big')}
        <label>Nom<input name="${p}name" data-rename="card" maxlength="24" value="${esc(a.name)}"></label>
        ${cfg.colors && !a.face ? '' : `<label>Carte utilisée<select name="${p}face" data-face>${supports}</select></label>`}
        ${first ? effect() : keys(plus('effect-add', 'Ajouter un effet'))}
        ${a.face ? '' : line(a.neutral ? 'Exemplaires' : 'Exemplaires par ' + word(), p + 'copies', 1) + field(p + 'neutral', 'Joker, sans ' + word(), 'toggle')}
        <div class="pack-field"><span>Pictogramme</span><div class="pack-icons">${choice('icon:', 'Automatique', !a.icon, 'Auto')}${Object.entries(
          emblems,
        )
          .map(([id, name]) => choice('icon:' + id, name, a.icon === id, glyph(id)))
          .join('')}</div></div>`,
        toolbar({ drop: 'card-drop' }),
      ]
    },
    set: ({ k }) => settings[k](),
    price({ k }) {
      const p = pack.priceOf(cfg, 'points', k),
        all = k === '*'
      return [
        all ? 'Toutes les autres cartes' : 'Carte ' + nameOf(k),
        `${all ? '' : live(show(cardOf(k)) + `<span>${points(p.points)}</span>`, 'pack-big')}
        ${line('Points', 'price.points', 0, 999, { step: 0.5 })}
        <label>Rôle<select name="price.role" data-role>${Object.entries(cardRoles)
          .map(([v, name]) => `<option value="${v}" ${v === p.role ? 'selected' : ''}>${name}</option>`)
          .join('')}</select></label><p>${roleHelp[p.role]}</p>
        ${p.own ? keys(key('price-drop', all ? 'Ne plus compter les autres' : 'Compter comme les autres')) : ''}`,
      ]
    },
    trump: ({ k }) => [
      'Carte ' + k + ' à l’atout',
      line('Points à l’atout', 'trump.points', 0, 999, { step: 0.5 }),
    ],
    pick({ f = 0 }) {
      const groups = [...suits().map((symbol) => ({ symbol, ranks: cfg.ranks })), ...cfg.extras],
        g = groups[f] || groups[0]
      const known = pack.pricedKeys(cfg, 'points')
      const free = items(g.ranks)
        .map((v) => g.symbol + v)
        .filter((key) => !known.includes(key))
      return [
        'Carte précise',
        `<p>Choisis la carte qui a sa propre valeur.</p><label>${cfg.colors ? 'Couleur' : 'Famille'}<select name="pick" data-pick>${groups
          .map(
            (x, j) =>
              `<option value="${j}" ${x === g ? 'selected' : ''}>${esc(j < suits().length ? family(x.symbol) : x.symbol + ' ' + kinds[x.type])}</option>`,
          )
          .join('')}</select></label>
        <div class="pack-tiles">${free.map((key) => `<button type="button" class="pack-tile" data-cmd="${esc('take:' + key)}" aria-label="${esc(nameOf(key))}">${show(cardOf(key))}</button>`).join('') || '<p>Toutes ces cartes ont déjà leur valeur.</p>'}</div>`,
      ]
    },
    bid({ i }) {
      const p = 'auction.' + i + '.'
      return [
        cfg.auction[i].name || 'Contrat',
        `${cfg.trumpRanks ? field(p + 'name', cfg.colors ? 'Couleur' : 'Famille', Object.fromEntries(suits().map((x) => [x, family(x)]))) : field(p + 'name', 'Nom', 'text', 24)}${line('Multiplie le score par', p + 'factor', 1, 50)}${cfg.trumpRanks ? '' : field(p + 'stock', 'Que devient la réserve', stocks)}`,
        toolbar({
          order: {
            at: i + 1,
            total: cfg.auction.length,
            less: 'bid-up',
            more: 'bid-down',
            names: ['Plus faible', 'Plus fort'],
            across: true,
          },
          drop: { cmd: 'bid-drop', name: 'Retirer' },
        }),
      ]
    },
    goal({ i }) {
      const last = i === items(cfg.goals).length - 1
      return [
        goalName(i),
        `${line('Points à atteindre', 'goal.' + i, 0, 9999)}<p>${last ? 'Sert aussi quand le preneur a plus de cartes clés.' : 'Le nombre de cartes clés du preneur choisit l’objectif.'}</p>`,
        last && toolbar({ drop: { cmd: 'goal-drop', name: 'Retirer' } }),
      ]
    },
  }
  function panel(sel) {
    current = sel
    return panels[sel.type](sel)
  }

  /* Changes */
  const swap = (list, i, j) => ([list[i], list[j]] = [list[j], list[i]])
  const insert = (list, i, x) => list.splice(Math.min(i, list.length), 0, x)
  const openAt = (type, i) => ui.open({ type, i, from: type + ':' + i })
  const paused = () => cfg.rules.filter((r) => r.detached)
  function drop(path, i) {
    const v = items(get(path))[i],
      before = new Set(paused()),
      undo = pack.dropValue(cfg, path, i)
    if (!undo) return ui.toast('Garde au moins une valeur.')
    syncLinks(cfg)
    const hit = paused().filter((r) => !before.has(r))
    const note = !hit.length
      ? ''
      : hit.length === 1
        ? ` Règle désactivée : « ${hit[0].name} ».`
        : ` ${hit.length} règles désactivées.`
    ui.undoable(v + ' retiré.' + note, undo, true)
    ui.render(`[name="add:${path}"]`)
  }
  const lists = {
    add(path, text) {
      const refused = pack.addValues(cfg, path, text)
      if (refused) ui.toast(refused)
    },
    drop,
    move(path, from, to) {
      pack.moveValue(cfg, path, from, to)
      const last = items(get(path)).length - 1
      ui.render(`[data-key="token:${path}:${Math.max(0, Math.min(last, to))}"]`)
    },
    redraw: ui.render,
  }
  const bid = (name) => ({ name, factor: 1, stock: 'keep' })
  const rename = {
    suit: {
      get: () => suits()[current.i],
      put: (v) => pack.renameSuit(cfg, current.i, cfg.colors ? v : [...v].slice(0, 5).join('')),
    },
    extra: {
      get: () => cfg.extras[current.i].symbol,
      put: (v) => pack.renameExtra(cfg, current.i, [...v.trim()].slice(0, 1).join('')),
    },
    card: {
      get: () => cfg.actionCards[current.i].name,
      put: (v) => {
        const a = cfg.actionCards[current.i],
          r = ruleOf(a)
        if (r?.name === a.name && v.trim()) r.name = v.trim()
        a.name = v.trim()
      },
    },
  }
  const commands = {
    'batch-all'() {
      const cards = independent()
      if (cards.every((a) => picked.has(a))) {
        picked.clear()
        draftCopies = null
      } else for (const a of cards) picked.add(a)
      ui.render()
    },
    'batch-apply'() {
      const { cards, batchCopies, changed } = batchPlan()
      if (!changed) return
      const previous = cards.map((a) => [a, a.copies])
      for (const a of cards) a.copies = batchCopies
      draftCopies = null
      ui.undoable(
        'Quantités modifiées.',
        () => {
          for (const [a, copies] of previous) a.copies = copies
        },
        true,
      )
      ui.render('[name="batchCopies"]')
    },
    step(path, by) {
      const el = ui.find(`[name="${path}"]`)
      put(path, within(el, Number(get(path)) + Number(by)))
      ui.render([`[data-cmd="step:${path}:${by}"]`, `[name="${path}"]`])
    },
    value: (path, i) => drop(path, +i),
    'suit-add'() {
      const name = suits().length < 8 && pack.freeSuit(cfg)
      if (!name) return ui.toast('Huit familles au plus.')
      cfg.suits += ' ' + name
      openAt('suit', suits().length - 1)
    },
    'suit-up': () => shift(-1),
    'suit-down': () => shift(1),
    'suit-drop'() {
      const name = family(suits()[current.i])
      ui.undoable(name + ' retiré du paquet.', pack.dropSuit(cfg, current.i))
      ui.render('[data-cmd="suit-add"]')
    },
    colours(on) {
      if (cfg.colors === !!+on) return
      const names = suits()
      pack.playByColour(cfg, !!+on)
      ui.undoable(
        cfg.colors ? 'Le paquet se joue par couleur.' : 'Le paquet se joue avec des symboles.',
        () => {
          cfg.colors = !+on
          names.forEach((name, i) => pack.renameSuit(cfg, i, name))
        },
      )
      ui.render()
    },
    tint(c) {
      cfg.palette[current.i] = c
      ui.render()
    },
    sign(s) {
      rename[current.type].put(s)
      ui.render()
    },
    'extra-add'() {
      if (cfg.extras.length > 7) return ui.toast('Huit familles spéciales au plus.')
      cfg.extras.push({ symbol: pack.freeSign(cfg), ranks: '1 2 3', type: 'trump', copies: 1 })
      openAt('extra', cfg.extras.length - 1)
    },
    'extra-drop'() {
      const { i } = current,
        [g] = cfg.extras.splice(i, 1)
      ui.undoable(kinds[g.type] + ' : famille retirée.', () => insert(cfg.extras, i, g))
      ui.render('[data-cmd="extra-add"]')
    },
    'card-add'() {
      if (cfg.actionCards.length > 31) return ui.toast('Maximum 32 cartes action.')
      if (cfg.rules.length > 31) return ui.toast('Maximum 32 règles.')
      const id =
        'a-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (x) => x.toString(16)).join('-')
      const name = pack.freeName([...cfg.actionCards.map((a) => a.name), ...ranks()], 'Nouvelle')
      cfg.actionCards.push({ id, name, icon: '', copies: 1, neutral: false })
      cfg.rules.push(effectOf(id, name))
      const i = cfg.actionCards.length - 1
      ui.open({ type: 'card', i, from: 'card:' + i }, `[name="actionCards.${i}.name"]`)
    },
    'effect-add'() {
      const a = cfg.actionCards[current.i],
        r = ruleOf(a)
      if (r) r.then.push({ op: 'nextDraw', value: 2 })
      else if (cfg.rules.length > 31) return ui.toast('Maximum 32 règles.')
      else cfg.rules.push(effectOf(a.id, a.name))
      ui.render('[name$="then.0.op"]')
    },
    'card-drop'() {
      const { i } = current,
        [a] = cfg.actionCards.splice(i, 1),
        own = cfg.rules
          .map((r, at) => ({ r, at }))
          .filter(
            ({ r }) => r.when.length === 1 && r.when[0].test === 'card' && r.when[0].value === a.id,
          )
      unpick(a)
      for (const { r } of own) cfg.rules.splice(cfg.rules.indexOf(r), 1)
      ui.undoable(
        own.length ? `« ${a.name} » et sa règle sont supprimées.` : `« ${a.name} » est supprimée.`,
        () => {
          insert(cfg.actionCards, i, a)
          for (const { r, at } of own) insert(cfg.rules, at, r)
        },
      )
      ui.render('[data-cmd="card-add"]')
    },
    icon(id) {
      cfg.actionCards[current.i].icon = id
      ui.render()
    },
    'points-on'() {
      pack.setPrice(cfg, 'points', '*', { points: 1 })
      ui.open({ type: 'price', k: '*', from: 'price:*' })
    },
    'price-add': () => ui.open({ type: 'pick', from: 'price-add' }),
    'price-drop'() {
      const { k } = current
      ui.undoable('Valeur retirée du barème.', pack.dropPrice(cfg, 'points', k))
      ui.render([`.map [data-cmd="${CSS.escape('price:' + k)}"]`, '[data-cmd="price-add"]'])
    },
    'count-add'() {
      if (cfg.rules.length > 31) return ui.toast('Maximum 32 règles.')
      cfg.rules.push({
        name: 'Compter les points',
        on: 'play',
        when: [{ test: 'empty' }],
        then: [{ op: 'score' }],
        off: false,
        any: false,
      })
      ui.render('[data-cmd="price-add"]')
      ui.toast('Règle ajoutée : compter quand toutes les mains sont vides.')
    },
    'bid-add'() {
      if (cfg.auction.length > 7) return ui.toast('Huit contrats au plus.')
      const names = cfg.auction.map((a) => a.name)
      const name = cfg.trumpRanks
        ? suits().find((s) => !names.includes(s))
        : pack.freeName(names, 'Contrat')
      if (!name) return ui.toast(`Chaque ${word()} a déjà son contrat.`)
      cfg.auction.push(bid(name))
      openAt('bid', cfg.auction.length - 1)
    },
    'bid-up': () => rank(-1),
    'bid-down': () => rank(1),
    'bid-drop'() {
      const { i } = current,
        [a] = cfg.auction.splice(i, 1)
      ui.undoable(`« ${a.name} » retiré.`, () => insert(cfg.auction, i, a))
      ui.render('[data-cmd="bid-add"]')
    },
    'goal-add'() {
      const list = items(cfg.goals)
      if (list.length > 11) return ui.toast('Douze objectifs au plus.')
      cfg.goals = [...list, list.at(-1) ?? 50].join(' ')
      openAt('goal', list.length)
    },
    'goal-drop'() {
      const list = items(cfg.goals),
        old = list.pop()
      cfg.goals = list.join(' ')
      ui.undoable('Objectif retiré.', () => (cfg.goals = [...items(cfg.goals), old].join(' ')))
      ui.render('[data-cmd="goal-add"]')
    },
    'trump-on'() {
      const { auction, min, max } = cfg
      if (!byFamily()) cfg.auction = suits().map(bid)
      Object.assign(cfg, { min: 4, max: 4, trumpRanks: cfg.ranks })
      ui.undoable('L’atout se choisit aux enchères, à quatre joueurs.', () =>
        Object.assign(cfg, { auction, min, max, trumpRanks: '' }),
      )
      ui.render('[data-cmd="trump-off"]')
    },
    'trump-off'() {
      const { trumpRanks, trumpPoints } = cfg
      Object.assign(cfg, { trumpRanks: '', trumpPoints: '' })
      ui.undoable('Ordre à l’atout retiré.', () => Object.assign(cfg, { trumpRanks, trumpPoints }))
      ui.render()
    },
  }
  const effectOf = (id, name) => ({
    name,
    on: 'play',
    when: [{ test: 'card', value: id }],
    then: [{ op: 'nextDraw', value: 2 }],
    off: false,
    any: false,
  })
  function shift(way) {
    pack.moveSuit(cfg, current.i, current.i + way)
    moved('suit', way)
  }
  function rank(way) {
    swap(cfg.auction, current.i, current.i + way)
    moved('bid', way)
  }
  function moved(type, way) {
    current.i += way
    current.from = type + ':' + current.i
    ui.render((way < 0 ? ['up', 'down'] : ['down', 'up']).map((d) => `[data-cmd="${type}-${d}"]`))
  }
  return {
    pages: { deck, setup, contracts },
    owns: (sel) => Object.hasOwn(panels, sel?.type || ''),
    panel,
    lists,
    // Says whether the command belongs here.
    click(text) {
      const cut = text.indexOf(':'),
        cmd = cut < 0 ? text : text.slice(0, cut),
        rest = cut < 0 ? '' : text.slice(cut + 1)
      if (['suit', 'extra', 'card', 'bid', 'goal'].includes(cmd)) openAt(cmd, +rest)
      else if (['set', 'price', 'trump'].includes(cmd)) ui.open({ type: cmd, k: rest, from: text })
      else if (cmd === 'take') {
        pack.setPrice(cfg, 'points', rest, {})
        ui.open({ type: 'price', k: rest, from: 'price:' + rest })
      } else if (Object.hasOwn(commands, cmd)) {
        const [a, b] = cmd === 'step' || cmd === 'value' ? rest.split(':') : [rest]
        commands[cmd](a, b)
      } else return false
      return true
    },
    // What typing or choosing changes: `live` keeps the fields in place, `draw` shows other fields.
    input(el) {
      if ('batch' in el.dataset) {
        const a = cfg.actionCards[+el.dataset.batch]
        if (el.checked && !a.face) picked.add(a)
        else unpick(a)
        return 'draw'
      }
      if (el.name === 'batchCopies') {
        draftCopies = el.value === '' ? '' : el.valueAsNumber
        el.previousElementSibling.disabled = draftCopies <= 1
        return 'live'
      }
      if (el.dataset.new) return 'bar'
      if (el.dataset.rename) {
        rename[el.dataset.rename].put(el.value)
        return 'live'
      }
      if ('step' in el.dataset) {
        if (el.value === '' || Number.isNaN(el.valueAsNumber)) return 'none'
        const v = within(el, el.valueAsNumber)
        put(el.name, v)
        const [less, , more] = el.parentNode.children
        less.disabled = v <= +el.min
        more.disabled = el.max !== '' && v >= +el.max
        return 'live'
      }
      if ('role' in el.dataset) {
        put('price.role', el.value)
        return 'draw'
      }
      if ('pick' in el.dataset) {
        current.f = +el.value
        return 'draw'
      }
      if ('face' in el.dataset) {
        const a = cfg.actionCards[current.i]
        if (el.value) {
          unpick(a)
          Object.assign(a, { face: el.value, neutral: false })
        } else delete a.face
        return 'draw'
      }
      return ''
    },
    // Leaving a field shows what the game kept.
    change(el) {
      if ('step' in el.dataset) el.value = get(el.name)
      else if (el.dataset.rename) {
        const kept = rename[el.dataset.rename].get()
        if (
          el.value.trim() &&
          el.value.trim().replace(/\s+/g, '-') !== kept &&
          el.dataset.rename !== 'card'
        )
          ui.toast('Ce nom est déjà pris.')
        el.value = kept
      }
    },
  }
}
