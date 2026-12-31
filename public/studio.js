import { format, available, minimum, required } from './teams.js'
import { syncLinks, bindDrag, moveRule } from './arrange.js'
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
import { summary } from './table.js'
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
const blankRule = (cfg) => ({
  name: 'Nouvelle règle',
  on: 'play',
  when: [{ test: 'value', value: items(cfg.ranks)[0] || '' }],
  then: [blankAction(cfg)],
  off: false,
  any: false,
})
const labels = {
  rules: 'Règles',
  phases: 'Phases',
  deck: 'Cartes',
  action: 'Carte action',
  setup: 'Partie',
  contracts: 'Contrats',
}
const modes = { blocks: 'Blocs', list: 'Liste', flow: 'Flux' }
const choices = (values) => Object.fromEntries(values.map((v) => [v, v]))
export function studio(modal, initial, { label, commit, test, toast }) {
  const cfg = {
    teamFormat: format(initial),
    shareHands: false,
    phases: [],
    opening: [],
    limit: 0,
    trumpRanks: '',
    trumpPoints: '',
    actionCards: [],
    ...structuredClone(initial),
  }
  cfg.palette = palette.map((h, i) => cfg.palette?.[i] || h)
  const linked = () => cfg.actionCards.filter((a) => !a.face || allRanks(cfg).includes(a.face))
  const output = () => {
    const result = structuredClone(cfg)
    const allowed = priceOptions()
    result.points = items(result.points)
      .filter((term) => Object.hasOwn(allowed, term.split('=')[0]))
      .join(' ')
    return result
  }
  const prices = [...parsePoints(cfg.points)].map(([key, v]) => ({
    key,
    points: v.points,
    role: v.key ? '*' : v.protected ? '!' : '',
  }))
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
  let tab = cfg.phases.length ? 'phases' : 'rules',
    active = Math.max(
      0,
      cfg.rules.findIndex(
        (r) => r.on === 'play' && r.when.some((v) => ['value', 'card'].includes(v.test)),
      ),
    ),
    layout = localStorage.getItem('layout') || 'list'
  if (!Object.hasOwn(modes, layout)) layout = 'blocks'
  const rule = () => cfg.rules[active]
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
  function preview() {
    const size = deckSize(cfg),
      ranks = items(cfg.ranks),
      suits = items(cfg.suits)
    const examples = [0, 1, 2]
      .map((j) => {
        const suit = [1, 0, 2][j] % Math.max(1, suits.length)
        return face(
          {
            suit,
            symbol: suits[suit] || '?',
            value: ranks[[0, ranks.length - 2, Math.floor(ranks.length / 2)][j]] || ranks[0] || '?',
          },
          cfg,
        )
      })
      .join('')
    const issue = problem()
    const paused = cfg.rules.filter((r) => r.detached).length
    return `<div class="illustration"><div class="demo-cards">${examples}</div></div>
     <div class="facts"><span>${icon('cards')}${size} cartes</span><span>${icon('users')}${required(cfg) || cfg.min + '–' + cfg.max} joueurs</span></div>
     <div class="diagnostic ${issue || paused ? 'warn' : ''}" role="status">${icon(issue || paused ? 'help' : 'check')}<div>${esc(issue || (paused ? paused + (paused === 1 ? ' règle désactivée' : ' règles désactivées') + ' · carte retirée' : 'Configuration valide'))}</div></div>
     ${test ? button('test', icon('play') + 'Tester la partie', 'outline test') : ''}`
  }
  function problem() {
    try {
      validate(output())
      {
        const n = minimum(cfg)
        const available = deckSize(cfg) - reserveSize(cfg, n) - Number(cfg.flip)
        if (available < n * (cfg.hand || 1)) return 'Paquet trop petit pour ' + n + ' joueurs.'
      }
    } catch (e) {
      return e.message
    }
    return ''
  }
  function row(r, i) {
    const mark = universal(r) ? '∞' : cfg.rules.slice(0, i + 1).filter((t) => !universal(t)).length
    return `<article data-rule="${i}" class="rule-row ${i === active ? 'open' : ''} ${r.off ? 'off' : ''}">
    <div class="rule-line">
     ${universal(r) ? '' : `<button class="grip" type="button" aria-label="Déplacer ${esc(r.name)}" title="Glisser ou utiliser les flèches" data-index="${i}">⠿</button>`}
     <button type="button" data-cmd="pick:${i}" aria-expanded="${active === i}" class="rule-head">
      <span class="rule-dot ${r.on}">${mark}</span><span><b>${esc(r.name || 'Sans titre')}</b><small>${r.detached ? 'Carte retirée · désactivée' : (r.scope === 'first' ? 'Prioritaire · ' : '') + summary(r, cfg)}</small></span>${icon('down')}</button>
    </div>
      ${layout !== 'list' && active === i ? detail(r) : ''}</article>`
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
        const path = 'rules.' + active + '.' + group + '.' + i + '.',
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
  function detail(r) {
    const path = 'rules.' + active + '.',
      guard = r.on === 'guard'
    return `<div class="rule-edit">
  ${pair(field(path + 'name', 'Nom de la règle', 'text', 56), field(path + 'on', 'Quand', events))}
  ${guard ? '' : field(path + 'scope', 'Ordre d’exécution', { ordered: 'Ordonnée · continuer', first: 'Prioritaire · arrêter après cette règle', global: 'Universelle · indépendante de l’ordre' })}
  ${r.detached ? '<p role="status">Une carte liée a été retirée. Restaure-la ou sélectionne une autre cible pour réactiver cette règle.</p>' : ''}
  ${r.on === 'play' && !r.when.some((v) => v.test === 'card') ? field(path + 'icon', 'Pictogramme de la carte', { '': 'Automatique', ...emblems }) : ''}
  ${cfg.phases.length || r.phase ? field(path + 'phase', 'Pendant', { '': 'Toutes les phases', ...phaseOptions() }) : ''}
  <section class="logic"><div class="row"><strong>${guard ? 'Autoriser si' : 'Si'}</strong>${field(path + 'any', '', { false: 'Toutes les conditions', true: 'Au moins une condition' })}</div>
  ${parts(r, 'when') || '<small>À chaque déclenchement</small>'}
  ${button('more:when', icon('plus') + 'Condition', 'add')}</section>
  ${guard ? '<small>Chaque règle active « Avant de jouer » doit être respectée pour autoriser le coup.</small>' : `<section class="logic then"><strong>Alors</strong>${parts(r, 'then')}${button('more:then', icon('plus') + 'Action', 'add')}</section>`}
  <div class="rule-tools">${toggle(path + 'off', 'Désactiver')}${universal(r) ? '' : button('up', '↑', 'tool', 'Monter') + button('down', '↓', 'tool', 'Descendre')}${button('clone', icon('copy'), 'tool', 'Dupliquer')}${button('delete', icon('close'), 'tool danger', 'Supprimer la règle')}</div>
  </div>`
  }
  function rules() {
    const group = (global, title) => {
      const rows = cfg.rules.map((r, i) => (universal(r) === global ? row(r, i) : '')).join('')
      return rows ? `<div class="section-title">${title}</div>${rows}` : ''
    }
    return `<div class="row strip"><div class="layout">${Object.entries(modes)
      .map(([m, name]) => button('layout:' + m, name, m === layout ? 'active' : ''))
      .join('')}</div>
   ${button('add', icon('plus') + 'Règle', 'soft')}</div>
   <p class="policy-note">Les universelles s’appliquent ensemble avant les règles numérotées. Glisse la poignée pour modifier les priorités. Une règle prioritaire déclenchée arrête la suite.</p>
   <div class="rule-list"><div class="rows">${group(true, 'Universelles') + group(false, 'Dans l’ordre') || '<div class="no-rules"><h3>Ta première règle</h3><p>Choisis un événement, une condition et ce qui se passe ensuite.</p>' + button('add', icon('plus') + 'Ajouter une règle') + '</div>'}</div>
    ${layout === 'list' && rule() ? detail(rule()) : ''}</div>`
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
    return `<div class="action-sample">${face(sample, temp)}<div><strong>${esc(a.name)}</strong><p>${a.face ? 'Effet sur les ' + esc(a.face) + ' du paquet' : count + ' exemplaire' + (count === 1 ? '' : 's') + ' · ' + (a.neutral ? 'Joker sans couleur' : cfg.colors ? 'Toutes les couleurs' : 'Toutes les familles')}</p><small>${summary(r, temp)}</small></div></div>`
  }
  function action() {
    const ops = Object.fromEntries(
      ['nextDraw', 'selfDraw', 'skip', 'reverse', 'again', 'choose', 'points', 'tokens', 'clear'].map(
        (k) => [k, actions[k]],
      ),
    )
    return `<div class="sheet maker"><h3>Créer une carte action</h3>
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
      <small>La règle s’ajoute aux effets existants. Tu pourras la compléter dans « Règles ». Les phases personnalisées doivent déclencher une pose.</small>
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
    return `<div class="sheet"><div class="row"><h3>Paquet de base</h3>${button('tab:action', glyph('zap') + 'Carte action')}</div>${field('ranks', cfg.colors ? 'Numéros ordinaires' : 'Valeurs, de la plus faible à la plus forte', 'text', 250)}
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
   ${pair(num('min', 'Joueurs min.', 8), num('max', 'Joueurs max.', 8))}
   ${pair(num('hand', 'Cartes par joueur', 50), num('tokens', 'Jetons par joueur', 9999))}
   <small>Avec 0 carte par joueur, tout le paquet est distribué après mise en réserve.</small>
   ${pair(num('reserve', 'Cartes en réserve', 30), num('reduceAt', 'Diviser par deux dès (joueurs)', 8))}
   ${num('exchange', 'Échanges selon le classement précédent', 5)}
   <small>0 désactive l’option. Avec 2, le premier et le dernier échangent deux cartes, le deuxième et l’avant-dernier une.</small>
   <h3>Équipes</h3>
   ${field('teamFormat', 'Format de jeu', available(cfg))}
   ${required(cfg) ? toggle('shareHands', 'Voir les cartes de ses coéquipiers') + '<small>La victoire est collective. Les scores de chaque équipe s’additionnent. Les mains jouées à l’aveugle restent cachées.</small>' : ''}
   <h3>Déroulement</h3>${field('pass', 'Passer son tour', { none: 'Interdit', turn: 'Pour un tour', round: 'Jusqu’à la relance' })}
   ${toggle('turns', 'Jouer à tour de rôle')}${toggle('flip', 'Retourner une première carte')}${toggle('replace', 'Remplacer la pile à chaque pose')}${toggle('draw', 'Autoriser la pioche')}${toggle('recycle', 'Recycler la défausse')}${toggle('collect', 'Laisser les joueurs ramasser les plis')}
   ${field('notes', 'Consignes pour les joueurs', 'area', 900)}<small>Ce texte est informatif. Les phases et les règles de l’atelier gèrent les actions.</small></div>`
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
  const flow = workshop(cfg, field, toast)
  function reorder(from, to) {
    active = moveRule(cfg.rules, from, to)
    render()
    const grip = modal.querySelector('.grip[data-index="' + active + '"]')
    grip?.focus({ preventScroll: true })
    grip?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function render() {
    syncLinks(cfg)
    const scroll = modal.querySelector('.workspace')?.scrollTop || 0
    modal.className = 'studio ' + layout
    modal.innerHTML = `<form class="editor"><div class="studio-head">${button('exit', icon('back'), 'tool', 'Fermer l’atelier')}<h2 id="modal-title">Atelier</h2>
  ${field('title', '', 'text', 40, 'placeholder="Nom du jeu"')}
  <button type="submit" class="primary">${icon('check')}${label}</button></div>
  <div class="editor-body"><div class="preview">${preview()}</div>
  <div class="workspace"><div class="tabs">${Object.entries(labels)
    .map(([key, title]) =>
      button(
        'tab:' + key,
        title + (key === 'rules' ? ' <b>' + cfg.rules.length + '</b>' : ''),
        tab === key ? 'active' : '',
      ),
    )
    .join('')}</div>
  ${{ rules, phases: flow.render, deck, action, setup, contracts }[tab]()}</div></div></form>`
    const space = modal.querySelector('.workspace')
    bindDrag(modal, reorder)
    space.scrollTop = scroll
    const tabs = space.querySelector('.tabs')
    const selectedTab = tabs.querySelector('.active')
    tabs.scrollLeft = selectedTab.offsetLeft - (tabs.clientWidth - selectedTab.offsetWidth) / 2
    modal.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      if (draft.name.trim()) return toast('Clique sur « Ajouter au jeu » pour intégrer cette carte.')
      if (problem()) return toast(problem())
      commit(output())
    }
    modal.querySelector('form').oninput = (e) => {
      const el = e.target,
        path = el.dataset.field
      if (el.classList.contains('find-op')) return flow.filter(el)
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
        if (k === 'effect' || k === 'neutral' || k === 'face') {
          render()
          modal.querySelector('[name="' + path + '"]').focus({ preventScroll: true })
        } else modal.querySelector('.sample-wrap').innerHTML = actionSample()
        return
      }
      if (k === 'suits' && modal.querySelector('.swatches'))
        modal.querySelector('.swatches').innerHTML = swatches()
      if (path.startsWith('prices.')) updatePrices()
      if (path.startsWith('phases.') && k === 'name') {
        const selected = modal.querySelector(
          path.includes('.moves.') ? '.move-tabs .active' : '.phase-nav .active span',
        )
        if (selected) selected.textContent = el.value
      }
      if (k === 'on') {
        if (el.value === 'guard') {
          obj.then = []
          if (!obj.when.length) obj.when.push({ test: 'same' })
        } else if (!obj.then.length) obj.then = [blankAction(cfg)]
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
      if (k === 'teamFormat' && cfg.teamFormat === 'solo') cfg.shareHands = false
      if (['min', 'max'].includes(k)) {
        const modes = modal.querySelector('[name="teamFormat"]')
        if (modes) modes.innerHTML = options(available(cfg), cfg.teamFormat)
      }
      if (k === 'colors') draft.face = ''
      if (k === 'off') delete obj.detached
      if (k === 'on' && obj.on === 'guard') delete obj.scope
      syncLinks(cfg)
      if (
        ['test', 'op', 'on', 'scope', 'colors', 'teamFormat'].includes(k) ||
        (k === 'value' && el.tagName === 'SELECT')
      ) {
        render()
        modal.querySelector('[data-field="' + path + '"]')?.focus({ preventScroll: true })
      } else {
        modal.querySelector('.preview').innerHTML = preview()
        if (tab === 'rules' && rule()) {
          const head = modal.querySelector('.open .rule-head')
          if (head) {
            head.querySelector('b').textContent = rule().name
            head.querySelector('small').innerHTML = summary(rule(), cfg)
            head.closest('article').classList.toggle('off', rule().off)
          }
        }
      }
    }
    modal.querySelector('form').onclick = (e) => {
      const el = e.target.closest('[data-cmd]')
      if (!el) return
      const [cmd, arg, index] = el.dataset.cmd.split(':'),
        r = rule()
      if (cmd === 'flow') {
        flow.click(arg, index, modal)
        render()
        const target = modal.querySelector('.find-op')
        if (target) {
          target.focus({ preventScroll: true })
          target.closest('.palette').scrollIntoView({ block: 'nearest' })
        } else if (['phase', 'more', 'copy', 'duplicate'].includes(arg)) {
          const edit = modal.querySelector(
            ['more', 'copy'].includes(arg) ? '.move-panel input' : '.phase-head input',
          )
          edit?.select()
        } else if (['button', 'select', 'import'].includes(arg))
          modal.querySelector('.workspace').scrollTop = 0
        else if (arg === 'use') modal.querySelector('.add-op')?.scrollIntoView({ block: 'nearest' })
        return
      }
      switch (cmd) {
        case 'symbol':
          draft.icon = arg
          modal
            .querySelectorAll('.symbols button')
            .forEach((b) => b.setAttribute('aria-pressed', String(b === el)))
          modal.querySelector('.sample-wrap').innerHTML = actionSample()
          return
        case 'resetPalette':
          cfg.palette = [...palette]
          break
        case 'linked':
          tab = 'rules'
          active = +arg
          space.scrollTop = 0
          break
        case 'make': {
          if (!draft.name.trim()) return toast('Donne un nom à cette action.')
          const id =
            'a-' +
            Array.from(crypto.getRandomValues(new Uint32Array(3)), (x) => x.toString(16)).join('-')
          cfg.actionCards.push(newCard(id))
          cfg.rules.push(actionRule(id))
          const issue = problem()
          if (issue) {
            cfg.rules.pop()
            cfg.actionCards.pop()
            return toast(issue)
          }
          active = cfg.rules.length - 1
          draft.name = ''
          draft.face = ''
          tab = 'rules'
          space.scrollTop = 0
          break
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
        case 'exit':
          return modal.close()
        case 'tab':
          flow.cancel()
          tab = arg
          space.scrollTop = 0
          break
        case 'layout':
          layout = arg
          localStorage.setItem('layout', arg)
          if (active < 0) active = 0
          break
        case 'test': {
          if (draft.name.trim())
            return toast('Ajoute la carte au jeu ou efface sa valeur avant de tester.')
          const issue = problem()
          if (issue) return toast(issue)
          if (!canBot(cfg) && cfg.min > 1)
            return toast('Ce format se joue entre amis. Crée un salon pour le tester à plusieurs.')
          return test(output())
        }
        case 'pick':
          active = active === +arg && layout !== 'list' ? -1 : +arg
          break
        case 'add':
          cfg.rules.push(blankRule(cfg))
          active = cfg.rules.length - 1
          break
        case 'delete':
          cfg.rules.splice(active, 1)
          active = Math.max(0, active - 1)
          break
        case 'clone':
          cfg.rules.splice(active + 1, 0, structuredClone(r))
          active++
          break
        case 'not':
          r.when[+arg].not = !r.when[+arg].not
          break
        case 'up':
        case 'down': {
          const slots = cfg.rules.map((r, i) => (universal(r) ? -1 : i)).filter((i) => i >= 0)
          return reorder(active, slots[slots.indexOf(active) + (cmd === 'up' ? -1 : 1)])
        }
        case 'remove':
          ;(cfg[arg] || r[arg]).splice(+index, 1)
          break
        case 'more': {
          const entries = {
            when: { test: testAllowed(r?.on, 'count') ? 'count' : 'left', value: 1 },
            then: blankAction(cfg),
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
      if (['pick', 'linked', 'make', 'add', 'clone', 'up', 'down', 'layout'].includes(cmd))
        modal.querySelector('.open')?.scrollIntoView({ block: 'nearest' })
      if (cmd === 'price')
        [...modal.querySelectorAll('.price')].at(-1)?.scrollIntoView({ block: 'nearest' })
      if (cmd === 'add') modal.querySelector('[name="rules.' + active + '.name"]')?.select()
    }
  }
  render()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
