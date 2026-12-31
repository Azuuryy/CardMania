import { format, formats, available, possible, minimum, required, modeName } from './teams.js'
import { syncLinks, moveRule } from './arrange.js'
import { palette, paintAt, universal } from './policy.js'
import { emblems, glyph } from './desk.js'
import { workshop } from './workshop.js'
import { icon } from './art.js'
import {
  actionAllowed,
  testAllowed,
  parsePoints,
  items,
  events,
  tests,
  actions,
  types,
  roles,
  allRanks,
  allSuits,
  deckSize,
  reserveSize,
  validate,
  canBot,
} from './rules.js'
import { sentence, orderOf, zoneOf, zones, cardOf } from './rulemap.js'
import { mapHtml, drawLinks, freeZones, sampleCard } from './mapview.js'
import { esc } from './html.js'
import { face } from './scene/faces.js'

const options = (dict, selected) =>
  Object.entries(dict)
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${String(selected) === v ? 'selected' : ''}>${esc(Array.isArray(label) ? label[0] : label)}</option>`,
    )
    .join('')
const button = (cmd, label, cls = 'soft', title = '') =>
  `<button type="button" class="${cls}" data-cmd="${cmd}" ${title ? `title="${title}" aria-label="${title}"` : ''}>${label}</button>`
const step = (type, index, kind = 'remove') =>
  button(kind + ':' + type + ':' + index, icon('close'), 'tool', 'Supprimer')
const blankAction = () => ({ op: 'nextDraw', value: 2 })
const blankRule = (cfg, zone = 'play') => ({
  name: 'Nouvelle règle',
  on: zone === 'end' ? 'play' : zone,
  when:
    {
      guard: [{ test: 'count', value: 1 }],
      play: [{ test: 'value', value: items(cfg.ranks)[0] || '' }],
      end: [{ test: 'left', value: 0 }],
    }[zone] || [],
  then: { guard: [], play: [blankAction()], end: [{ op: 'win' }] }[zone] || [{ op: 'points', value: 1 }],
  off: false,
  any: false,
})
const choices = (values) => Object.fromEntries(values.map((v) => [v, v]))
// Links follow the size of the map: one observer for the whole page, moved to the studio in use.
const watch = new ResizeObserver(([entry]) => drawLinks(entry.target))
/* `host` is what the page offers: play, save, exit, exportGame, copyGame, importGame, forget, toast, and trial
   when the game can be tried alone. `id` is the game in Mes jeux, if any. `base` is the last saved state and
   `prices` the points as they were typed, when coming back to a draft. */
export function studio(modal, initial, { id, base, prices: typed, model, ...host }) {
  const { toast } = host
  const complete = (source) => ({
    teamFormat: format(source),
    shareHands: false,
    phases: [],
    opening: [],
    limit: 0,
    trumpRanks: '',
    trumpPoints: '',
    actionCards: [],
    ...structuredClone(source),
    palette: palette.map((h, i) => source.palette?.[i] || h),
  })
  const cfg = complete(initial)
  const linked = () => cfg.actionCards.filter((a) => !a.face || allRanks(cfg).includes(a.face))
  const output = () => {
    const result = structuredClone(cfg)
    const modes = Object.keys(available(cfg))
    if (modes.length && !modes.includes(cfg.teamFormat)) result.teamFormat = modes[0]
    if (!modes.some((m) => m !== 'solo')) result.shareHands = false
    // Shared hands need the team formats to be named when solo is proposed first.
    else if (result.shareHands && result.teamFormat === 'solo') result.teamFormats ??= modes
    const allowed = priceOptions()
    result.points = items(result.points)
      .filter((term) => Object.hasOwn(allowed, term.split('=')[0]))
      .join(' ')
    return result
  }
  const readPrices = () =>
    [...parsePoints(cfg.points)].map(([key, v]) => ({
      key,
      points: v.points,
      role: v.key ? '*' : v.protected ? '!' : '',
    }))
  const prices = typed ? structuredClone(typed) : readPrices()
  const updatePrices = () => {
    cfg.points = prices.map((p) => p.key + '=' + p.points + p.role).join(' ')
  }
  const priceOptions = () =>
    Object.fromEntries([
      ['*', 'Par défaut'],
      ...allRanks(cfg).map((v) => [v, 'Valeur ' + v]),
      ...[...items(cfg.suits).map((symbol) => ({ symbol, ranks: cfg.ranks })), ...cfg.extras].flatMap(
        (g) => items(g.ranks).map((value) => [g.symbol + value, g.symbol + ' ' + value]),
      ),
    ])
  let tab = 'rules',
    sel = null,
    more = false
  const rule = () => (sel?.type === 'rule' ? cfg.rules[sel.i] : null)
  const draft = {
    name: '',
    face: '',
    effect: 'nextDraw',
    amount: 2,
    icon: '',
    copies: 1,
    neutral: false,
  }
  const lookup = (path) => {
    const parts = path.split('.'),
      key = parts.pop()
    const obj = parts.reduce(
      (o, k) => o[k],
      parts[0] === 'draft' ? { draft } : parts[0] === 'prices' ? { prices } : cfg,
    )
    return [obj, key]
  }
  const val = (path) => {
    const [obj, k] = lookup(path)
    return obj[k]
  }
  const field = (path, name, kind = 'text', limit = 100, attrs = '') => {
    const v = path.endsWith('.scope')
        ? val(path) || 'ordered'
        : path.endsWith('.icon')
          ? val(path) || ''
          : path.endsWith('.if')
            ? val(path) || 'always'
            : val(path),
      a = `data-field="${path}" name="${path}" aria-label="${esc(name || (path === 'title' ? 'Nom du jeu' : { test: 'Condition', op: 'Action', value: 'Valeur', any: 'Combinaison des conditions' }[path.split('.').at(-1)] || path))}" ${attrs}`
    if (kind === 'toggle')
      return `<label class="toggle"><input type="checkbox" ${a} ${v ? 'checked' : ''}>${name}</label>`
    let input
    if (typeof kind === 'object')
      input = `<select ${a}>${Object.hasOwn(kind, String(v)) ? '' : '<option selected disabled value="">Choisir…</option>'}${options(kind, v)}</select>`
    else if (kind === 'area') input = `<textarea rows="3" maxlength="${limit}" ${a}>${esc(v)}</textarea>`
    else
      input = `<input type="${kind}" value="${esc(v ?? '')}" ${a} ${kind === 'number' ? 'min="0" max="' + limit + '"' : 'maxlength="' + limit + '"'}>`
    return name ? `<label>${name}${input}</label>` : input
  }
  const num = (path, name, max) => field(path, name, 'number', max)
  const phaseOptions = () => Object.fromEntries(cfg.phases.map((p) => [p.id, p.name]))
  const pair = (...els) => '<div class="grid-fields">' + els.join('') + '</div>'
  const toggle = (k, n) => field(k, n, 'toggle')
  function deckSample() {
    const ranks = items(cfg.ranks),
      suits = items(cfg.suits)
    const examples = [0, 1, 2].map((j) => {
      const suit = [1, 0, 2][j] % Math.max(1, suits.length)
      const value = ranks[[0, ranks.length - 2, Math.floor(ranks.length / 2)][j]] || ranks[0] || '?'
      return face({ suit, symbol: suits[suit] || '?', value }, cfg)
    })
    return `<div class="demo-cards">${examples.join('')}</div><strong>${deckSize(cfg)} cartes dans le paquet</strong>`
  }
  function problem() {
    if (cfg.teamFormats && !possible(cfg).some((m) => cfg.teamFormats.includes(m)))
      return 'Autorise au moins un format de jeu possible avec ce nombre de joueurs.'
    try {
      validate(output())
      {
        const n = minimum(output())
        const available = deckSize(cfg) - reserveSize(cfg, n) - Number(cfg.flip)
        if (available < n * (cfg.hand || 1)) return 'Paquet trop petit pour ' + n + ' joueurs.'
      }
    } catch (e) {
      return e.message
    }
    return ''
  }
  function parts(r, group) {
    const isIf = group === 'when',
      key = isIf ? 'test' : 'op'
    const dict = Object.fromEntries(
      Object.entries(isIf ? tests : actions).filter(
        ([id]) =>
          (isIf ? testAllowed : actionAllowed)(r.on, id) &&
          (isIf ||
            cfg.phases.length ||
            !['go', 'advance'].includes(id) ||
            r.then.some((a) => a.op === id)),
      ),
    )
    if (cfg.colors)
      for (const [key, [name, type]] of Object.entries(dict))
        dict[key] = [name.replace('famille', 'couleur').replace('Famille', 'Couleur'), type]
    return r[group]
      .map((part, i) => {
        const path = 'rules.' + sel.i + '.' + group + '.' + i + '.',
          kind = dict[part[key]][1]
        const param =
          kind === 'card'
            ? Object.fromEntries(linked().map((a) => [a.id, a.name]))
            : kind === 'phase'
              ? phaseOptions()
              : kind === 'rank'
                ? choices(allRanks(cfg))
                : kind === 'suit'
                  ? choices(allSuits(cfg))
                  : null
        return `<div class="part">${isIf ? button('not:' + i, part.not ? 'Sauf' : 'Si', 'polarity ' + (part.not ? 'negative' : ''), 'Inverser la condition') : ''}
    ${field(path + key, '', dict)}
    ${param ? field(path + 'value', '', param) : kind ? num(path + 'value', '', kind === 'amount' ? 99 : 9999) : ''}
    ${step(group, i)}</div>`
      })
      .join('')
  }
  function ruleEditor(r) {
    const path = 'rules.' + sel.i + '.',
      guard = r.on === 'guard',
      n = orderOf(cfg.rules, sel.i),
      last = cfg.rules.filter((x) => !universal(x)).length
    const shift = (cmd, name, blocked) =>
      `<button type="button" class="key" data-cmd="${cmd}" ${blocked ? 'disabled' : ''}>${name}</button>`
    return `${r.detached ? '<p class="alert">Une carte liée a été retirée. Restaure-la ou choisis une autre cible pour réactiver cette règle.</p>' : ''}
  ${field(path + 'on', 'Quand', events)}
  <section class="logic"><div class="row"><h3>${guard ? 'Autoriser si' : 'Si'}</h3>${r.when.length > 1 ? field(path + 'any', '', { false: 'Toutes les conditions', true: 'Au moins une condition' }) : ''}</div>
  ${parts(r, 'when') || '<p>À chaque fois.</p>'}
  ${button('more:when', icon('plus') + 'Condition', 'add')}</section>
  ${guard ? '<p>Toutes les limites actives doivent être respectées pour poser.</p>' : `<section class="logic then"><h3>Alors</h3>${parts(r, 'then')}${button('more:then', icon('plus') + 'Action', 'add')}</section>`}
  <details ${more ? 'open' : ''}><summary>Plus d’options</summary><div class="options">
  ${field(path + 'name', 'Nom de la règle', 'text', 56)}
  ${guard ? '' : field(path + 'scope', 'Ordre d’exécution', { ordered: 'Dans l’ordre, puis continuer', first: 'Prioritaire : arrêter après cette règle', global: 'Universelle : hors de l’ordre' })}
  ${cfg.phases.length || r.phase ? field(path + 'phase', 'Pendant', { '': 'Toutes les phases', ...phaseOptions() }) : ''}
  ${r.on === 'play' && !r.when.some((v) => v.test === 'card') ? field(path + 'icon', 'Pictogramme de la carte', { '': 'Automatique', ...emblems }) : ''}
  ${toggle(path + 'off', 'Désactiver cette règle')}</div></details>
  <div class="keys">${n ? shift('up', 'Avancer', n === 1) + shift('down', 'Reculer', n === last) : ''}${button('clone', 'Dupliquer', 'key')}${button('delete', 'Supprimer', 'key')}</div>`
  }
  const teamOptions = () => {
    const open = possible(cfg),
      modes = available(cfg),
      chosen = cfg.teamFormats || open
    const seats = (m) => required({ teamFormat: m })
    return `<fieldset><legend>Formats autorisés</legend>${['solo', ...formats]
      .map((m) => {
        const fits = open.includes(m)
        const why = fits ? '' : m === 'solo' ? ' (ce jeu exige des équipes)' : ` (${seats(m)} joueurs)`
        return `<label class="toggle"><input type="checkbox" name="format-${m}" data-format="${m}" ${fits && chosen.includes(m) ? 'checked' : ''} ${fits ? '' : 'disabled'}>${modeName(m)}${why}</label>`
      })
      .join('')}</fieldset>
    ${Object.keys(modes).length > 1 ? `<label>Format proposé d’abord<select name="teamFormat" data-field="teamFormat">${options(modes, output().teamFormat)}</select></label><p>L’hôte peut choisir un autre format autorisé dans le salon.</p>` : ''}
    ${Object.keys(modes).some((m) => m !== 'solo') ? toggle('shareHands', 'Voir les cartes de ses coéquipiers') + '<p>Les mains jouées à l’aveugle restent cachées. Les scores d’une équipe s’additionnent.</p>' : ''}`
  }
  const tableEditor = () => `${field('title', 'Nom du jeu', 'text', 40)}
    ${pair(num('min', 'Joueurs min.', 8), num('max', 'Joueurs max.', 8))}
    <div class="formats">${teamOptions()}</div>
    ${toggle('turns', 'Jouer chacun son tour')}`
  const heading = () =>
    ({
      table: () => 'Autour de la table',
      rule: () => rule().name,
      starter: () => 'Phases de jeu',
      opening: () => 'Préparation',
      phase: () => cfg.phases[sel.i].name,
      move: () => cfg.phases[sel.i].moves[sel.j].name,
    })[sel.type]() || 'Sans nom'
  function drawer() {
    const r = rule()
    const picture = r && cardOf(r) && sampleCard(cardOf(r), cfg)
    const body = { table: tableEditor, rule: () => ruleEditor(r), ...flow.editors }[sel.type](sel)
    return `<button type="button" class="scrim" data-cmd="close" tabindex="-1" aria-label="Fermer l’éditeur"></button>
    <aside class="drawer" aria-label="Modifier"><header>${picture ? `<span class="picture">${picture}</span>` : ''}<h2 tabindex="-1">${esc(heading())}</h2>${button('close', icon('close'), 'ghost', 'Fermer')}</header>${body}</aside>`
  }
  function actionRule(id) {
    const effect = { op: draft.effect }
    if (actions[draft.effect][1] === 'amount') effect.value = draft.amount
    return {
      ...blankRule(cfg),
      name: draft.name.trim() + ' · ' + actions[draft.effect][0],
      when: [{ test: 'card', value: id }],
      then: [effect],
    }
  }
  function newCard(id) {
    return {
      id,
      name: draft.name.trim() || 'Action',
      icon: draft.icon,
      ...(draft.face
        ? { face: draft.face, copies: 1 }
        : { copies: draft.copies, neutral: draft.neutral }),
    }
  }
  function actionSample() {
    const a = newCard('sample'),
      r = actionRule(a.id)
    const temp = { ...cfg, actionCards: [a], rules: [r] }
    const sample = {
      value: a.face || a.name,
      actionId: a.id,
      symbol: a.neutral ? '' : items(cfg.suits)[0] || '?',
      suit: 0,
      type: a.neutral ? 'wild' : 'action',
    }
    const count = (a.neutral ? 1 : items(cfg.suits).length) * (a.copies || 0)
    return `<div class="action-sample">${face(sample, temp)}<div><strong>${esc(a.name)}</strong><p>${a.face ? 'Effet sur les ' + esc(a.face) + ' du paquet' : count + ' exemplaire' + (count === 1 ? '' : 's') + ' · ' + (a.neutral ? 'Joker sans couleur' : cfg.colors ? 'Toutes les couleurs' : 'Toutes les familles')}</p><small>${esc(sentence(r, temp).then)}</small></div></div>`
  }
  function action() {
    const ops = Object.fromEntries(
      ['nextDraw', 'selfDraw', 'skip', 'reverse', 'again', 'choose', 'points', 'tokens', 'clear'].map(
        (k) => [k, actions[k]],
      ),
    )
    return `<div class="sheet maker"><div class="row"><h3>Créer une carte action</h3>${button('tab:deck', icon('back') + 'Cartes')}</div>
      <div class="sample-wrap">${actionSample()}</div>
      ${pair(field('draft.name', 'Nom de l’action', 'text', 24, 'placeholder="Ex. Tempête"'), field('draft.effect', 'Après une pose', ops), actions[draft.effect][1] ? num('draft.amount', 'Quantité', 99) : '')}
      ${
        cfg.colors
          ? ''
          : field('draft.face', 'Support de l’action', {
              '': 'Nouvelle carte',
              ...Object.fromEntries(
                items(cfg.ranks)
                  .filter((rank) => !cfg.actionCards.some((a) => a.face === rank))
                  .map((rank) => [rank, 'Carte existante · ' + rank]),
              ),
            })
      }
      ${draft.face ? '' : pair(num('draft.copies', draft.neutral ? 'Exemplaires' : cfg.colors ? 'Exemplaires par couleur' : 'Exemplaires par famille', 6), toggle('draft.neutral', 'Joker sans couleur'))}
      <div><strong>Pictogramme</strong><div class="symbols">${Object.entries({ '': 'Auto', ...emblems })
        .map(
          ([k, name]) =>
            `<button type="button" class="soft" data-cmd="symbol:${k}" title="${name}" aria-label="${name}" aria-pressed="${draft.icon === k}">${k ? glyph(k) : 'Auto'}</button>`,
        )
        .join('')}</div></div>
      <small>La règle s’ajoute à la carte des règles, où tu pourras la compléter. Avec des phases, un coup doit déclencher une pose.</small>
      ${button('make', icon('plus') + 'Ajouter au jeu', 'primary')}</div>`
  }
  function swatches() {
    return cfg.colors
      ? items(cfg.suits)
          .slice(0, 8)
          .map(
            (s, i) =>
              `<label class="pigment"><input type="color" name="palette.${i}" data-field="palette.${i}" value="${paintAt(cfg, i)}">${esc(s)}</label>`,
          )
          .join('')
      : ''
  }
  function actionShelf() {
    return cfg.actionCards
      .map((a, i) => {
        const ruleIndex = cfg.rules.findIndex((r) =>
          r.when.some((t) => t.test === 'card' && t.value === a.id),
        )
        const key = 'actionCards.' + i + '.'
        return `<div class="action-entry"><div class="row"><strong>${esc(a.name)}${a.face ? ' · ' + esc(a.face) + (allRanks(cfg).includes(a.face) ? '' : ' (absente)') : ''}</strong>
       <div class="actions">${ruleIndex >= 0 ? button('linked:' + ruleIndex, 'Voir la règle') : ''}${step('actionCards', i)}</div></div>
       ${pair(field(key + 'name', 'Nom', 'text', 24), field(key + 'icon', 'Icône', { '': 'Automatique', ...emblems }), a.face ? '' : num(key + 'copies', a.neutral ? 'Exemplaires' : cfg.colors ? 'Par couleur' : 'Par famille', 6))}
       ${a.face ? '' : toggle(key + 'neutral', 'Joker sans couleur')}</div>`
      })
      .join('')
  }
  function deck() {
    return `<div class="sheet"><div class="deck-sample">${deckSample()}</div><div class="row"><h3>Paquet de base</h3>${button('tab:action', glyph('zap') + 'Carte action')}</div>${field('ranks', cfg.colors ? 'Numéros ordinaires' : 'Valeurs, de la plus faible à la plus forte', 'text', 250)}
  <small>Sépare les éléments par des espaces. Retirer une valeur désactive les règles qui en dépendent.</small>
  ${pair(field('suits', cfg.colors ? 'Noms des couleurs' : 'Familles ou symboles', 'text', 100), num('copies', 'Exemplaires', 6))}
  ${toggle('colors', 'Jouer par couleur')}
  ${cfg.colors ? `<div class="row"><h3>Palette</h3>${button('resetPalette', 'Réinitialiser')}</div><div class="swatches">${swatches()}</div>` : ''}
  <div class="row"><h3>Cartes action</h3>${button('tab:action', glyph('zap') + 'Créer')}</div>
  ${actionShelf()}
  <div class="row"><h3>Familles spéciales</h3>${button('more:extras', icon('plus') + 'Ajouter')}</div>
  ${cfg.extras
    .map(
      (
        g,
        i,
      ) => `<div class="box">${pair(field('extras.' + i + '.symbol', 'Symbole', 'text', 10), field('extras.' + i + '.type', 'Rôle', types), num('extras.' + i + '.copies', 'Copies', 6))}
    <div class="row">${field('extras.' + i + '.ranks', 'Valeurs', 'text', 250)}${step('extras', i)}</div></div>`,
    )
    .join('')}
  <small>Un atout bat les familles ordinaires. L’excuse dispense de fournir. Un joker peut déclencher une règle de ton choix.</small></div>`
  }
  function setup() {
    return `<div class="sheet"><h3>Seuil commun</h3>
    ${num('limit', 'Valeur du seuil', 999)}
    <small>Une quantité liée au seuil change avec cette valeur. Les phases peuvent aussi la comparer au score, au total de la main ou au nombre de plis.</small>
    <h3>Distribution</h3>
   ${pair(num('hand', 'Cartes par joueur', 50), num('tokens', 'Jetons par joueur', 9999))}
   <small>Avec 0 carte par joueur, tout le paquet est distribué après mise en réserve.</small>
   ${pair(num('reserve', 'Cartes en réserve', 30), num('reduceAt', 'Diviser par deux dès (joueurs)', 8))}
   ${num('exchange', 'Échanges selon le classement précédent', 5)}
   <small>0 désactive l’option. Avec 2, le premier et le dernier échangent deux cartes, le deuxième et l’avant-dernier une.</small>
   <h3>Déroulement</h3>${field('pass', 'Passer son tour', { none: 'Interdit', turn: 'Pour un tour', round: 'Jusqu’à la relance' })}
   ${toggle('flip', 'Retourner une première carte')}${toggle('replace', 'Remplacer la pile à chaque pose')}${toggle('draw', 'Autoriser la pioche')}${toggle('recycle', 'Recycler la défausse')}${toggle('collect', 'Laisser les joueurs ramasser les plis')}
   ${field('notes', 'Consignes pour les joueurs', 'area', 900)}<small>Ce texte est informatif. Les règles et les phases gèrent le jeu.</small></div>`
  }
  function contracts() {
    return `<div class="sheet"><div class="row"><h3>Enchères</h3>${button('more:auction', icon('plus') + 'Contrat')}</div>
  <small>Ajoute des contrats dans l’ordre croissant pour ouvrir les enchères avant la première pose.</small>
  ${cfg.auction.map((a, i) => `<div class="box">${pair(field('auction.' + i + '.name', 'Contrat', 'text', 24), num('auction.' + i + '.factor', 'Multiplicateur', 50))}<div class="row">${field('auction.' + i + '.stock', 'Réserve', roles)}${step('auction', i)}</div></div>`).join('')}
  ${num('partnerAt', 'Appeler un partenaire dès (joueurs, 0 désactive)', 8)}
  ${field('trumpRanks', 'Ordre à l’atout (contrats par famille, 4 joueurs)', 'text', 250)}
  ${field('trumpPoints', 'Points spécifiques à l’atout', 'text', 500)}
  <div class="row"><h3>Points par carte</h3>${button('price', icon('plus') + 'Valeur')}</div>
  <small>Une carte précise a priorité sur une valeur générale. Les cartes clés modifient le seuil du contrat et sont protégées de l’écart.</small>
  ${prices
    .map(
      (p, i) => `<div class="price">${field('prices.' + i + '.key', 'Carte', priceOptions())}
  ${field('prices.' + i + '.points', 'Points', 'number', 999, 'step="0.5"')}
  ${field('prices.' + i + '.role', 'Rôle', { '': 'Ordinaire', '!': 'Protégée', '*': 'Clé' })}
  ${button('erase:' + i, icon('close'), 'tool', 'Retirer du barème')}</div>`,
    )
    .join('')}
  ${pair(field('goals', 'Seuils pour 0, 1, 2… clés', 'text', 120), num('baseScore', 'Prime de contrat', 500))}
  <small>Ajoute l’action « Décompter les scores » pour terminer la manche avec ce barème.</small></div>`
  }
  let notice = null
  // Undo puts the element back without touching what changed since.
  function removed(list, i, text) {
    const { opening } = cfg
    const [item] = list.splice(i, 1)
    sel = null
    notice = [
      text,
      () => {
        list.splice(Math.min(i, list.length), 0, item)
        if (list === cfg.phases && !cfg.opening.length) cfg.opening = opening
        sel = null
        render()
      },
    ]
  }
  const flow = workshop(cfg, field, { toast, removed })
  const $ = (s) => modal.querySelector(s)
  const state = () => JSON.stringify(output())
  syncLinks(cfg)
  base ??= state()
  const untouched = JSON.stringify(initial) === JSON.stringify(model)
  const dirty = () => state() !== base
  const status = () =>
    id
      ? dirty()
        ? 'Modifié, pas encore enregistré'
        : 'Dans Mes jeux'
      : untouched && !dirty()
        ? 'Modèle CardMania'
        : 'Ta version, pas encore enregistrée'
  function bar() {
    const wrong = problem() ? 'disabled' : ''
    const key = (cmd, symbol, label, cls = '', off = '') =>
      `<button type="button" class="key ${cls}" data-cmd="${cmd}" aria-label="${label}" title="${label}" ${off}>${icon(symbol)}<span>${label}</span></button>`
    return `${button('exit', icon('back'), 'ghost', 'Fermer l’atelier')}
    <div class="game-name"><h2 id="modal-title">${button('table', esc(cfg.title || 'Sans nom'), '', '')}</h2><small>${status()}</small></div>
    <div class="keys">${host.trial ? key('test', 'users', 'Tester', 'trial', wrong) : ''}${key('play', 'play', 'Jouer avec', '', wrong)}${key('save', 'save', 'Enregistrer', 'main', wrong || (id && !dirty() ? 'disabled' : ''))}
    <button type="button" class="ghost dots" data-cmd="menu" aria-haspopup="true" aria-label="Exporter, importer et autres actions" title="Autres actions">•••</button></div>`
  }
  function diagnose() {
    const el = $('.diagnostic'),
      issue = problem(),
      paused = cfg.rules.filter((r) => r.detached).length
    const text =
      issue ||
      (paused
        ? paused + (paused === 1 ? ' règle désactivée' : ' règles désactivées') + ' · carte retirée'
        : '')
    el.classList.toggle('warn', !!text)
    if (el.textContent !== text) el.textContent = text
  }
  const tabs = () => ({
    rules: cfg.phases.length ? 'Phases et règles' : 'Règles',
    deck: 'Cartes',
    setup: 'Partie',
    contracts: 'Contrats',
  })
  // Rebuilds everything. Only for a click or a choice in a list: typing goes through refresh().
  function render(focus) {
    syncLinks(cfg)
    const active = modal.contains(document.activeElement) ? document.activeElement : null
    focus ??= active?.name
      ? `[name="${active.name}"]`
      : active?.dataset.cmd
        ? `[data-cmd="${active.dataset.cmd}"]`
        : null
    more = $('.drawer details')?.open ?? more
    const places = ['.map', '.workspace', '.drawer', '.tabs'].map((s) => [
      s,
      $(s)?.scrollTop,
      $(s)?.scrollLeft,
    ])
    const shown = tab === 'action' ? 'deck' : tab
    const message = $('#toast')
    modal.className = 'studio'
    modal.innerHTML = `<form class="editor" novalidate><div class="studio-bar">${bar()}</div>
  <p class="diagnostic" role="status"></p>
  <div class="tabs">${Object.entries(tabs())
    .map(
      ([key, title]) =>
        `<button type="button" data-cmd="tab:${key}" ${key === shown ? 'class="active" aria-current="true"' : ''}>${title}</button>`,
    )
    .join('')}</div>
  <div class="editor-body">${
    tab === 'rules'
      ? `<div class="map">${mapHtml(cfg, sel)}</div>${sel ? drawer() : ''}`
      : `<div class="workspace">${{ deck, action, setup, contracts }[tab]()}</div>`
  }</div></form>`
    for (const [s, top, left] of places)
      if ($(s)) Object.assign($(s), { scrollTop: top || 0, scrollLeft: left || 0 })
    if (message) modal.append(message)
    diagnose()
    watch.disconnect()
    if ($('.map')) {
      drawLinks($('.map'))
      watch.observe($('.map'))
    }
    const form = $('form')
    form.onsubmit = (e) => e.preventDefault()
    form.oninput = input
    form.onclick = click
    if (focus) {
      const target = $(focus)
      const next = target && !target.disabled ? target : $('.drawer h2') || $('.tabs .active')
      next.focus({ preventScroll: true })
    }
    if (notice) toast(...notice)
    notice = null
  }
  // Typing never rebuilds the field in use, nor the button about to be clicked.
  function refresh() {
    syncLinks(cfg)
    $('.studio-bar').innerHTML = bar()
    diagnose()
    if ($('.map')) {
      $('.map').innerHTML = mapHtml(cfg, sel)
      drawLinks($('.map'))
    }
    if ($('.drawer')) $('.drawer h2').textContent = heading()
    if ($('.deck-sample')) $('.deck-sample').innerHTML = deckSample()
  }
  function open(next, focus = '.drawer h2') {
    flow.cancel()
    sel = next
    render(focus)
    $('.drawer').scrollTop = 0
    $('.map [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    $(focus)?.select?.()
  }
  function close() {
    const back = {
      rule: 'pick:' + sel.i,
      phase: 'phase:' + sel.i,
      move: 'move:' + sel.i + ':' + sel.j,
    }[sel.type]
    flow.cancel()
    const target = `.map [data-cmd="${back || sel.type}"]`
    sel = null
    render(target)
  }
  function openMenu(from, list) {
    const menu = document.createElement('div')
    menu.className = 'more-menu'
    menu.from = from.dataset.cmd
    menu.innerHTML = list
      .filter(Boolean)
      .map(([cmd, symbol, label]) => button(cmd, icon(symbol) + esc(label), ''))
      .join('')
    const form = $('form')
    form.append(menu)
    const a = from.getBoundingClientRect(),
      b = form.getBoundingClientRect()
    const top = a.bottom - b.top + 8
    menu.style.left = Math.max(8, Math.min(a.left - b.left, b.width - menu.offsetWidth - 8)) + 'px'
    menu.style.top =
      (top + menu.offsetHeight > b.height - 8
        ? Math.max(8, a.top - b.top - menu.offsetHeight - 8)
        : top) + 'px'
    menu.querySelector('button').focus()
  }
  function input(e) {
    const el = e.target,
      path = el.dataset.field
    if (el.classList.contains('find-op')) return flow.filter(el)
    if (el.dataset.format) {
      const chosen = new Set(cfg.teamFormats || possible({ ...cfg, min: 1, max: 8 }))
      chosen[el.checked ? 'add' : 'delete'](el.dataset.format)
      cfg.teamFormats = ['solo', ...formats].filter((m) => chosen.has(m))
      return render()
    }
    if (!path) return
    const [obj, k] = lookup(path)
    obj[k] =
      el.type === 'checkbox'
        ? el.checked
        : el.type === 'number'
          ? el.valueAsNumber
          : k === 'any'
            ? el.value === 'true'
            : el.value
    if (path.startsWith('draft.')) {
      if (['effect', 'neutral', 'face'].includes(k)) render()
      else $('.sample-wrap').innerHTML = actionSample()
      return
    }
    if (k === 'suits' && $('.swatches')) $('.swatches').innerHTML = swatches()
    if (path.startsWith('prices.')) updatePrices()
    if (k === 'on') {
      if (el.value === 'guard') {
        obj.then = []
        delete obj.scope
        if (!obj.when.length) obj.when.push({ test: 'same' })
      } else if (!obj.then.length) obj.then = [blankAction()]
      for (const c of obj.when)
        if (!testAllowed(obj.on, c.test)) {
          c.test = 'left'
          c.value = 0
        }
      for (const a of obj.then)
        if (!actionAllowed(obj.on, a.op)) {
          a.op = 'points'
          a.value = 1
        }
    }
    if (k === 'test' || k === 'op') {
      delete obj.value
      const type = (k === 'op' ? actions : tests)[obj[k]][1]
      if (type)
        obj.value =
          type === 'card'
            ? linked()[0]?.id || ''
            : type === 'phase'
              ? cfg.phases[0]?.id
              : type === 'rank'
                ? allRanks(cfg)[0]
                : type === 'suit'
                  ? allSuits(cfg)[0]
                  : 1
    }
    if (k === 'colors') draft.face = ''
    if (k === 'off') delete obj.detached
    if (el.type === 'checkbox' || el.tagName === 'SELECT') return render()
    if (['min', 'max'].includes(k)) $('.formats').innerHTML = teamOptions()
    refresh()
  }
  function replace(next, points) {
    for (const k of Object.keys(cfg)) delete cfg[k]
    Object.assign(cfg, next)
    prices.splice(0, prices.length, ...(points || readPrices()))
    sel = null
    render('[data-cmd=menu]')
  }
  function ready() {
    const issue = draft.name.trim()
      ? 'Ajoute la carte « ' + draft.name.trim() + ' » au jeu, ou efface son nom.'
      : problem()
    if (issue) toast(issue)
    return !issue
  }
  // Everything needed to come back to this draft.
  const pause = () => ({ cfg: { ...cfg }, prices, id, base })
  const leave = () => {
    host.remember(pause())
    host.exit(dirty() ? pause() : null)
  }
  modal.onkeydown = (e) => {
    if (e.key === 'Escape') back(e)
  }
  // The back gesture of a phone arrives here without any key.
  modal.oncancel = (e) => {
    if (e.target === modal) back(e)
  }
  function back(e) {
    e.preventDefault()
    const menu = $('.more-menu')
    if (menu) {
      menu.remove()
      $(`[data-cmd="${menu.from}"]`)?.focus()
    } else if (flow.choosing()) {
      flow.cancel()
      render('.drawer .add-op')
    } else if (sel) close()
    else leave()
  }
  function click(e) {
    const el = e.target.closest('[data-cmd]'),
      menu = $('.more-menu')
    if (menu && (!el || !menu.contains(el))) menu.remove()
    if (!el || (menu && menu.from === el.dataset.cmd)) return
    menu?.remove()
    const [cmd, arg, index2] = el.dataset.cmd.split(':'),
      r = rule()
    if (cmd === 'flow') {
      const next = flow.click(arg, index2, sel, modal)
      const edit = '.drawer label input'
      if (!next) {
        sel = null
        render('.map button')
      } else if (next !== sel)
        open(
          next,
          ['phase', 'more', 'copy', 'duplicate'].includes(arg) ? edit : `[data-cmd="flow:${arg}"]`,
        )
      else render(arg === 'use' ? '.add-op' : flow.choosing() ? '.find-op' : undefined)
      if (flow.choosing()) $('.palette').scrollIntoView({ block: 'nearest' })
      return
    }
    switch (cmd) {
      case 'exit':
        return leave()
      case 'close':
        return close()
      case 'table':
        tab = 'rules'
        return open({ type: 'table' })
      case 'opening':
      case 'starter':
        return open({ type: cmd })
      case 'phase':
        return open({ type: 'phase', i: +arg })
      case 'move':
        return open({ type: 'move', i: +arg, j: +index2 })
      case 'pick':
        return open({ type: 'rule', i: +arg })
      case 'linked':
        tab = 'rules'
        return open({ type: 'rule', i: +arg })
      case 'moments':
        return openMenu(
          el,
          freeZones(cfg).map((id) => ['add:' + id, 'plus', zones[id]]),
        )
      case 'add':
        if (cfg.rules.length >= 32) return toast('Maximum 32 règles.')
        cfg.rules.push(blankRule(cfg, arg))
        return open({ type: 'rule', i: cfg.rules.length - 1 })
      case 'menu':
        return openMenu(el, [
          host.trial && ['test', 'users', 'Tester avec des robots'],
          ['export', 'arrow', 'Exporter un fichier'],
          ['text', 'copy', 'Copier le jeu en texte'],
          ['import', 'enter', 'Importer un jeu'],
          model && ['model', 'redo', 'Revenir au modèle ' + model.title],
          id && ['forget', 'close', 'Supprimer de Mes jeux'],
        ])
      case 'play':
        return ready() && host.play(output(), { id, base })
      case 'test':
        if (!ready()) return
        if (!canBot(cfg) && cfg.min > 1)
          return toast('Ce format se joue entre amis. Crée un salon pour le tester à plusieurs.')
        return host.trial(output(), pause())
      case 'save': {
        if (!ready()) return
        const kept = host.save(output(), id)
        if (!kept) return
        id = kept.id
        cfg.title = kept.cfg.title
        base = state()
        host.remember(pause())
        render('[data-cmd=menu]')
        return toast('Enregistré dans Mes jeux.')
      }
      case 'export':
        return ready() && host.exportGame(output())
      case 'text':
        return ready() && host.copyGame(output())
      case 'import':
        return host.importGame(pause())
      case 'model': {
        const before = { ...cfg },
          points = [...prices]
        replace({ ...complete(model), title: cfg.title })
        return toast('Règles du modèle rétablies.', () => replace(before, points))
      }
      case 'forget': {
        const restored = (old) => {
          id = old
          host.remember(pause())
          render()
        }
        if (!host.forget(id, restored)) return
        id = undefined
        host.remember(pause())
        return render('[data-cmd=menu]')
      }
      case 'symbol':
        draft.icon = arg
        modal
          .querySelectorAll('.symbols button')
          .forEach((b) => b.setAttribute('aria-pressed', String(b === el)))
        $('.sample-wrap').innerHTML = actionSample()
        return
      case 'resetPalette':
        cfg.palette = [...palette]
        break
      case 'make': {
        if (!draft.name.trim()) return toast('Donne un nom à cette action.')
        const id =
          'a-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (x) => x.toString(16)).join('-')
        cfg.actionCards.push(newCard(id))
        cfg.rules.push(actionRule(id))
        const issue = problem()
        if (issue) {
          cfg.rules.pop()
          cfg.actionCards.pop()
          return toast(issue)
        }
        draft.name = ''
        draft.face = ''
        tab = 'rules'
        return open({ type: 'rule', i: cfg.rules.length - 1 })
      }
      case 'price': {
        const k = ['*', ...Object.keys(priceOptions())].find((v) => !prices.some((p) => p.key === v))
        if (!k) return toast('Toutes les cartes ont un barème.')
        prices.push({ key: k, points: 1, role: '' })
        updatePrices()
        break
      }
      case 'erase':
        prices.splice(+arg, 1)
        updatePrices()
        break
      case 'tab':
        flow.cancel()
        tab = arg
        sel = null
        render()
        if ($('.workspace')) $('.workspace').scrollTop = 0
        return
      case 'delete':
        removed(cfg.rules, sel.i, 'Règle supprimée.')
        return render('.map button')
      case 'clone':
        if (cfg.rules.length >= 32) return toast('Maximum 32 règles.')
        cfg.rules.splice(sel.i + 1, 0, {
          ...structuredClone(r),
          name: r.name.slice(0, 48) + ' (copie)',
        })
        return open({ type: 'rule', i: sel.i + 1 })
      case 'not':
        r.when[+arg].not = !r.when[+arg].not
        break
      case 'up':
      case 'down': {
        const slots = cfg.rules.map((r, i) => (universal(r) ? -1 : i)).filter((i) => i >= 0)
        sel.i = moveRule(cfg.rules, sel.i, slots[slots.indexOf(sel.i) + (cmd === 'up' ? -1 : 1)])
        break
      }
      case 'remove':
        if (arg === 'actionCards') removed(cfg.actionCards, +index2, 'Carte action supprimée.')
        else (cfg[arg] || r[arg]).splice(+index2, 1)
        break
      case 'more': {
        const entries = {
          when: { test: testAllowed(r?.on, 'count') ? 'count' : 'left', value: 1 },
          then: blankAction(),
          extras: { symbol: '✧', ranks: 'J', type: 'wild', copies: 1 },
          auction: { name: 'Contrat', factor: 1, stock: 'take' },
        }
        const list = cfg[arg] || r[arg]
        if (list.length >= 8) return toast('Maximum huit éléments.')
        list.push(entries[arg])
        break
      }
    }
    render()
    if (cmd === 'price')
      [...modal.querySelectorAll('.price')].at(-1)?.scrollIntoView({ block: 'nearest' })
  }
  render()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
